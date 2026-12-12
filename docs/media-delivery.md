# Clean movie delivery

Moji owns download file selection and the delivery artifact. Stash owns library
metadata, identification, generated playback resources, and the existing task
completion checks.

## Validation before submission

Every task first confirms a StashBox film and retains its endpoint, scene ID and
metadata. Providing a torrent does not bypass film or release-date validation.
See [task creation](task-creation.md).

Movies with no verified resource remain in sourcing as normal pending work.
The sourcing worker searches again every six hours by default, without an
attempt limit or expiry. Change `tasks.sourcing_retry_interval_hours`
(1–168 hours) in **Settings → Tasks & subscriptions** to adjust this interval independently
of performer metadata polling. The task card and details show the next check;
"Check resources now" bypasses the wait. Search options and the last/next check
times are persisted, so tracking survives restarts. A newly found candidate
must pass the same validation before download submission. Transient search and
resource-acquisition failures schedule another check;
per-site details remain available in indexer execution history. Identity conflicts,
duplicate-library/torrent, invalid-request and state-storage errors require
operator intervention. No legacy blocked-state conversion is performed.
Deleting a waiting task stops its tracking.

Waiting tasks also offer "Choose or add a resource" alongside the immediate
automatic check. The panel accepts a magnet link, a `.torrent` upload up to
8 MiB, or an indexer search result. All three resume the original task after
the same identity checks. A rejected manual resource leaves its automatic
tracking plan intact. Uploads use GraphQL multipart requests and are retained
privately in SQLite so retries and interrupted submissions keep the original
torrent, including any private trackers, instead of replacing it with a magnet.

Automatic sourcing checks candidate codes before applying download submission.
Matching uses the confirmed film’s complete code, ignoring case and surrounding
whitespace. Separators, leading zeroes and provider suffixes are not rewritten;
a fuzzy search hit does not establish identity. HTTP torrents are fetched by
Moji, limited to 8 MiB, and checked
against the task code in the torrent name and video paths, including UTF-8 name
variants. The exact verified file is uploaded to qBittorrent with its computed
info hash retained for progress matching. qBittorrent does not need to fetch the
indexer's download URL.

Invalid candidates are skipped. If no candidate passes validation, the task
remains in sourcing and queued tasks schedule their next resource check.
Manual candidate resolution and download retries perform the same checks. Pure magnets validate
their candidate title and display name before submission; their file contents
are checked by the metadata and file-selection workflow below.

## File plan

`internal/mediafiles` classifies torrent entries into four kinds: `MAIN`,
`SUBTITLE`, `DISCARD`, and `UNKNOWN_VIDEO` (video extensions include `.rmvb`). A
task's trusted release code anchors matching, including advertising-domain
removal, case-insensitive full-code matching and part suffixes. It does not
infer a film identity from filenames or normalize separators/zero-padding. When
valid ordered movie parts are already matched (minimum size `>= 200 MiB`),
unmatched videos smaller than `50 MiB` and under `5%` of the largest matched
movie part are discarded as `SMALL_UNMATCHED_VIDEO`. Output filenames use a
filesystem-safe form of the confirmed metadata code; existing task paths are not
automatically renamed.

File selection and ordering survive restarts. The production managed repository
stores original qB indices, relative paths, sizes, reasons, subtitle policy,
ordered parts and priority-application state in core `task_file_plans` and
`task_files`. `tasks.file_plan_json` belongs to the old standalone schema and
query adaptation, not the current production table. See
[storage and recovery](database-operations.md) for the schema and upgrade boundary.

Production construction enables file preparation in `configureTaskRuntime`.
qBittorrent receives `stopCondition=MetadataReceived`; non-magnet submissions are
also stopped on add. Once metadata exists, Moji stops the torrent, applies file
priorities using original qB indices, and starts only the selected download.
Unknown videos or ambiguous/missing part order remain paused for manual review.
The optional initial paused flag is respected. Download completion is based on
selected file progress, never completion of excluded extras.

`resolveTaskFiles` accepts video indices in playback order for a blocked download.
It validates against the server-owned file plan and cannot select arbitrary
paths. The subtitle toggle controls every language; subtitles explicitly naming
another release are excluded. No subtitle language detector is used.

## Preparation and publication

Ingest always prepares a movie and delivers it using COPY or MOVE. Configure all
four roots: qB download, Moji download, Moji library, and Stash library. Single
movies are published as `CODE/CODE.ext`, retaining the source extension
and bytes without requiring media tools. Multiple distinct parts require `ffmpeg`
and `ffprobe` in PATH and are published as `CODE/CODE.mkv`. Stash scans the
corresponding `Stash library root/CODE` directory.

