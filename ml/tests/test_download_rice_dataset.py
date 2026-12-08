from pathlib import Path
from zipfile import ZipFile

import pytest

from ml.data.download_rice_dataset import safe_extract, split_ranges


def test_split_ranges_cover_each_byte_once() -> None:
    ranges = split_ranges(11, 100, 4)

    assert ranges == [(11, 33), (34, 56), (57, 79), (80, 100)]


def test_split_ranges_reject_invalid_bounds() -> None:
    with pytest.raises(ValueError, match="Invalid byte range"):
        split_ranges(5, 4, 2)


def test_safe_extract_preserves_valid_dataset_paths(tmp_path: Path) -> None:
    archive_path = tmp_path / "source.zip"
    destination = tmp_path / "extracted"
    with ZipFile(archive_path, "w") as archive:
        archive.writestr("Healthy/leaf.jpg", b"sample")

    safe_extract(archive_path, destination)

    assert (destination / "Healthy" / "leaf.jpg").read_bytes() == b"sample"


def test_safe_extract_rejects_paths_outside_destination(tmp_path: Path) -> None:
    archive_path = tmp_path / "unsafe.zip"
    destination = tmp_path / "extracted"
    with ZipFile(archive_path, "w") as archive:
        archive.writestr("../escaped.txt", b"unsafe")

    with pytest.raises(ValueError, match="escapes"):
        safe_extract(archive_path, destination)

    assert not (tmp_path / "escaped.txt").exists()
