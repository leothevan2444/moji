# Moji

Moji is a self-hosted companion for [Stash](https://github.com/stashapp/stash)
that tracks JAV performers and releases, searches for torrents with built-in
indexers or optional [Jackett](https://github.com/Jackett/Jackett), and downloads them with
[qBittorrent](https://www.qbittorrent.org/).

Moji prepares and delivers the movie files. Stash handles library scanning,
metadata identification, and generated playback resources. Moji orchestrates
those Stash operations and uses Stash APIs for exact-film identification fallback;
it never writes directly to the Stash database.

## Current features

- Optional account login and named external API keys, with configurable browser
  origins for HTTP and WebSocket integrations. See [access settings](docs/settings.md#access-and-authentication).
- Performer subscriptions, with automatic checks scheduled from recent release
  activity, manual checks, and check history.
- Release policies for solo, group, compilation and VR movies. Movies requiring
  a decision go to Download review; future releases are tracked separately and
  rechecked when due.
- Built-in torrent search using a runtime-downloaded Cardigann v11 definition
  library, with optional [Jackett](https://github.com/Jackett/Jackett), shared
  site ordering, proxy/FlareSolverr settings, and reusable resource-selection rules.
- Movie tasks confirmed against a configured StashBox source, with duplicate
  checks, persisted progress, retries, manual source selection and file confirmation.
- Torrent file selection that excludes recognized advertisements, samples,
  screenshots, and other extras. Ambiguous videos wait for manual selection.
- Complete release-code matching, ordered movie-part assembly, and removal of
  byte-identical duplicate video files. Single movies retain their original
  bytes and extension; compatible parts are joined without re-encoding.
- Optional retention and merging of existing subtitles, including time shifting
  for movie parts. Moji does not generate or translate subtitles.
- Stash scanning, resource generation, identification and verification after file
  delivery. Metadata completeness depends on the sources configured in Stash.
- qBittorrent monitoring and controls, torrent details, transfer settings and
  optional cleanup after library ingest or when disk space is low.
- A responsive web UI in Simplified Chinese and English, with aggregate search,
  StashBox discovery and trending movies, light/dark themes, a browser-local NSFW
  image-blur switch, service status, logs and runtime settings.

Display task counts in Homepage with the built-in Custom API widget; see
[Homepage widget setup](docs/homepage-widget.md).

## Services and setup

Moji connects existing services rather than replacing them:

| Service | Used for |
| --- | --- |
| Stash | Performer records, subscription markers, library state, scanning and identification |
| StashBox sources configured in Stash | Confirmed movie identities, performer releases, discovery and trending lists |
| qBittorrent | Torrent metadata, file downloading and seeding |
| Built-in indexers and/or Jackett | Finding download resources |

StashBox sources and their credentials are configured in Stash; their priority
can be adjusted in Moji. Movie tasks require a confirmed StashBox movie and a
complete release code, including when the user supplies a resource link.

Moji can start without all integrations configured, but the corresponding
features remain unavailable. An initial qBittorrent login failure does not stop
Moji from starting; it reconnects in the background.

## Docker quick start

Docker Compose is the recommended deployment method. The image includes the
built web UI, Moji, FFmpeg, and ffprobe; host installation of FFmpeg is not needed.
The following steps build a local image from source, without assuming a public
registry image.

You need Docker with Compose. Configure qBittorrent and Stash services reachable
from the Moji container to enable downloading and delivery. Configure Stash's
library and identification sources for the movies Moji will deliver.

For a new installation, run Docker Compose from the repository root.
Existing installations using `./docker/compose.sh` should keep using that
command and `docker/.env` until [switching Compose projects](docs/docker.md#start-with-compose).
Both projects use the same default data directory. Run only one at a time.

Clone the repository, then prepare the directories and configuration:

```sh
git clone https://github.com/leothevan2444/moji.git
cd moji
mkdir -p docker/data docker/downloads docker/library
cp docker/config.example.yaml docker/data/config.yaml
printf 'MOJI_UID=%s\nMOJI_GID=%s\n' "$(id -u)" "$(id -g)" > .env
```

Edit `docker/data/config.yaml` before starting:

- Set the qBittorrent URL, username, and password to enable downloading.
- Set the Stash URL and API key, if authentication is enabled.
- Set the download and library roots described below. For an existing media
  setup, point the Compose mounts at those existing host directories.

Then build and start Moji. A plain local build reports version `dev`.
See [Docker packaging](docs/docker.md#start-with-compose) for Git versioning.

```sh
docker compose up -d --build
docker compose exec moji moji --version
```

Compose automatically merges a local `compose.override.yml` with `compose.yml`.
Keep host-specific settings in that ignored file. Use `docker compose config`
to check the effective paths and port before starting.

Open <http://localhost:10000>. The default port binding accepts connections from
the Docker host only. To allow access from your local network, add
`MOJI_BIND_ADDRESS=0.0.0.0` to `.env` and recreate the container.

In **Settings → Indexers → Definition library**, download the definitions, then
add and configure sites under **Sites**. No sites are enabled automatically.
For an existing Jackett installation, configure its URL and API key under
**External Jackett** and enable it. Built-in and external sites can share the
search order. See [indexer setup and recovery](docs/indexers.md).

In Stash, configure the StashBox sources needed for movie lookup and identification.
In Moji, review **Settings → Tasks & subscriptions → Release policy** and
**Resource selection** before enabling subscriptions. The example configuration
routes solo, group, compilation and VR movies to manual review. Without an active
resource rule group, Moji applies no additional user filtering; movie identity
and duplicate checks still apply.

Manage the service from the repository root.

```sh
docker compose ps
docker compose logs -f moji
docker compose down
```

## Using Moji

| Page or window | Main actions |
| --- | --- |
| Home | Search across services, inspect task and subscription progress, open Download review, Upcoming releases, and the downloader list |
| Tasks | Filter and sort tasks, inspect progress and failures, retry, choose resources or files, and perform batch actions |
| Performers | Browse Stash performers, manage subscriptions, inspect release activity and check history, and select movies for download |
| Discover | Search configured StashBox sources or indexers, browse trending movies, and create a task from a magnet or torrent link |
| Settings | Configure service connections, indexers, resource rules, release and cleanup policies, paths, language and timezone |

Home search combines saved Moji movie/task records, Moji-tagged qB torrents,
and Stash movies and performers. Typing shows live results; Enter or Search opens
three result columns with shared pagination. Linked tasks and torrents appear
together. StashBox and indexers are searched only when explicitly requested from
the result window.

To create a task, select a StashBox movie from Discover or a performer's movies,
or supply a magnet/torrent link and confirm its corresponding movie. Searching
alone does not create tasks. See [task creation](docs/task-creation.md).

Tasks show persisted progress through sourcing, downloading, file preparation and
Stash ingest. Download completion alone is not library completion. Tasks that
need a resource choice, file selection or error resolution remain available for
manual action; retries continue through the same task workflow. All task entry
points open the same detail window, with the same state-dependent operations;
viewing or managing a task does not require switching to the task center.

Download review is a separate window accessible from Home and performer views.
Users can approve, decline or reconsider movies and explicitly retry approved
movies whose task creation failed. Browse Upcoming releases from Home; these
movies are rechecked before proceeding under the current release policy.

The downloader list provides search, filters, controls and expandable details.
Opening it from a search result prefills the target Hash and expands its details;
clear the search to browse other torrents. Closing the window returns to the
original search. Movies already in the Stash library open in Stash.

Subscribed-performer checks run automatically on activity-based schedules;
manual checks are also available. Background updates preserve the current view,
while user-requested reads show loading feedback. Theme and NSFW image-blur
preferences stay in the browser; language, timezone and other application
settings are saved in the selected configuration file.

## Configuration and directory mapping

The image runs as a non-root user. The quick start sets its UID and GID to match
your host user; existing media directories must grant that user the access
needed for reading downloads and writing prepared movies.

The default mounts, relative to the repository root, are:

| Host directory | Moji container path | Purpose |
| --- | --- | --- |
| `docker/data` | `/data` | Configuration, SQLite databases, logs, and caches |
| `docker/downloads` | `/downloads` | Downloads shared with qBittorrent |
| `docker/library` | `/library` | Prepared movies shared with Stash |

Mount the entire `/data` directory so UI configuration changes can be saved.
Configuration is stored at `/data/config.yaml`. To use existing media folders,
set `MOJI_DOWNLOADS_DIR` and `MOJI_LIBRARY_DIR` to their absolute host paths in
`.env`.

The same host files may have different paths in each service:

- `stash.ingest.downloads.qb_root` is the download root reported by qBittorrent;
  `stash.ingest.downloads.moji_root` is that directory as seen inside Moji.
- `stash.ingest.library.moji_root` is the destination inside Moji;
  `stash.ingest.library.stash_root` is that same directory inside Stash. Add the Stash
  path to Stash's configured libraries.

All four roots must be configured for delivery. The example uses `/downloads`
for both download roots and `/library` for both library roots. Moji and Stash
must share the actual library directory, not just use matching path names.

`stash.ingest.transfer.action` accepts `COPY` or `MOVE`. COPY retains downloaded
sources. MOVE stops the torrent and removes selected sources after the prepared
movie and subtitles have been delivered; it also requires write permission to
the download directory. `stash.ingest.keep_subtitles` controls subtitle retention.
`stash.ingest.generate_transcodes` defaults to `false`. Enable **Generate video transcodes**
under **Settings → Stash** to ask Stash to generate necessary video transcodes
during ingest. Covers, previews, timeline sprites, and pHash are generated regardless.

The example service URLs use `host.docker.internal` to reach ports published on
the Docker host. Use service names when connecting containers on a shared Docker
network, and attach Moji to that network. `localhost` inside Moji refers to the
Moji container.

See [Docker packaging](docs/docker.md) for all Compose options, image inspection,
permissions, and detailed path mapping.

Set the application timezone under **Settings → System**, or set `TZ` in
`.env` when using the default `system.timezone: auto`. The Compose default
is UTC. This timezone governs release-date decisions as well as displayed times.
Most settings save automatically; failed saves retain the pending edits for retry.
qBittorrent transfer limits and queueing settings are saved in qBittorrent itself.

Cleanup, subtitle retention and video transcoding are off by default in the
example configuration; file delivery uses COPY. Moji manages a torrent only when
it has the `moji` tag and a unique task association. Tagged torrents without a
task can be inspected but not controlled; missing tags are not restored automatically.
See [downloader management](docs/downloader.md) for controls and cleanup protection.

## Database storage

Application configuration is stored in the selected `config.yaml`. Moji defaults
to `.storage/database` under its working directory; use `-data-dir` to choose
another root. In Docker this resolves to `/data/.storage/database`, inside the
data volume.

Moji saves original task covers in `.storage/task-covers/` by default, or
`<data-dir>/task-covers/` when using a custom database root. Clearing the image
cache leaves these files intact. Deleting a task removes its cover. If a cover
is missing, opening the task retrieves it from its configured StashBox source
when available. Database backups omit this directory. Back it up separately
to preserve the exact artwork even if the source changes or disappears.

The database root contains a plain-text `CURRENT` pointer and isolated generation
directories. Each generation holds core task/release decisions, runtime observations
and search state, and a separate StashBox cache. New instances initialize this
layout. Incomplete existing layouts stop for explicit recovery; old flat database
layouts and JSON pointers are not accepted at startup.

Moji takes an initial core backup and then hourly backups, including configuration
and available delivery receipts. Keep each compressed `.tar.zst` file together
with its matching `.sqlite.json` manifest. Protected backups remain uncompressed.
The default location is `data-dir/backups`;
`-backup-dir` selects another directory. These backups do not include movie files,
Stash's database or its subscription markers. See [database operations](docs/database-operations.md)
for backup verification, supported upgrades, restore and offline repair.

## Versions and upgrades

Git tags are the only release version source; there is no `VERSION` file to
update. A clean checkout tagged `v0.2.0` builds version `0.2.0`. Prereleases such
as `v0.3.0-rc.1` build version `0.3.0-rc.1`. Untagged commits and modified working
trees build `dev-<commit>` and `dev-<commit>-dirty`, respectively.

[scripts/version.sh](scripts/version.sh) resolves this version for Make, Vite,
Docker builds via Make, and the legacy Compose wrapper. For root Compose,
[export the build variables](docs/docker.md#start-with-compose) to use this version.
Make and Docker inject the version into Go at link time. Vite uses it
for the frontend bundle and `web/dist/version.json`. The image's OCI version
label uses the same value. Plain `go build` and `go run` without the Makefile
produce version `dev`; use `make moji` or `make moji-run` for Git-derived versions.
Restart development servers or rebuild artifacts after changing Git revisions.

To publish a release, commit the changes, create one release tag on that commit,
and push it:

```sh
git tag -a v0.2.0 -m "Release 0.2.0"
git push origin v0.2.0
```

CI builds and smoke-tests `linux/amd64` and `linux/arm64` images on native runners.
After the Go, frontend, visual and indexer-compatibility checks also pass, publication reuses those
exact image artifacts and merges their platform manifests without rebuilding.
Configure the repository variable `DOCKERHUB_USERNAME` and secret
`DOCKERHUB_TOKEN` (with push access).
Stable release tags publish `<username>/moji:0.2.0` and update `latest`;
prereleases do not update `latest`. Successful `main` builds update `edge`.
All published builds also receive a `sha-<commit>` tag. Release tags must use
`vMAJOR.MINOR.PATCH` with an optional SemVer prerelease suffix, without `+metadata`.

Check the running version with:

```sh
docker compose exec moji moji --version
```

To upgrade an installation, stop Moji and back up `docker/data` (or your custom
`/data` mount), including the config and SQLite files. Check out the desired
source revision, then rebuild and recreate the container with the same mounts:

```sh
docker compose up -d --build
```

Container replacement preserves data in the host-mounted directories.
Configuration currently uses `config_version: 4`. Supported schema upgrades are
handled by the storage manager; unsupported layouts or removed configuration
fields require explicit conversion or recovery. Consult [settings](docs/settings.md)
and [database operations](docs/database-operations.md) before upgrading an older installation.
To downgrade, stop Moji and
restore the matching pre-upgrade configuration and database backup before
starting the old version. Changing only the program or image does not reverse
configuration or database migrations; older programs reject newer formats.

## Development and verification

Native execution is supported. Use Go as specified in [go.mod](go.mod), Node.js
22 and npm. Joining multiple movie parts requires FFmpeg with ffprobe in `PATH`;
single-file delivery does not require either tool. Python 3 is used by the
repository documentation and release-verification scripts; Docker is required for
the pinned browser checks and container smoke tests.

Create `config.yaml` from [the example](docker/config.example.yaml), replacing
container service URLs and `/data`, `/downloads`, and `/library` paths with your
local values. Then build and run from the
repository root:

```sh
npm --prefix web ci
make web-build
make moji
./moji -config ./config.yaml
```

For frontend development, run `make web-dev` in another terminal. Vite serves
the UI on port 5173 and proxies API requests to the backend on port 10000 by
default. Override the config path with `-config` or `MOJI_CONFIG`; the backend
listen address can be changed with `-addr`. Set `MOJI_WEB_DIST` when serving a
frontend build outside the default `web/dist` directory. `-data-dir` and
`-backup-dir` select the database and backup roots independently of the config path.

Run the relevant checks from the repository root:

```sh
go test ./...
python3 .agents/scripts/check_docs.py
python3 .agents/scripts/check_docs_test.py
python3 scripts/version_test.py
python3 scripts/docker_publish_test.py
npm --prefix web test
npm --prefix web run i18n:check
npm --prefix web run build
npm --prefix web run test:visual:docker
make test-media
make docker-build
make docker-test
```

`test-media` requires FFmpeg and ffprobe and exercises real movie-part assembly
and subtitle processing. `docker-test` uses temporary containers and a volume to
verify H.264/AAC assembly and subtitles, Docker health status, the web UI,
frontend and backend versions, read-only startup without Jackett or installed
definitions, local indexer state, graceful shutdown, and saved
settings and data across container replacement; it cleans up its test resources.
CI runs the Docker checks on both native amd64 and arm64 runners.

After changing Moji's GraphQL schema, run `make generate-moji-graphql` to update
the Go and frontend bindings. CI covers backend tests, frontend tests,
internationalization, the web build, visual regression, and Docker smoke tests.

Visual tests use the pinned Playwright Docker image from CI so browser binaries,
fonts (including Chinese glyphs), timezone and rendering libraries match the
reviewed baselines. Install frontend dependencies with `npm --prefix web ci`
before running the Docker wrapper on Linux. After an intentional UI change,
regenerate screenshots in that same environment and inspect the changed images:

```sh
npm --prefix web run test:visual:docker -- --update-snapshots=all
npm --prefix web run test:visual:docker
```

Keep the exact `@playwright/test` version, CI image and Docker wrapper image in
sync when upgrading Playwright. Visual fixtures execute queries against Moji's
GraphQL schema, fail on browser or fixture errors, and wait for loaded content
before taking screenshots. CI saves failing screenshots and traces in the
`visual-test-results` artifact; do not raise screenshot tolerances to accept
unexpected differences.

### Internationalization

The UI supports Simplified Chinese (`zh-CN`) and English (`en`), with an `auto`
preference that follows the browser. UI copy uses stable semantic `i18next` keys.
After editing locale resources, run `npm --prefix web run i18n:export`, then
`npm --prefix web run i18n:check`. The check enforces aligned locale keys,
non-empty values, matching interpolation variables, and no hard-coded CJK UI
strings.

`qps-ploc` and `ar-XB` are development resources for text expansion and RTL
checks, rather than user-facing locales. New locales need complete resources,
pseudo/RTL visual review, and review by a fluent speaker before being added to
`SUPPORTED_LOCALES`.

GraphQL UI errors use `extensions.code`, `params`, and `correlationId`. Translate
the stable error code instead of displaying raw server diagnostics; unknown codes
use a generic localized message, with the correlation ID available for log lookup.

## Further documentation

| Topic | Guide |
| --- | --- |
| Configuration and settings ownership | [Settings](docs/settings.md) |
| Site definitions, connections and recovery | [Indexers](docs/indexers.md) |
| Rule library, groups and search previews | [Resource selection](docs/resource-selection.md) |
| Movie confirmation and supplied resources | [Task creation](docs/task-creation.md) |
| Activity scoring and automatic check schedules | [Performer activity](docs/performer-activity.md) |
| Manual release decisions and retries | [Download review](docs/release-review-design.md) |
| File selection, merging, subtitles and ingest | [Media delivery](docs/media-delivery.md) |
| Torrent controls and cleanup | [Downloader management](docs/downloader.md) |
| Backups, restore and maintenance | [Database operations](docs/database-operations.md) |
| Compose options and path mapping | [Docker packaging](docs/docker.md) |
| Home status and external dashboard integration | [Home workspace](docs/home-workspace.md), [Homepage widget](docs/homepage-widget.md) |