The persisted preparation queue uses `TRANSFERRING/PENDING`. At most one task
holds the processing slot. Active processing uses `TRANSFERRING/RUNNING` and a
lifecycle context independent of the HTTP request and progress polling timeout.
A process shutdown cancels tools and leaves a recoverable checkpoint. Deleting a
task cancels its preparation. A failed preparation stays blocked before Stash.

The preparer validates source containment and declared video sizes and hashes
files to remove byte-identical videos. If one distinct movie remains, it copies
the file unchanged and checks the copy against the source hash. Embedded tracks,
metadata, and chapters remain intact, regardless of the subtitle setting. No
`ffprobe` or `ffmpeg` call is made for single-file delivery, including retained
external subtitles. This verifies file integrity, not media decodability.

For multiple distinct parts, it probes stream compatibility, losslessly
concatenates into `CODE/CODE.mkv`, and checks output duration before publication.
It does not silently re-encode incompatible parts. During merging, embedded
subtitle streams follow the subtitle retention setting. Selected part text
subtitles are normalized to SRT and shifted using preceding video durations; whole-movie
subtitles retain their format. Conflicting tracks or unsupported part bitmap
subtitles block publication instead of producing misleading captions.

Work stays in a private temporary directory with a `.stashignore` file. After
all artifacts are ready, the movie directory is renamed into place on the same
filesystem. Only the final directory is submitted to Stash. A separate
`.moji-receipts` directory contains task-owned signatures and output hashes for
recovery, including the output video filename; legacy receipts without that
filename still recover their MKV output. These bookkeeping files are not in the
submitted movie directory.
An existing unrelated or modified target is never reused or overwritten.

COPY retains downloaded files. MOVE first stops qBittorrent, publishes the full
artifact set, and then removes only selected sources; recovery tolerates already
removed sources. Completed delivery checkpoints proceed through the existing
Stash scan/generate/identify workflow without repeating preparation.

## Stash identification settings

When fingerprints return no match, Moji can search the configured StashBox
sources by the task's exact code and save one unique result through Stash.
Only successful zero-match fingerprint checks for every configured source allow
this fallback. The accepted result must match both the complete code and the
task’s StashBox endpoint/scene ID. Final ingest verification requires that exact
association in Stash; a matching code alone is insufficient.
This path follows Stash's saved Identify defaults and source overrides,
including cover images, field strategies, entity creation, performer gender
filters, skip markers, and the organized flag. Ambiguous identities are kept
for manual review even if Stash's general multiple-match option is disabled.

If cover replacement is enabled and scraping supplies an image, Moji verifies
the image saved in Stash before completing the identification plan. Disabling
cover replacement preserves the current image. Missing source images do not
cause an invented replacement. Name conflicts and changed settings remain
visible for review. An interrupted save resumes its recorded selection;
it does not switch to another search result. Already completed tasks are not
automatically scraped again when the application is updated.

## Optional Stash deletion when deleting a task

The deletion confirmation has an unchecked option to also remove linked Stash
scenes, their files (including funscripts), and generated files. It applies only
to that confirmation and is never saved as a preference. The existing task
deletion policy continues to control qBittorrent independently.

Stash performs the deletion using its native API and rules, including its trash
and shared-file protection behavior. Moji checks the stored scene IDs and task
delivery directory first. If Stash cannot confirm deletion, Moji keeps the task
for review and retry; a batch reports each failed task separately. No linked
scene IDs means there is nothing to delete in Stash. Retrying reconciles missing
scenes rather than repeating a directory-wide cleanup.

The Stash option is disabled when no selected task has a linked scene ID, with
a tooltip explaining the missing association. A failed identification does not
disable it if scanning already created and linked the scene; deletion uses the
saved scene ID without requiring scraped titles, codes, or performer metadata.

## Validation

Tool-independent tests cover original-format single-file COPY/MOVE, subtitles,
deduplication to one file, size checks, cancellation, and legacy receipt recovery.
Media integration tests create real FFmpeg clips and check ordered assembly,
byte-level deduplication, subtitle offsets, subtitle exclusion, cancellation,
output ownership, and refusal to reuse modified outputs. Runtime tests cover
file priorities, manual ordering, persisted plans, independent background work,
bounded preparation, failures, retries, and shutdown recovery. GraphQL and UI
tests cover the subtitle switch and ordered file selection.

Run `make test-media` with FFmpeg installed to require and execute the media tests.
