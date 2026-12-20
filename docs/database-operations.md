# SQLite storage and recovery

Moji uses embedded SQLite (modernc driver, SQLite 3.51.3), with no database server to deploy. Build with Go 1.25 or newer. DuckDB is not used for transactional workflow state.

## Files and ownership

Without `-data-dir`, Moji uses `.storage/database` relative to the process working directory. An explicit `-data-dir /path/to/database` replaces that root. Configuration remains selected independently through `-config` / `MOJI_CONFIG`.

Every instance uses the same structure:

```text
.storage/database/
  CURRENT                         # plain text: initial-example plus optional newline
  .moji-storage.lock
  initial-example/
    moji.db
    runtime.db
    cache/stashbox/cache.db
    legacy-task-events.jsonl.gz    # required only when referenced by the core
  restore-example/                # another isolated generation
  backups/
```

`CURRENT` and generation directories are siblings. The pointer contains only one directory name, with no JSON or format version. Names must be safe single path components; symlinks, traversal, multiline values and reserved names are rejected. Moji reads the pointer once at startup; changing it requires stopping the instance first.

A nonexistent or empty root initializes a complete generation, closes and validates its databases, fsyncs the files and atomically publishes `CURRENT`. Only one application or maintenance process may own the root; an OS lock enforces this. An existing lock file without a pointer is evidence of an incomplete initialization, not a fresh instance. A stale lock in an otherwise complete instance does not prevent restart.

Existing incomplete structures stop startup. There is **no flat-layout fallback and no support for the old JSON pointer**. Missing/invalid pointers require explicit activation, restore or migration. Missing generations/core databases require restore, migration or manual recovery. Missing, empty or damaged runtime/cache databases require an explicit offline rebuild; startup never silently replaces them. Referenced history archives must exist and match their checksums. SQLite WAL/SHM files are transient and are not required layout files.

The following database paths are relative to the selected generation:

| File | Contents | Durability / recovery |
| --- | --- | --- |
| `moji.db` | Tasks, resolved download paths, identities, ordered file choices, sourcing/restart/ingest checkpoints, review decisions, subscriptions/checks, important audit and external command intentions | `synchronous=FULL`; back up and restore |
| `runtime.db` | Latest progress/qB observations, downloader snapshot, interactive searches, indexer sessions/resources/cooldowns and execution history | `synchronous=NORMAL`; reconstruct through observation |
| `cache/stashbox/cache.db` | Rebuildable upstream entity/page cache | `synchronous=NORMAL`; reconstruct from upstream |
| `legacy-task-events.jsonl.gz` | Complete pre-migration task history | Immutable; core manifests reference its digest; included in core backups |

Relations requiring atomic decisions stay in the core file. No business invariant assumes a transaction can commit atomically across these three files. There is no tenant/hash sharding: current workload benefits from isolating write frequency and recovery roles, not adding distributed transactions.

Each file has one bounded writer and four query-only reader connections. Transactions never span network/media operations. Busy handling uses short native waits and context-aware retries. Task revisions reject stale writes; restart generations fence old workers. File choices are committed as unapplied intentions before qB priorities/resume can change.

## Upgrade and initial migration

All tasks must have a valid StashBox film association before the current
application starts. The legacy import below does not supply missing film
identities or replace that check. Existing installations without these
associations need a separately reviewed offline mapping and validation.

SQL migrations have ordered versions, names and immutable checksums in `schema_migrations`. Unknown/newer versions or changed checksums stop startup; there is no automatic reset. The current registry in [`internal/storage/schema.go`](../internal/storage/schema.go)
is core 10, runtime 10 and cache 1. Independent checkpoint payload versions also reject unsupported data.

Before a supported nonempty upgrade, Moji creates a protected verified backup. DDL and its ledger entry commit in the same transaction. Add future migrations instead of editing an applied migration. Keep important relations in core, evolve typed/indexed fields there, and reserve JSON for versioned recovery payloads or upstream snapshots. Rewrite large data in resumable bounded batches when a future migration requires it.

The standalone v1 schema-16 offline `prepare` migration path has been retired. To switch an existing complete generation in place, run offline activation:

```sh
go run ./cmd/moji-storage activate -data-dir /path/to/database -generation initial-v2
```

