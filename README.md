<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/public/icons/moji-lockup-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="web/public/icons/moji-lockup-light.svg" />
  <img alt="Moji" src="web/public/icons/moji-lockup-light.svg" width="252" />
</picture>

<p>
  <strong>Self-hosted automation companion for Stash</strong><br />
  Track JAV performers and releases, source and select torrents with deterministic rules, manage qBittorrent downloads, deliver clean media files, and orchestrate Stash ingest end to end.
</p>

<p>
  <a href="https://github.com/leothevan2444/moji/actions/workflows/ci.yml">
    <img alt="CI" src="https://github.com/leothevan2444/moji/actions/workflows/ci.yml/badge.svg" />
  </a>
  <a href="https://hub.docker.com/r/leonnya/moji">
    <img alt="Docker Hub: leonnya/moji" src="https://img.shields.io/badge/Docker%20Hub-leonnya%2Fmoji-2496ED?logo=docker&logoColor=white" />
  </a>
  <img alt="Go 1.25" src="https://img.shields.io/badge/Go-1.25-00ADD8?logo=go&logoColor=white" />
  <img alt="React 19 + TypeScript" src="https://img.shields.io/badge/React-19%20%7C%20TypeScript-61DAFB?logo=react&logoColor=16181D" />
  <img alt="Docker Multi-Arch" src="https://img.shields.io/badge/Platforms-amd64%20%7C%20arm64-2496ED" />
  <img alt="i18n" src="https://img.shields.io/badge/UI-English%20%7C%20%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-4B5563" />
</p>

<p>
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#stash-companion-plugin">Stash Plugin</a> ·
  <a href="#web-workspace">Web Workspace</a> ·
  <a href="#configuration--storage">Configuration & Storage</a> ·
  <a href="#versions--upgrades">Versions & Upgrades</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="#development">Development</a>
</p>

</div>

---

## Overview

**Moji** turns performer subscriptions and movie intent into recoverable download and library-ingest workflows. It is built to run unattended for long stretches while surfacing clear, actionable controls whenever human judgment or recovery is needed.

Moji connects existing self-hosted services without replacing their responsibilities:

