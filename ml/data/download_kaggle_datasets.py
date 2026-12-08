"""Download the two reviewed Kaggle datasets outside the repository."""

from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DATASETS = {
    "disease": {
        "handle": "nirmalsankalana/crop-pest-and-disease-detection",
        "license": "CC0: Public Domain (Kaggle dataset metadata)",
        "task": "image classification",
    },
    "pests": {
        "handle": "rupankarmajumdar/crop-pests-dataset",
        "license": "MIT (Kaggle dataset metadata)",
        "task": "YOLO object detection",
    },
}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def image_count(root: Path) -> int:
    return sum(1 for path in root.rglob("*") if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS)


def validate_dataset(kind: str, root: Path) -> dict[str, Any]:
    if kind == "disease":
        classes = []
        for directory in sorted(root.iterdir()):
            if directory.is_dir() and image_count(directory):
                classes.append({"name": directory.name, "images": image_count(directory)})
        if len(classes) != 22:
            raise ValueError(f"Expected 22 disease-class folders, found {len(classes)} under {root}.")
        return {"class_count": len(classes), "classes": classes, "image_count": sum(item["images"] for item in classes)}

    yaml_path = root / "data.yaml"
    split_dirs = [root / split / "images" for split in ("train", "valid", "test")]
    if not yaml_path.is_file() or not all(path.is_dir() for path in split_dirs):
        raise ValueError(f"The pest dataset is missing data.yaml or one of train/valid/test images under {root}.")
    counts = {split: image_count(root / split / "images") for split in ("train", "valid", "test")}
    if not all(counts.values()):
        raise ValueError(f"The pest dataset has an empty image split: {counts}.")
    return {"image_counts": counts, "image_count": sum(counts.values()), "yaml": str(yaml_path)}


def download(data_dir: Path, selected: list[str]) -> dict[str, Any]:
    cache_dir = data_dir / "kagglehub-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    os.environ["KAGGLEHUB_CACHE"] = str(cache_dir)
    try:
        import kagglehub
    except ImportError as error:
        raise RuntimeError("Install KaggleHub with `python -m pip install -r ml/requirements-gpu.txt`.") from error

    records = []
    for kind in selected:
        metadata = DATASETS[kind]
        root = Path(kagglehub.dataset_download(metadata["handle"])).resolve()
        details = validate_dataset(kind, root)
        records.append({
            "id": kind,
            "handle": metadata["handle"],
            "version": root.name,
            "license": metadata["license"],
            "task": metadata["task"],
            "status": "downloaded_and_validated",
            "root": str(root),
            **details,
        })

    manifest = {
        "downloaded_at": datetime.now(timezone.utc).isoformat(),
        "cache_dir": str(cache_dir.resolve()),
        "datasets": records,
        "notice": "Kaggle metadata licenses do not independently verify the rights of every aggregated source image.",
    }
    manifest_path = data_dir / "kaggle_acquisition.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default=os.environ.get("FARMWISE_DATA_DIR"))
    parser.add_argument("--dataset", choices=("all", *DATASETS), default="all")
    args = parser.parse_args()
    if not args.data_dir:
        parser.error("Provide --data-dir or set FARMWISE_DATA_DIR to an external directory.")
    data_dir = Path(args.data_dir).expanduser().resolve()
    data_dir.mkdir(parents=True, exist_ok=True)
    selected = list(DATASETS) if args.dataset == "all" else [args.dataset]
    print(json.dumps(download(data_dir, selected), indent=2))


if __name__ == "__main__":
    main()