Activation protects the selected previous core physically and validates the staged schemas, integrity, closed WALs and synced files before atomically replacing one pointer. Existing originals/generations remain available for recovery. After new writes are accepted, restore/reconcile deliberately; pointing at a stale generation would discard those newer decisions from the active view.

## Backup and restore

The application takes an initial backup and then one per hour. `-backup-dir /backup-volume/moji` selects another filesystem location; default is `data-dir/backups`. Configure a separate disk/NAS/off-host copy when protection against host/disk loss is required; the default local directory only provides local recovery. Expected backup recovery-point loss is up to one hour after complete disk loss, while normal process crashes recover committed core WAL transactions.

Backups use SQLite's online API, not a copy of an open main file without its WAL. Each standalone snapshot is integrity/FK checked, hashed and published with a manifest. Referenced immutable history, the configured YAML and available `.moji-receipts/*.json` are copied into private backup assets and independently hashed. These non-SQL files are individually atomic, not part of a cross-file SQL transaction. Backup files are 0600 and directories 0700.

### Compressed snapshots

Startup, hourly and unprotected manual backups use streaming Zstandard compression (level 3). The Go binaries include the codec. Copy both files together when moving a backup.

| File | Purpose |
| --- | --- |
| `<id>.sqlite.json` | Format 2 manifest with the archive name, size, SHA-256 and individual file checksums. Pass this path to `-manifest`. |
| `<id>.tar.zst` | The SQLite snapshot, its original format 1 manifest and all referenced assets. |

Protected backups (including `backup -protect`) retain the uncompressed format. Existing snapshots stay in place. Both formats share the same retention policy and verification and restore commands. Use the updated storage tool for format 2. For independent recovery, extract a trusted archive into an empty private directory and verify the enclosed format 1 manifest there. Keep both files private because the snapshot can contain credentials. Compression provides no encryption.

During creation, the backup volume must hold the uncompressed snapshot and the new archive at the same time. Moji reads the archive back, checks every member and publishes the external manifest last. A failed backup does not trigger retention. Verification and restore unpack one snapshot into a private temporary directory and check database integrity, foreign keys and assets. Set `TMPDIR` to a volume with space for the uncompressed snapshot. Restore also requires room for the new generation and any recovery copies.

### Retention and recovery

After a successful scheduled backup, Moji keeps the latest regular snapshot and the newest snapshot in each of the last 6 hourly, 7 daily and 4 weekly buckets, including the current buckets. Hours and days use UTC. Weeks start on Thursday at 00:00 UTC, aligned to the Unix epoch. A single snapshot can cover several buckets. Protected migration/compaction/restore snapshots and original recovery directories are never automatically pruned. A synced prune intention makes interrupted deletion resumable; changed surviving files stop pruning.

Offline manual operations:

```sh
go run ./cmd/moji-storage backup -data-dir /path/to/database -config /path/to/config.yaml
go run ./cmd/moji-storage backup -data-dir /path/to/database -config /path/to/config.yaml -protect -reason before-maintenance
go run ./cmd/moji-storage verify-backup -manifest /backup/path/snapshot.sqlite.json
go run ./cmd/moji-storage restore -data-dir /path/to/database -manifest /backup/path/snapshot.sqlite.json
```

If the pointer is broken, recovery preserves its raw bytes when available and leaves every unselected generation untouched; it never guesses which old generation was active.

Restore verifies the snapshot and all referenced assets, preserves the existing core even if damaged, copies into a new generation, applies supported known upgrades, creates fresh runtime/cache files and atomically selects the result. It initializes no qB/Stash client and replays no commands. Configuration/receipts from the backup are available inside the returned generation under `configuration/` and `receipts/`; restore them to the intended configured locations before restarting if those files were lost. A normal database-only restore keeps existing configuration/media in place.

Video files, image caches, Stash's database/custom-field subscription markers and upstream services are not contained in a Moji core backup. Back up Stash/media independently. Once running, qB observations reconcile pending add/removal intentions; an unavailable upstream never proves a torrent is missing or a mutation failed.

## Explicit recovery of disposable files

Stop Moji and repair one role at a time:

```sh
go run ./cmd/moji-storage repair-derived -data-dir /path/to/database -role runtime -config /path/to/config.yaml
go run ./cmd/moji-storage repair-derived -data-dir /path/to/database -role cache -config /path/to/config.yaml
```