| Service | Role in the workflow |
| --- | --- |
| **[Stash](https://github.com/stashapp/stash)** | Authoritative library state, performer records, subscription markers (`custom_fields`), scanning, generated playback assets, and metadata identification. Moji orchestrates via Stash APIs and **never writes directly to the Stash database**. |
| **StashBox** *(configured in Stash)* | Confirmed movie identities, performer release catalogs, discovery search, and trending feeds. Every task is anchored to a confirmed StashBox source, scene ID, and complete release code. |
| **Built-in Indexers & [Jackett](https://github.com/Jackett/Jackett)** | Runtime-managed Cardigann v11 definitions plus optional external Jackett integration, sharing one search order, caching layer, and rule-based selection engine. |
| **[qBittorrent](https://www.qbittorrent.org/)** | Torrent metadata retrieval, selective file downloading, seeding telemetry, piece visualization, and protected cleanup. |

Moji can start even when not every integration is configured; unconfigured capabilities remain unavailable without blocking startup, and qBittorrent reconnects automatically in the background if initially unreachable.

---

## How It Works

Every movie moves through an explicit, persisted state machine where download completion is kept distinct from verified library ingest:

```mermaid
flowchart LR
  subgraph Entry["1. Entry Points"]
    Sub["Performer Subscriptions<br/>(Activity-Scheduled Checks)"]
    Disc["Discover & Trending<br/>(StashBox / Indexers)"]
    Link["Magnet / Torrent Link<br/>(Confirmed against StashBox)"]
  end

  subgraph Policy["2. Release Decisions"]
    Upc["Upcoming Releases<br/>(Rechecked on Due Date)"]
    Rev["Download Review<br/>(Approve / Decline / Retry)"]
  end

  subgraph Pipeline["3. Persisted Task Pipeline"]
    Src["SOURCING<br/>Cardigann v11 + Jackett<br/>Resource Selection v7"]
    Dl["DOWNLOADING<br/>qBittorrent + File Plan<br/>(or Direct Media Upload)"]
    Prep["TRANSFERRING<br/>Dedupe, Lossless Merge,<br/>Subtitles, Atomic Publish"]
    Sync["SCANNING -> COMPLETED<br/>Stash Scan, Generate,<br/>Identify & Verify"]
  end

  Sub --> Upc
  Sub --> Rev
  Sub --> Src
  Upc --> Rev
  Upc --> Src
  Rev --> Src
  Disc --> Src
  Link --> Dl
  Src --> Dl --> Prep --> Sync
```

---

## Features

### Performer Subscriptions & Release Policies
- **Activity-adaptive scheduling** — Tracks subscribed performers (stored in Stash `custom_fields`) and automatically schedules incremental catalog checks across 5 activity tiers (`30 / 14 / 7 / 3 / 1` days; `48h` before initial evaluation), alongside on-demand manual checks and full run history.
- **Granular release policies** — Configure independent behaviors (`AUTO`, `REVIEW`, `SKIP`) for **solo**, **group** (with configurable performer count cap), **compilation**, and **VR** releases, plus automatic release-date ranges. VR classification is strictly code-based (case-insensitive `VR` match in `scene.Code`).
- **Download Review & Upcoming Releases** — Releases needing manual judgment land in a dedicated review workbench (approve, decline, reconsider, retry failed task creation). Future-dated movies are tracked on an **Upcoming** calendar and re-evaluated against current subscriptions and policy when due.

### Unified Indexers & Deterministic Resource Selection
- **Built-in Cardigann v11 engine + optional Jackett** — Download and update the Prowlarr Cardigann v11 definition library at runtime without bundling tracker YAML in the image. Mix built-in sites and external Jackett instances in one shared query order.
- **Controlled networking & solver support** — Shared proxy and [FlareSolverr](https://github.com/FlareSolverr/FlareSolverr) settings, per-origin rate-limit cooldowns respecting `Retry-After`, interactive login challenge handling, and isolated connection/search diagnostics.
- **Rule-based Resource Selection (v7)** — Build reusable rules and prioritized rule groups matching title patterns, file size, and seeder counts with include/exclude predicates and an optional fallback toggle. Preview how rules rank live search snapshots before applying them, and inspect per-task selection reports afterward.

### Resilient Task Execution & Manual Intervention
- **Confirmed identity & strict deduplication** — Every production task resolves against a configured StashBox source and checks for complete release-code and info-hash duplicates before queueing.
- **Recoverable execution** — Choices, attachments, file plans, and external intents are persisted before side effects run. Transient sourcing failures retry on a configurable schedule (`1–168h`, default `6h`), while blocked tasks surface exact causes and in-place recovery actions.
- **Flexible overrides** — Replace a torrent source with a magnet link or `.torrent` file at any point during sourcing or incomplete downloading, pick from recorded selection-report candidates, or bypass downloading altogether by uploading single-part, multi-part, and subtitle files directly over chunked HTTP.
- **Stall & health telemetry** — Tracks effective download stall duration and computes an objective `0–100` dead-torrent score alongside seeder/peer counts and live qBittorrent piece maps.

### Clean Media Delivery & Stash Orchestration
- **Smart file planning** — Adds torrents stopped on metadata, filters out ads, samples, screenshots, and small unmatched extras using complete release-code matching, deduplicates byte-identical videos, and pauses ambiguous file sets for manual confirmation.
- **Lossless assembly** — Single videos are delivered with their original bytes and file extension untouched. Compatible multi-part movies are joined without re-encoding into MKV using bundled `ffmpeg` and `ffprobe`; incompatible parts pause for manual action rather than silently transcoding.
- **Subtitle handling** — Optional retention of external and embedded text subtitles, including automatic timestamp shifting across joined movie parts. *(Moji preserves existing subtitles and does not generate or translate them.)*
- **Atomic publishing & receipts** — Stages work inside a `.stashignore`-protected temporary directory, publishes via same-filesystem atomic rename, and records file hashes and task ownership under `.moji-receipts`.
- **Full Stash ingest verification** — Orchestrates Stash scan, asset generation (covers, previews, sprites, pHash, and optional video transcodes), identification, and exact-code scraping fallback via Stash native APIs when all fingerprint queries return zero matches, followed by field-level verification.

### Downloader Governance & Protected Cleanup
- **Strict management boundaries** — Moji controls only torrents carrying the `moji` tag and a unique verified task association. Tagged but unlinked torrents remain read-only; duplicate associations are flagged and protected from deletion.
- **Protected automatic cleanup** — Optional `AFTER_INGEST` or `CAPACITY` (free-space threshold with `DISK_USAGE`, `RATIO`, or `SEED_TIME` ordering) cleanup policies. Before removing source files, Moji verifies completed ingest, an independent library copy, and zero overlapping content paths across the full qBittorrent list (protecting cross-seeded torrents).
- **Direct qBittorrent transfer settings** — Inspect and adjust global speed limits, seeding limits, and queueing preferences directly against qBittorrent without duplicating state in Moji's config.

### Web Console, Security & Integrations
- **Unified responsive UI** — Light and dark themes, **English** and **Simplified Chinese** (`zh-CN`) localization, browser-local **NSFW cover blur** toggle synchronized across tabs, global `⌘K` / `Ctrl+K` aggregate search, and streaming triage queues.
- **Optional authentication & API keys** — Protect the Web UI, GraphQL endpoint, and REST APIs with an account (HttpOnly session cookie, PBKDF2-SHA256 password hashing), up to 100 named external API keys with usage tracking, and a shared HTTP/WebSocket Origin allowlist. See [access settings](docs/settings.md#access-and-authentication).
- **Stash Companion plugin** — Manage performer subscriptions, view pending review counts, trigger checks, and jump straight to Moji from inside Stash using the official [Moji Companion](#stash-companion-plugin) plugin.
- **Homepage dashboard widget** — Built-in `GET /api/v1/widget/homepage` endpoint compatible with [Homepage](https://gethomepage.dev/)'s `customapi` widget.

---

## Web Workspace

| Area | Route | What you can do |
| --- | --- | --- |
| **Console** | `/` | Four-domain live health overview (Stash, Indexers, Downloader, Subscriptions), actionable inbox for blocked tasks & pending reviews, active work, and 24-hour ingest summary. |
| **Tasks & Triage** | `/tasks`, `/tasks/triage` | List/grid task workspace with multi-field sorting (including stall duration and dead score), cross-page bulk actions, 3-stage inspector, selection reports, source replacement, direct media upload, and sequential triage queue. |
| **Download Review** | `/reviews` | Dedicated master-detail workbench for pending, retryable, and historical release decisions with bulk approve/decline actions. |
| **Performers** | `/performers` | Compact portrait library with one-click subscription toggles, favorites, 5-tier activity indicators, check history, and cross-page scene selection for manual queueing. |
| **Upcoming** | `/upcoming` | Month-grid release calendar (and filterable grid view) for future releases from subscribed performers. |
| **Discover** | `/discover` | Search configured StashBox sources and indexers, test Resource Selection rules live, browse StashBox trending feeds, and create tasks from magnet/torrent links. |
| **Operations** | `/ops/stats`, `/ops/torrents`, `/ops/logs`, `/ops/performance` | Library & activity charts (ECharts), sortable qBittorrent manager with on-demand piece maps, auto-following live log viewer, and developer-mode SQLite performance telemetry. |
| **Settings** | `/settings/*` | 18-panel configuration workspace with incremental autosave, unsaved-draft protection, and non-destructive connection testing. |
| **Aggregate Search** | `⌘K` / `Ctrl+K` | Instant search across saved Moji tasks/movies, Moji-tagged torrents, and Stash movies/performers, with on-demand expansion to StashBox and indexers. |

---

## Quick Start

Docker Compose is the recommended way to run Moji. Official multi-architecture images (`linux/amd64` and `linux/arm64`) are published on Docker Hub at **[`leonnya/moji`](https://hub.docker.com/r/leonnya/moji)**.

The runtime image (`alpine:3.23`) ships the static Go binary, built Web UI, `ffmpeg`, `ffprobe`, `tzdata`, and `tini` as a non-root user—no host FFmpeg installation is required.

| Image tag | Tracks |
| --- | --- |
| `leonnya/moji:latest` | Latest stable release tag |
| `leonnya/moji:<version>` | Pinned SemVer release (for example `0.2.0` or `0.3.0-rc.1`) |
| `leonnya/moji:edge` | Latest `main` build that passed the full CI suite |
| `leonnya/moji:sha-<commit>` | Immutable build for a specific commit |

### Prerequisites
- Docker Engine with the Compose v2 plugin
- Reachable **Stash** (with at least one StashBox source configured) and **qBittorrent** instances

### Option A: Run the official Docker Hub image (`leonnya/moji`)

1. Create persistent directories and download [`docker/config.example.yaml`](docker/config.example.yaml) as `data/config.yaml`:

```sh
mkdir -p moji/data moji/downloads moji/library
cd moji
curl -fsSL https://raw.githubusercontent.com/leothevan2444/moji/main/docker/config.example.yaml -o data/config.yaml
```

2. Edit `data/config.yaml` to configure **`downloader.qbittorrent`**, **`stash.connection`**, and **`stash.ingest`** paths (see [Configuration & Storage](#configuration--storage)).

3. Create `compose.yml` pointing at `leonnya/moji:latest` (replace `/path/to/...` with your existing qBittorrent download and Stash library directories, and set `user` to your host `UID:GID`):

```yaml
services:
  moji:
    image: leonnya/moji:latest
    user: "1000:1000"
    ports:
      - "127.0.0.1:10000:10000"   # Change to 0.0.0.0:10000:10000 for LAN access
    environment:
      TZ: UTC
    volumes:
      - ./data:/data
      - ./downloads:/downloads    # Mount the same host directory as qBittorrent
      - ./library:/library        # Mount the same host directory as Stash
    extra_hosts:
      - "host.docker.internal:host-gateway"
    restart: unless-stopped
    stop_grace_period: 30s
```

4. Pull and start Moji:

```sh
docker compose pull
docker compose up -d
docker compose exec moji moji --version
```

Open **http://localhost:10000** in your browser.

### Option B: Build from source

```sh
git clone https://github.com/leothevan2444/moji.git
cd moji
mkdir -p docker/data docker/downloads docker/library
cp docker/config.example.yaml docker/data/config.yaml
printf 'MOJI_UID=%s\nMOJI_GID=%s\n' "$(id -u)" "$(id -g)" > .env
```

Edit `docker/data/config.yaml` and optional `.env` / `compose.override.yml` overrides (`MOJI_BIND_ADDRESS`, `MOJI_PORT`, `TZ`, `MOJI_DOWNLOADS_DIR`, `MOJI_LIBRARY_DIR`), then build and start:

```sh
docker compose up -d --build
docker compose exec moji moji --version
```

> **Note:** A plain local Compose build reports version `dev`; see [Docker packaging](docs/docker.md#start-with-compose) to inject Git-derived versions or migrate from the legacy `./docker/compose.sh` wrapper.

### First-run setup in the Web UI

1. **Indexers** — Open **Settings → Indexers → Definition library** and download the Cardigann v11 definitions, then add sites under **Sites** (no sites are enabled by default). To use an existing Jackett instance, configure it under **External Jackett**.
2. **Release Policy & Selection** — Review **Settings → Tasks & subscriptions → Release policy** (the example config defaults all release categories to `REVIEW`) and optionally create a **Resource selection** rule group.
3. **Timezone & Access** — Confirm **Settings → System** timezone (`system.timezone` governs release-date eligibility as well as display timestamps) and optionally enable account login and API keys under **Access & authentication**.

<details>
<summary><strong>Common Compose management commands</strong></summary>

```sh
docker compose config         # Inspect merged compose.yml + compose.override.yml
docker compose ps             # Check container and /healthz status
docker compose logs -f moji   # Follow container logs
docker compose down           # Graceful shutdown (30s stop grace period)
```

</details>

---

## Stash Companion Plugin

The official **[Moji Companion](https://github.com/leothevan2444/stash-plugins/blob/main/plugins/moji-companion/README.md)** UI plugin lives in **[github.com/leothevan2444/stash-plugins](https://github.com/leothevan2444/stash-plugins)** and integrates Moji directly into Stash without modifying Stash's backend:

- **Global navigation** — Adds a quick menu in Stash's navigation bar linking to Moji Console, Tasks, Performers, Upcoming releases, Download reviews, and plugin settings.
- **Performer cards** — Uses batched queries (`performerSubscriptionStates`, up to 100 IDs per batch) to show subscription status, one-click subscribe/unsubscribe toggles, pending review counts, and deep links to Moji.
- **Performer detail panel** — Displays saved subscription and activity status immediately, loads source/task statistics on demand, and lets you trigger asynchronous release checks directly from Stash.
- **Bilingual UI** — Follows Stash's interface locale (English and Simplified Chinese).

### Install in Stash

1. In Stash, open **Settings → Plugins → Available Plugins**, add the plugin source, and install **Moji Companion**:
   ```text
   https://leothevan2444.github.io/stash-plugins/main/index.yml
   ```
2. Refresh your browser, then open **Settings → Plugins → Moji Companion** and set **Moji URL** to the address your browser uses to reach Moji.
3. If Moji account login is enabled, create an API key in Moji (**Settings → System → Access & authentication**) and paste it into the plugin's **API key** field.
4. When Stash and Moji run on different origins, add Stash's origin to Moji's **Allowed origins** list under **Access & authentication**. If Stash is served over HTTPS, serve Moji over HTTPS as well so the browser does not block mixed-content requests.
5. Click **Test connection** to verify reachability, CORS, authentication, and API compatibility.

---

## Configuration & Storage

### Volume Mounts & Path Mapping

Because Moji, qBittorrent, and Stash often run in separate containers, the same physical directories may appear under different paths. All four ingest roots must be configured for delivery:

| Config key | Meaning | Default mount |
| --- | --- | --- |
| `stash.ingest.downloads.qb_root` | Download directory path as reported by qBittorrent | `/downloads` |
| `stash.ingest.downloads.moji_root` | The **same** download directory as seen inside Moji | `/downloads` |
| `stash.ingest.library.moji_root` | Target library destination as seen inside Moji | `/library` |
| `stash.ingest.library.stash_root` | The **same** library directory configured inside Stash | `/library` |

- **`stash.ingest.transfer.action`** — `COPY` (default, keeps torrent sources intact for seeding) or `MOVE` (stops the torrent and removes selected source files only after atomic delivery succeeds; requires write access to `/downloads`).
- **`stash.ingest.keep_subtitles`** — Defaults to `false`. Preserves matching external/embedded text subtitles when enabled.
- **`stash.ingest.generate_transcodes`** — Defaults to `false`. Covers, previews, timeline sprites, and pHash are still generated during Stash ingest.
- **`/data` mount** — Always mount the full `/data` directory so atomic `config.yaml` updates, SQLite databases, logs, caches, and task covers persist cleanly across container replacements.
- **Container networking** — Example service URLs use `host.docker.internal` for host-published ports. When connecting over a shared Docker network, use service names instead (`localhost` inside the container refers to Moji itself).

### Isolated SQLite Storage & Automated Backups

Moji uses `config_version: 4` YAML for settings and a generation-isolated SQLite layout under `/data/.storage/database` (or `.storage/database` locally, overridable via `-data-dir`):

- **`moji.db`** — Authoritative core database for task identities, file plans, checkpoints, subscriptions, release reviews, upcoming releases, and external commands.
- **`runtime.db`** — Disposable operational state (progress snapshots, qBittorrent telemetry, interactive searches, indexer execution history, selection reports, API key usage dates).
- **`cache/stashbox/cache.db`** — Rebuildable StashBox catalog cache with generation freshness.
- **Task covers** — Stored separately in `<data-dir>/task-covers/` so clearing the image proxy cache preserves task artwork. Back up this directory separately if you want to preserve exact artwork independent of StashBox availability.

Moji takes an online SQLite backup at startup and hourly thereafter (`.tar.zst` archive paired with a `.sqlite.json` manifest, bundling `config.yaml` and delivery receipts, under `data-dir/backups` or `-backup-dir`). Offline verification, restore, compaction, and derived-database repair are handled by the `cmd/moji-storage` CLI; see [Database operations](docs/database-operations.md).

### StashBox API & Rate-Limit Policy

Moji enforces conservative per-endpoint rate limits, compliant headers, and layered caching so automated subscriptions and discovery stay within upstream StashBox rules (such as JAVStash's `60 requests/minute` limit):

- **Effective request budget** — Moji reads each StashBox endpoint and its `max_requests_per_minute` value from Stash. If unset (`0`), Moji defaults to **30 req/min**; if set, Moji caps its own client at **`min(configured, 50)` req/min** using a smooth token bucket (burst `1`). Because Stash and Moji share the same StashBox API key, setting `30` in Stash keeps combined peak traffic within `60 req/min`. Each endpoint's effective limit is visible under **Settings → Stash → Metadata & cache**.
- **Shared gate & HTTP 429 backoff** — All GraphQL queries and same-origin image proxy fetches for an endpoint share one rate limiter and backoff gate. An upstream `429 Too Many Requests` response pauses subsequent requests to that endpoint for the `Retry-After` interval (capped at 10 minutes) or exponential backoff (`15s`, `30s`, `60s`, `120s`). Cross-origin image CDNs still send the Moji `User-Agent` without consuming the API endpoint's token bucket.
- **Client identification & lightweight queries** — Every StashBox GraphQL and image request sends `User-Agent: Moji/<version>`, upgraded to `Moji/<version> (user: <username>)` after resolving and caching the authenticated account once via `me`. Discovery queries `queryScenes` (using `code` filtering for release codes/prefixes with automatic `text` fallback on endpoints without `code`) and omits `searchScene` / `searchPerformer`.
- **Caching** — StashBox catalog and performer metadata is cached in `cache/stashbox/cache.db` (default TTL **72 hours**, configurable **12–360 hours** with 30-day stale fallback), trending feeds are cached for **6 hours**, and proxied artwork and task covers are persisted locally.

---

## Homepage Dashboard Widget

Moji exposes `GET /api/v1/widget/homepage`, returning `attention`, `active`, `waiting`, and `completedLast24Hours` task counts using the same aggregation as the Console.

<details>
<summary><strong>Example <code>services.yaml</code> snippet for Homepage</strong></summary>

```yaml
- Media:
    - Moji:
        href: http://192.168.1.10:10000
        widget:
          type: customapi
          url: http://moji:10000/api/v1/widget/homepage
          refreshInterval: 30000
          # Required only when Moji account authentication is enabled:
          headers:
            ApiKey: "your-moji-api-key"
          mappings:
            - field: attention
              label: Attention
              format: number
            - field: active
              label: Active
              format: number
            - field: waiting
              label: Waiting
              format: number
            - field: completedLast24Hours
              label: 24h Ingested
              format: number
```

- **`attention`** — Blocked tasks awaiting resource choice, file confirmation, or error recovery.
- **`active`** — Queued, sourcing, downloading, transferring, or scanning tasks.
- **`waiting`** — Tasks waiting for the next scheduled resource check.
- **`completedLast24Hours`** — Completed tasks whose recorded library ingest time falls within the last 24 hours.

Use a `widget.url` reachable from the Homepage container (not `localhost` if Homepage runs in its own container). When Moji account authentication is enabled, supply a Moji API key via `headers.ApiKey`—do not use Stash or Jackett credentials.

</details>

---

## Versions & Upgrades

Git tags are the sole release version source, resolved by [`scripts/version.sh`](scripts/version.sh) for Make, Vite, and Docker builds:

- Clean tag `v0.2.0` → `0.2.0`; prerelease `v0.3.0-rc.1` → `0.3.0-rc.1`.
- Untagged commits → `dev-<commit>` (plus `-dirty` when modified).
- Plain `go build` / `go run` outside Make produce `dev`; use `make moji` or `make moji-run` for Git-derived versions.

### Upgrading & Downgrading

1. Stop Moji and back up your `/data` mount (including `config.yaml` and SQLite files).
2. Pull the updated official image (or rebuild from source) and recreate the container with the same mounts:

```sh
# Official Docker Hub image (leonnya/moji)
docker compose pull && docker compose up -d

# Or source-built Compose checkout
docker compose up -d --build

docker compose exec moji moji --version
```

Supported database schema upgrades are applied automatically by the storage manager (`config_version: 4` is required for current configurations). To downgrade, stop Moji and restore the matching pre-upgrade configuration and database backup before starting the older binary—older versions intentionally reject newer schemas. Consult [Settings](docs/settings.md) and [Database operations](docs/database-operations.md) before upgrading older installations.

<details>
<summary><strong>Publishing a release via GitHub Actions</strong></summary>

Commit changes, create one annotated SemVer tag (`vMAJOR.MINOR.PATCH` with an optional prerelease suffix, without `+metadata`), and push:

```sh
git tag -a v0.2.0 -m "Release 0.2.0"
git push origin v0.2.0
```

CI runs Go, frontend, Playwright E2E, indexer-compatibility, and native `linux/amd64` + `linux/arm64` Docker smoke tests, then reuses those exact tested image artifacts to merge and publish multi-arch manifests to Docker Hub (`leonnya/moji`, configured via `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`):
- Stable release tags publish `leonnya/moji:<version>` and update `latest`.
- Prerelease tags publish `leonnya/moji:<version>` without moving `latest`.
- Successful `main` builds update `edge`. All published builds also receive `sha-<commit>`.

</details>

---

## Architecture & Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Go 1.25 (`CGO_ENABLED=0`), `gqlgen` GraphQL API + `graphql-ws` subscriptions, pure-Go SQLite (`modernc.org/sqlite`), embedded Cardigann v11 engine (`goquery`, `regexp2`, `ojg`) |
| **Frontend** | React 19, TypeScript 5.8, Vite 7, React Router 7, `urql` + `@urql/exchange-graphcache`, `i18next`, ECharts 6, SCSS design tokens |
| **Media & Runtime** | Alpine 3.23, `ffmpeg` / `ffprobe` (for multi-part assembly & subtitle shifting), `tini`, non-root runtime |
| **CLI Utilities** | `cmd/moji` (server), `cmd/moji-storage` (offline backup/restore/repair), `cmd/moji-config` (config validation), `cmd/moji-indexer-{check,replay}` (definition compatibility & replay) |
| **Versioning & CI** | Git-tag SemVer via [`scripts/version.sh`](scripts/version.sh); GitHub Actions runs Go unit/race/FFmpeg tests, Web unit/i18n/build, Playwright full-stack E2E, indexer compatibility checks, and native `amd64` + `arm64` Docker smoke tests |

---

## Documentation

| Category | Guides |
| --- | --- |
| **Deployment & Operations** | [Docker packaging](docs/docker.md) · [Settings & authentication](docs/settings.md) · [Database operations](docs/database-operations.md) · [Downloader management](docs/downloader.md) |
| **Sourcing & Delivery** | [Indexer setup & recovery](docs/indexers.md) · [Resource selection rules](docs/resource-selection.md) · [Media delivery & Stash ingest](docs/media-delivery.md) |

Day-to-day feature guides (including performer activity scoring, subscriptions, tasks, and troubleshooting) are also built into the Web UI's **Help** drawer in English and Simplified Chinese.

---

## Development

### Local Setup

Requires **Go 1.25** (see [`go.mod`](go.mod)), **Node.js 22**, and **npm**. Install `ffmpeg` and `ffprobe` in `PATH` when testing multi-part video assembly. Python 3 is used by repository doc and release-verification tests.

```sh
# 1. Prepare local config from docker/config.example.yaml (update URLs and local paths)
cp docker/config.example.yaml ./config.yaml

# 2. Build frontend & backend
npm --prefix web ci
make web-build
make moji

# 3. Start backend on :10000
./moji -config ./config.yaml
```

For hot-reloading frontend work, run `make web-dev` in a second terminal (Vite serves port `5173` and proxies `/api` and `/graphql` to `:10000`). Useful runtime flags and environment variables:
- `-config` / `MOJI_CONFIG` — Path to `config.yaml`.
- `-addr` — Backend listen address (default `:10000`).
- `MOJI_WEB_DIST` — Frontend bundle directory (default `web/dist`).
- `-data-dir` / `-backup-dir` — Database and backup roots independent of the config path.

After modifying Moji's GraphQL schema, regenerate both Go and TypeScript bindings with `make generate-moji-graphql`.

### Verification Suite

```sh
# Backend tests, FFmpeg media assembly tests, and doc/script checks
go test ./...
make test-media
python3 .agents/scripts/check_docs.py
python3 .agents/scripts/check_docs_test.py
python3 scripts/version_test.py
python3 scripts/docker_publish_test.py

# Frontend tests, strict i18n checks, production build, and full-stack E2E
npm --prefix web test
npm --prefix web run i18n:check
npm --prefix web run build
npm --prefix web run test:e2e

# Multi-stage container build and smoke tests
make docker-build
make docker-test
```

### Internationalization

The UI supports Simplified Chinese (`zh-CN`) and English (`en`), with an `auto` preference following the browser. UI copy uses semantic `i18next` keys stored in `web/src/i18n/resources.ts`. After editing locale resources, run `npm --prefix web run i18n:export` followed by `npm --prefix web run i18n:check` (enforces aligned keys, non-empty values, matching interpolation variables, and no hard-coded CJK UI strings).

`qps-ploc` and `ar-XB` are development-only pseudo-locales for text-expansion and RTL checks. GraphQL UI errors expose stable `extensions.code`, `params`, and `correlationId` values so the frontend translates error codes instead of displaying raw server diagnostics.

---

## Third-Party Notices

Moji's built-in Cardigann v11 engine and encoding compatibility tables include third-party attributions and license notices documented in [`internal/cardigann/NOTICE.md`](internal/cardigann/NOTICE.md) and bundled inside the Docker image under `/usr/share/licenses/moji/cardigann/`.
