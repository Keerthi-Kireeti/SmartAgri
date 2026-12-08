"""Download and safely extract the licensed RiceLeafDiseaseBD v3 source archive."""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
import stat
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any


DATASET_ID = "86s4jzj2m4"
DATASET_VERSION = 3
SOURCE_URL = f"https://data.mendeley.com/datasets/{DATASET_ID}/{DATASET_VERSION}"
FILES_API_URL = f"https://data.mendeley.com/public-api/datasets/{DATASET_ID}/files"
ARCHIVE_NAME = "RiceLeafDiseaseBD.zip"
ARCHIVE_SIZE = 5_632_829_086
ARCHIVE_SHA256 = "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e"


def fetch_archive_record() -> dict[str, Any]:
    query = urllib.parse.urlencode({
        "folder_id": "root",
        "version": DATASET_VERSION,
        "$start": 0,
        "$limit": 1000,
    })
    request = urllib.request.Request(
        f"{FILES_API_URL}?{query}",
        headers={
            "Accept": "application/vnd.mendeley-public-dataset.1+json",
            "User-Agent": "FarmWiseAI dataset downloader/1.0",
            "Referer": SOURCE_URL,
        },
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        records = json.load(response)
    if not isinstance(records, list):
        raise ValueError(f"Mendeley returned an invalid file listing: {records}")
    record = next((item for item in records if item.get("filename") == ARCHIVE_NAME), None)
    if record is None:
        raise FileNotFoundError(f"{ARCHIVE_NAME} was not listed in the official Mendeley dataset.")
    details = record.get("content_details", {})
    if details.get("size") != ARCHIVE_SIZE or details.get("sha256_hash") != ARCHIVE_SHA256:
        raise ValueError("The official archive size or SHA-256 differs from the reviewed v3 record.")
    return record


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def split_ranges(start: int, end: int, count: int) -> list[tuple[int, int]]:
    if start < 0 or end < start or count < 1:
        raise ValueError("Invalid byte range or parallel download count.")
    length = end - start + 1
    chunk_size = (length + count - 1) // count
    return [
        (chunk_start, min(end, chunk_start + chunk_size - 1))
        for chunk_start in range(start, end + 1, chunk_size)
    ]


def _write_range_state(path: Path, state: dict[str, Any], lock: threading.Lock) -> None:
    with lock:
        temporary_path = path.with_suffix(path.suffix + ".tmp")
        temporary_path.write_text(json.dumps(state, indent=2), encoding="utf-8")
        os.replace(temporary_path, path)


def download_archive(record: dict[str, Any], archive_path: Path, parallelism: int = 6) -> None:
    if parallelism < 1:
        raise ValueError("Parallelism must be at least one.")
    details = record["content_details"]
    url = details["download_url"]
    partial_path = archive_path.with_suffix(archive_path.suffix + ".part")
    state_path = partial_path.with_suffix(partial_path.suffix + ".ranges.json")
    if state_path.exists():
        if not partial_path.is_file():
            raise FileNotFoundError(f"Partial download state exists without its archive data: {partial_path}")
        state = json.loads(state_path.read_text(encoding="utf-8"))
        if state.get("size_bytes") != ARCHIVE_SIZE or state.get("sha256") != ARCHIVE_SHA256:
            raise ValueError(f"Partial download state does not match the reviewed archive: {state_path}")
        ranges = state.get("ranges")
        if not isinstance(ranges, list):
            raise ValueError(f"Partial download range list is invalid: {state_path}")
    else:
        offset = partial_path.stat().st_size if partial_path.exists() else 0
        if offset >= ARCHIVE_SIZE:
            actual_hash = sha256_file(partial_path)
            if actual_hash != ARCHIVE_SHA256:
                raise IOError(f"Complete partial archive SHA-256 mismatch: expected {ARCHIVE_SHA256}, got {actual_hash}.")
            os.replace(partial_path, archive_path)
            return
        ranges = []
        if offset:
            ranges.append({"start": 0, "end": offset - 1, "completed": True})
        ranges.extend(
            {"start": start, "end": end, "completed": False}
            for start, end in split_ranges(offset, ARCHIVE_SIZE - 1, parallelism)
        )
        state = {"size_bytes": ARCHIVE_SIZE, "sha256": ARCHIVE_SHA256, "ranges": ranges}

    next_byte = 0
    for item in sorted(ranges, key=lambda value: value["start"]):
        if item["start"] != next_byte or item["end"] < item["start"]:
            raise ValueError(f"Partial download ranges have a gap or overlap: {state_path}")
        next_byte = item["end"] + 1
    if next_byte != ARCHIVE_SIZE:
        raise ValueError(f"Partial download ranges do not cover the expected archive: {state_path}")

    with partial_path.open("r+b" if partial_path.exists() else "w+b") as file:
        file.truncate(ARCHIVE_SIZE)
    lock = threading.Lock()
    progress = {
        "bytes": sum(item["end"] - item["start"] + 1 for item in ranges if item.get("completed")),
        "reported": 0,
    }
    print(f"Resuming RiceLeafDiseaseBD v3 at {progress['bytes']:,} of {ARCHIVE_SIZE:,} bytes.", flush=True)

    def fetch_range(item: dict[str, Any]) -> None:
        if item.get("completed"):
            return
        start, end = item["start"], item["end"]
        request = urllib.request.Request(url, headers={
            "Range": f"bytes={start}-{end}",
            "User-Agent": "FarmWiseAI dataset downloader/1.0",
            "Referer": SOURCE_URL,
        })
        last_error: Exception | None = None
        for attempt in range(5):
            try:
                with urllib.request.urlopen(request, timeout=120) as response:
                    expected_range = f"bytes {start}-{end}/{ARCHIVE_SIZE}"
                    if response.status != 206 or response.headers.get("Content-Range") != expected_range:
                        raise IOError(f"Unexpected Mendeley response for byte range {start}-{end}.")
                    with partial_path.open("r+b") as file:
                        file.seek(start)
                        remaining = end - start + 1
                        while remaining:
                            block = response.read(min(1024 * 1024, remaining))
                            if not block:
                                raise IOError(f"Truncated Rice archive range {start}-{end}.")
                            file.write(block)
                            remaining -= len(block)
                            with lock:
                                progress["bytes"] += len(block)
                                if progress["bytes"] - progress["reported"] >= 100 * 1024 * 1024:
                                    print(f"Downloaded {progress['bytes']:,} of {ARCHIVE_SIZE:,} bytes.", flush=True)
                                    progress["reported"] = progress["bytes"]
                        file.flush()
                        os.fsync(file.fileno())
                item["completed"] = True
                _write_range_state(state_path, state, lock)
                return
            except (urllib.error.URLError, TimeoutError, OSError) as error:
                last_error = error
                if attempt < 4:
                    time.sleep(min(2 ** attempt, 30))
        raise IOError(f"Could not download Rice archive byte range {start}-{end}: {last_error}") from last_error

    with concurrent.futures.ThreadPoolExecutor(max_workers=parallelism) as executor:
        futures = [executor.submit(fetch_range, item) for item in ranges if not item.get("completed")]
        for future in concurrent.futures.as_completed(futures):
            future.result()

    actual_size = partial_path.stat().st_size
    if actual_size != ARCHIVE_SIZE:
        raise IOError(f"Rice archive size mismatch: expected {ARCHIVE_SIZE}, got {actual_size}. The partial file is kept for resume.")
    actual_hash = sha256_file(partial_path)
    if actual_hash != ARCHIVE_SHA256:
        state["ranges"] = [
            {"start": start, "end": end, "completed": False}
            for start, end in split_ranges(0, ARCHIVE_SIZE - 1, parallelism)
        ]
        _write_range_state(state_path, state, lock)
        raise IOError(f"Rice archive SHA-256 mismatch: expected {ARCHIVE_SHA256}, got {actual_hash}. The partial file and range state are kept for inspection.")
    os.replace(partial_path, archive_path)
    state_path.unlink(missing_ok=True)


def safe_extract(archive_path: Path, destination: Path) -> None:
    resolved_destination = destination.resolve()
    with zipfile.ZipFile(archive_path) as archive:
        for item in archive.infolist():
            target = (resolved_destination / item.filename).resolve()
            if not target.is_relative_to(resolved_destination):
                raise ValueError(f"Archive entry escapes the extraction directory: {item.filename}")
            unix_mode = item.external_attr >> 16
            if stat.S_ISLNK(unix_mode):
                raise ValueError(f"Archive contains an unsupported symbolic link: {item.filename}")
        archive.extractall(resolved_destination)


def acquire(data_dir: Path) -> dict[str, Any]:
    dataset_dir = data_dir / "datasets" / "RiceLeafDiseaseBD-v3"
    dataset_dir.mkdir(parents=True, exist_ok=True)
    archive_path = dataset_dir / ARCHIVE_NAME
    record = fetch_archive_record()
    if archive_path.exists():
        if archive_path.stat().st_size == ARCHIVE_SIZE and sha256_file(archive_path) == ARCHIVE_SHA256:
            pass
        elif archive_path.stat().st_size < ARCHIVE_SIZE:
            partial_path = archive_path.with_suffix(archive_path.suffix + ".part")
            if partial_path.exists():
                raise FileExistsError(f"Both a partial archive and an incomplete archive path exist: {archive_path}")
            os.replace(archive_path, partial_path)
            download_archive(record, archive_path)
        else:
            raise IOError(f"Existing archive failed size/SHA-256 verification: {archive_path}")
    else:
        download_archive(record, archive_path)

    extracted_path = dataset_dir / "extracted"
    if not extracted_path.exists():
        staging_path = Path(tempfile.mkdtemp(prefix="riceleafdiseasebd-v3-", dir=dataset_dir))
        safe_extract(archive_path, staging_path)
        (staging_path / ".source_archive.json").write_text(
            json.dumps({"sha256": ARCHIVE_SHA256, "size_bytes": ARCHIVE_SIZE}, indent=2),
            encoding="utf-8",
        )
        os.replace(staging_path, extracted_path)
    else:
        marker_path = extracted_path / ".source_archive.json"
        if not marker_path.is_file():
            raise FileExistsError(f"Extraction directory exists without a verification marker; inspect it before reusing: {extracted_path}")
        marker = json.loads(marker_path.read_text(encoding="utf-8"))
        if marker.get("sha256") != ARCHIVE_SHA256 or marker.get("size_bytes") != ARCHIVE_SIZE:
            raise ValueError(f"Existing extraction marker does not match the reviewed archive: {marker_path}")

    manifest = {
        "dataset_id": DATASET_ID,
        "version": DATASET_VERSION,
        "source_url": SOURCE_URL,
        "archive": str(archive_path),
        "archive_size_bytes": ARCHIVE_SIZE,
        "archive_sha256": ARCHIVE_SHA256,
        "license": "CC BY 4.0",
        "extracted_path": str(extracted_path),
        "acquired_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    manifest_path = dataset_dir / "acquisition.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default=os.environ.get("FARMWISE_DATA_DIR"))
    args = parser.parse_args()
    if not args.data_dir:
        parser.error("Provide --data-dir or set FARMWISE_DATA_DIR to an external directory.")
    result = acquire(Path(args.data_dir).expanduser().resolve())
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
