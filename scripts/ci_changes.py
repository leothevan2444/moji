#!/usr/bin/env python3
"""Classify changed repository paths to scope PR CI jobs without external actions."""

import argparse
import json
import os
from pathlib import Path
import subprocess

DOCKER_MATRIX_AMD64 = [{"arch": "amd64", "runner": "ubuntu-latest"}]
DOCKER_MATRIX_ALL = [
    {"arch": "amd64", "runner": "ubuntu-latest"},
    {"arch": "arm64", "runner": "ubuntu-24.04-arm"},
]


DOC_EXACT = {
    "AGENTS.md",
    "README.md",
    ".github/copilot-instructions.md",
}
DOC_PREFIXES = (
    ".agents/",
    "docs/",
)
INDEXER_PREFIXES = (
    "internal/cardigann/",
    "internal/indexer/",
    "internal/indexeradmin/",
    "internal/indexerdefs/",
    "cmd/moji-indexer-",
    "scripts/indexer-",
)
INDEXER_EXACT = {
    ".github/workflows/ci.yml",
    ".github/workflows/indexer-compatibility.yml",
    "go.mod",
    "go.sum",
    "scripts/ci_changes.py",
}


def normalize_path(path):
    normalized = path.replace("\\", "/")
    while normalized.startswith("./"):
        normalized = normalized[2:]
    return normalized


def is_doc_only_path(path):
    normalized = normalize_path(path)
    if normalized in DOC_EXACT:
        return True
    return any(normalized.startswith(prefix) for prefix in DOC_PREFIXES)


def is_indexer_path(path):
    normalized = normalize_path(path)
    if normalized in INDEXER_EXACT:
        return True
    return any(normalized.startswith(prefix) for prefix in INDEXER_PREFIXES)


def classify(event_name, changed_files):
    if event_name != "pull_request":
        return {
            "docs_only": False,
            "run_web": True,
            "run_web_e2e": True,
            "run_docker": True,
            "docker_matrix": DOCKER_MATRIX_ALL,
            "run_indexer_compat": True,
        }

    files = [item.strip() for item in changed_files if item.strip()]
    if not files:
        return {
            "docs_only": False,
            "run_web": True,
            "run_web_e2e": True,
            "run_docker": True,
            "docker_matrix": DOCKER_MATRIX_AMD64,
            "run_indexer_compat": True,
        }

    docs_only = all(is_doc_only_path(item) for item in files)
    run_indexer = any(is_indexer_path(item) for item in files)
    return {
        "docs_only": docs_only,
        "run_web": not docs_only,
        "run_web_e2e": not docs_only,
        "run_docker": not docs_only,
        "docker_matrix": DOCKER_MATRIX_AMD64,
        "run_indexer_compat": run_indexer,
    }


def git_changed_files(base_sha, head_sha):
    result = subprocess.run(
        ["git", "diff", "--name-only", f"{base_sha}...{head_sha}"],
        check=True,
        text=True,
        stdout=subprocess.PIPE,
    )
    return result.stdout.splitlines()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--event", required=True)
    parser.add_argument("--base-sha", default="")
    parser.add_argument("--head-sha", default="")
    parser.add_argument("--github-output", type=Path, default=None)
    args = parser.parse_args()

    changed = []
    if args.event == "pull_request" and args.base_sha and args.head_sha:
        changed = git_changed_files(args.base_sha, args.head_sha)
    outputs = classify(args.event, changed)

    lines = []
    for key, value in outputs.items():
        if isinstance(value, bool):
            encoded = "true" if value else "false"
        else:
            encoded = json.dumps(value, separators=(",", ":"))
        lines.append(f"{key}={encoded}")
    for line in lines:
        print(line)

    output_path = args.github_output
    if output_path is None and os.environ.get("GITHUB_OUTPUT"):
        output_path = Path(os.environ["GITHUB_OUTPUT"])
    if output_path is not None:
        with output_path.open("a", encoding="utf-8") as handle:
            handle.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
