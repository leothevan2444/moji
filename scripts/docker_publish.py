"""Publish the exact native images tested by this GitHub Actions run."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess


ARCHITECTURES = ("amd64", "arm64")
VERSION_LABEL = "org.opencontainers.image.version"
REVISION_LABEL = "org.opencontainers.image.revision"
DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
SHA256_HEX = re.compile(r"[0-9a-f]{64}")


def docker(*args, capture=False):
    result = subprocess.run(
        ["docker", *map(str, args)], check=True, text=True,
        stdout=subprocess.PIPE if capture else None,
    )
    return result.stdout if capture else None


def sha256_file(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_archive_checksum(archive):
    checksum_file = Path(f"{archive}.sha256")
    if not checksum_file.is_file():
        return
    expected = checksum_file.read_text().strip().split()[0].lower()
    if not SHA256_HEX.fullmatch(expected):
        raise ValueError(f"Invalid archive checksum in {checksum_file}")
    actual = sha256_file(archive)
    if actual != expected:
        raise ValueError(f"Archive checksum mismatch for {archive}: expected {expected}, got {actual}")


def image_content_identity(info, arch, version, revision):
    if info.get("Os") != "linux" or info.get("Architecture") != arch:
        raise ValueError(f"Expected linux/{arch}, got {info.get('Os')}/{info.get('Architecture')}")
    config = info.get("Config") or {}
    labels = dict(config.get("Labels") or {})
    if labels.get(VERSION_LABEL) != version or labels.get(REVISION_LABEL) != revision:
        raise ValueError(f"linux/{arch} image version or source revision does not match this CI run")
    image_id = info.get("Id", "")
    if not DIGEST.fullmatch(image_id):
        raise ValueError(f"Invalid linux/{arch} image ID: {image_id}")

    # Compare storage-driver-independent content (layer DiffIDs + runtime config)
    # because Docker's classic overlay2 driver reports the config digest as Id
    # while Docker 29+ containerd image store reports an OCI manifest/index digest.
    rootfs = info.get("RootFS") or {}
    layers = rootfs.get("Layers") or []
    if rootfs.get("Type") != "layers" or not layers or not all(isinstance(layer, str) and DIGEST.fullmatch(layer) for layer in layers):
        raise ValueError(f"Invalid linux/{arch} image RootFS layers")

    exposed_ports = sorted((config.get("ExposedPorts") or {}).keys())
    signature = (
        info.get("Os"),
        info.get("Architecture"),
        tuple(layers),
        tuple(config.get("Entrypoint") or ()),
        tuple(config.get("Cmd") or ()),
        tuple(config.get("Env") or ()),
        config.get("User") or "",
        config.get("WorkingDir") or "",
        tuple(exposed_ports),
        tuple(sorted(labels.items())),
    )
    return image_id, signature


def allowed_repo_prefixes(image):
    prefixes = {image}
    first = image.split("/", 1)[0]
    if "." not in first and ":" not in first and first != "localhost":
        if "/" in image:
            prefixes.add(f"docker.io/{image}")
        else:
            prefixes.add(f"docker.io/library/{image}")
    return prefixes


def extract_pushed_digest(digests, image):
    prefixes = allowed_repo_prefixes(image)
    matched = set()
    for ref in digests or ():
        if not isinstance(ref, str) or "@" not in ref:
            continue
        repo, digest = ref.split("@", 1)
        if repo in prefixes and DIGEST.fullmatch(digest):
            matched.add(digest)
    if len(matched) != 1:
        raise ValueError(f"Expected one pushed digest for {image}, got {sorted(matched)}")
    return f"{image}@{next(iter(matched))}"


def publish(artifacts, image, version, revision, run_key, metadata):
    if not re.fullmatch(r"[0-9]+-[0-9]+", run_key):
        raise ValueError("Run key must contain the GitHub run ID and attempt")
    tags = metadata.get("tags", [])
    if not tags or not all(isinstance(tag, str) and tag.startswith(image + ":") for tag in tags):
        raise ValueError("Release tags must belong to the configured image repository")
    labels = dict(metadata.get("labels", {}))
    for key, expected in ((VERSION_LABEL, version), (REVISION_LABEL, revision)):
        if labels.get(key, expected) != expected:
            raise ValueError(f"Release metadata does not match {key}")

    # Check that both complete artifacts exist and match their recorded metadata
    # before loading or pushing anything.
    images = {}
    for arch in ARCHITECTURES:
        directory = Path(artifacts) / f"moji-image-{arch}"
        archive = directory / "image.tar"
        if not archive.is_file():
            raise ValueError(f"Missing tested linux/{arch} image archive: {archive}")
        verify_archive_checksum(archive)
        info = json.loads((directory / "image.json").read_text())[0]
        _, expected_signature = image_content_identity(info, arch, version, revision)
        images[arch] = (archive, expected_signature)

    # Load each archive and verify its storage-driver-independent content identity,
    # keeping the current daemon's loaded image ID for tagging and pushing.
    loaded_ids = {}
    for arch, (archive, expected_signature) in images.items():
        docker("image", "load", "--input", archive)
        local_tag = f"moji-ci-{arch}:{version}"
        loaded = json.loads(docker("image", "inspect", local_tag, capture=True))[0]
        loaded_id, loaded_signature = image_content_identity(loaded, arch, version, revision)
        if loaded_signature != expected_signature:
            raise ValueError(f"Loaded linux/{arch} image differs from the tested image")
        loaded_ids[arch] = loaded_id
        print(f"Verified linux/{arch}: {loaded_id}", flush=True)

    # Unique staging tags prevent concurrent CI runs from mixing architectures.
    sources = []
    for arch in ARCHITECTURES:
        staging = f"{image}:ci-{run_key}-{arch}"
        docker("image", "tag", loaded_ids[arch], staging)
        docker("image", "push", staging)
        pushed = json.loads(docker("image", "inspect", staging, capture=True))[0]
        sources.append(extract_pushed_digest(pushed.get("RepoDigests"), image))

    command = ["buildx", "imagetools", "create"]
    for tag in dict.fromkeys(tags):
        command.extend(("--tag", tag))
    docker(*command, *sources)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifacts", required=True, type=Path)
    parser.add_argument("--image", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--run-key", required=True)
    args = parser.parse_args()
    publish(**vars(args), metadata=json.loads(os.environ["DOCKER_METADATA_JSON"]))


if __name__ == "__main__":
    main()
