# Actual interpreter comparison

This tool executes the pinned **unmodified Jackett Cardigann implementation**
against Moji using the same synthetic YAML and scripted HTTP responses. It
records request method/URL/body/headers, parsed common release fields, challenge
type/prompt/image SHA-256, and final torrent SHA-256 or magnet. It loads no
production profiles, calls no websites, and creates no Moji tasks or downloader
operations.

Synthetic cases live in `cases/` (full login, search, download, pagination,
magnet, filter, and date scenarios) and `helper-cases/` (five fixed-clock
relative and fuzzy calendar date groups). Intentional differences from Jackett
(such as Prowlarr `Limit`/`Offset` handling, bracketed POST field names, and
Moji's `Referer` / `testlinktorrent` byte reuse) are declared explicitly per
case and fail if behavior drifts.

## Prepare a reference

Install the pinned .NET SDK development image explicitly:

```sh
docker pull mcr.microsoft.com/dotnet/sdk@sha256:6125486580cdf529a2a337d51c5557af08eaa04ef08b04f5b1d5a94f6bec7f1a
python3 scripts/indexer-diff/build_reference.py --download --work-dir /tmp/moji-indexer-reference
```

Use `--archive /path/to/archive.tar.gz` instead of `--download` when building
offline. Source commits, digests, SDK image, and NuGet lock digests are pinned
in `upstream.lock.json` and `nuget-locks/`; `dotnet restore --locked-mode` runs
in a read-only container and compiles in a separate network-disabled container.
Moji production has no Jackett or .NET runtime requirement from this tool.

## Run comparisons

```sh
GOCACHE=/tmp/moji-go-cache python3 scripts/indexer-diff/compare.py \
  --reference-root /tmp/moji-indexer-reference --report /tmp/moji-indexer-diff.json
python3 scripts/indexer-diff/compare_test.py
python3 scripts/indexer-diff/build_reference_test.py
```

Run the five fixed-clock helper groups separately, as CI does:

```sh
GOCACHE=/tmp/moji-go-cache python3 scripts/indexer-diff/compare.py \
  --reference-root /tmp/moji-indexer-reference \
  --case scripts/indexer-diff/helper-cases/relative-dates/scenario.json \
  --case scripts/indexer-diff/helper-cases/relative-dates-zero-ticks/scenario.json \
  --case scripts/indexer-diff/helper-cases/fuzzy-calendar/scenario.json \
  --case scripts/indexer-diff/helper-cases/fuzzy-calendar-boundaries/scenario.json \
  --case scripts/indexer-diff/helper-cases/fuzzy-time-only/scenario.json \
  --report /tmp/moji-relative-dates.json
```

Use repeated `--case path/to/scenario.json` to run a subset. Keep all fixtures
synthetic and write `--report` to a temporary private path.

## Difference policy

Raw engine output is compared with header-name casing and equivalent UTC
fractional formatting normalized. Exact intentional differences must be declared
under `expectedDifferences` (JSON pointer, both values, reason), and expected
failures under `expectedErrors`; unexpected differences or missing scenarios
exit non-zero. CI executes this suite via `.github/workflows/indexer-compatibility.yml`.