The tool validates the core/history, preserves checksum-verified physical copies of the core, pointer and damaged derived files, then publishes a freshly migrated derived database. Core decisions remain unchanged. Runtime observations refill from qB; cache data refills from upstream. A missing core or broken pointer cannot be repaired this way: use `restore`, or `activate` a known complete generation. Failed preparation/initialization leaves its directory for inspection and requires an explicit recovery action.

To relocate an already normalized generation from an old layout, stop the old binary, take a protected backup with its matching storage tool, copy the **complete closed generation** into the new root as a direct child, then use the new `activate` command. Preserve the old pointer, generation and backups separately until acceptance. Do not copy only the main database while its WAL is open, or start the new binary against the old root expecting automatic compatibility.

## Retention and performance

General diagnostics retain 14 days and the latest 100000 IDs, removed in batches of at most 1000.
Indexer execution history uses its own retention: all records for 14 days plus
the latest 10 actual executions for each configured site, without a global row
cap. An unavailable Jackett directory does not prove that its sites were removed. Important audit/choices/command provenance are not TTL-deleted. Progress uses one latest observation per task and coalesces writes; no unbounded progress-event history is generated.

StashBox uses its configured TTL (default 24 hours), a 30-day stale window, active plus latest inactive generation, and a default 512 MiB live-page budget. `stash.data_cache.max_size_mb` adjusts the budget; TTL-only settings changes preserve it. Cleanup releases the writer between batches and includes indexes/link pages in the capacity check. Free pages are reused, so file length need not immediately shrink after deletion.

Background work uses indexed lifecycle queries and keyset batches of 128. Idle monitoring reads narrow headers, not torrent attachments/file plans. Event statistics are SQL aggregates; the home overview decodes only bounded samples. Public task-list pagination/response-size changes are outside this database migration.

Inspect or explicitly compact during a stopped maintenance window:

```sh
go run ./cmd/moji-storage status -data-dir /path/to/database
go run ./cmd/moji-storage compact -data-dir /path/to/database
```

Compaction first makes a protected backup, checks for held snapshots, then runs SQLite VACUUM and a truncating checkpoint. Online maintenance uses passive checkpoints; no code manually removes a live WAL. A reader may delay truncation, so investigate a sustained WAL rather than deleting it. Status reports engine/schema versions, page/free/WAL sizes, reader/writer pools, queue, busy retries and timing metrics.


## Online database performance

Enable **Settings → System → Developer mode** and save. This persists `system.developer_mode: true` in the selected YAML configuration. The performance button (Font Awesome gauge icon) appears immediately to the left of Statistics; disabling the saved setting removes the button and closes an open performance window. It is disabled by default.

The running manager samples all three databases every five seconds, independently of offline maintenance and regardless of whether a browser is viewing the data. The GraphQL `databasePerformance` subscription uses `graphql-transport-ws` at `/graphql` and requires developer mode. It immediately sends the cached snapshot and then pushes each new successful or failed sample; subscribing never opens another manager, acquires its directory lock, or runs a backup/checkpoint. Metadata sampling has a two-second context budget. Sampling failures preserve the last successful data/timestamp and expose an error.

The window receives pushed snapshots without HTTP polling. It pauses its subscription in a hidden browser tab and unsubscribes when closed; reopening or reconnecting immediately receives the current snapshot. Each subscriber has a bounded latest-value buffer, so slow clients cannot stall sampling or accumulate a backlog. The displayed sampling timestamp has been removed. It shows per-database write attempts/errors, lock retries, occupied write slots and capacity, admission rejections/cancellations, latest-interval write rate and average wait/execution time, cumulative timings, reader/writer pool usage and waits, main/WAL size and reusable space. Average execution includes beginning the transaction, SQLite lock retries, callback execution and commit; it is not per-SQL query latency. Slot occupancy includes the active writer. Sampling itself uses the reader pools, so their statistics include those metadata reads.

Counters reset when the process restarts. The first successful sample establishes a baseline; rates and interval averages are shown after the next sample, with no execution average shown for an idle interval. The UI marks data older than fifteen seconds or a failed sample/subscription or disconnected transport as awaiting update while retaining prior values. There is no historical time-series store, slow-query tracing or percentile calculation in this feature.
