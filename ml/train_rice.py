"""Train, evaluate, and optionally publish the RiceLeafDiseaseBD v3 classifier."""

from __future__ import annotations

import argparse
import datetime
import json
import math
import os
import re
import shutil
import tempfile
import time
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from pathlib import PurePosixPath
from typing import Any

try:
    from .train import train_model
except ImportError:
    from train import train_model


SOURCE_ID = "riceleafdiseasebd-v3"
SOURCE_URL = "https://data.mendeley.com/datasets/86s4jzj2m4/3"
DATASET_CITATION = (
    "Munna, M. M. H. et al. (2026). RiceLeafDiseaseBD: A Field-Based Annotated "
    "Smartphone Image Dataset of Healthy and Diseased Rice Leaves from Bangladesh, "
    "version 3. Mendeley Data. https://doi.org/10.17632/86s4jzj2m4.3"
)
CLASS_LABELS = {
    "healthy": "Rice Healthy",
    "blast": "Rice Blast",
    "brownspot": "Rice Brown Spot",
    "leafsmut": "Rice Leaf Smut",
    "ricetungro": "Rice Tungro",
    "sheathblight": "Rice Sheath Blight",
}
WORKBOOK_MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
WORKBOOK_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
WORKBOOK_PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
VALIDATION_CAPTURE_DAY = "capture-day:2025-04-25"
TEST_CAPTURE_DAY = "capture-day:2025-05-03"
MINIMUM_PUBLISH_MACRO_F1 = 0.60
MINIMUM_PUBLISH_CLASS_RECALL = 0.50
SPLIT_STRATEGY = (
    "Capture-day holdout from Dataset metadata.xlsx: 2025-04-25 validation, "
    "2025-05-03 test, all other capture days train."
)


def normalize_class_name(name: str) -> str:
    return "".join(character for character in name.casefold() if character.isalnum())


def capture_day_from_filename(filename: str) -> str:
    epoch_match = re.fullmatch(r"(\d{13})\.[^.]+", filename)
    if epoch_match:
        return datetime.datetime.fromtimestamp(
            int(epoch_match.group(1)) / 1000,
            tz=datetime.timezone.utc,
        ).date().isoformat()
    date_match = re.search(r"(?<!\d)(20\d{6})(?:[_-]?\d{6})?(?!\d)", filename)
    if date_match:
        return datetime.datetime.strptime(date_match.group(1), "%Y%m%d").date().isoformat()
    raise ValueError(f"Could not determine a capture date from source filename {filename!r}.")


def load_capture_groups(
    class_root: Path,
    class_mapping: dict[str, str],
) -> tuple[dict[str, str], dict[str, str]]:
    metadata_path = class_root.parent / "Dataset metadata.xlsx"
    if not metadata_path.is_file():
        raise FileNotFoundError(f"Rice capture metadata workbook is missing: {metadata_path}")

    with zipfile.ZipFile(metadata_path) as workbook:
        shared_root = ET.fromstring(workbook.read("xl/sharedStrings.xml"))
        shared_strings = [
            "".join(text.text or "" for text in item.iter(f"{{{WORKBOOK_MAIN_NS}}}t"))
            for item in shared_root.findall(f"{{{WORKBOOK_MAIN_NS}}}si")
        ]
        workbook_root = ET.fromstring(workbook.read("xl/workbook.xml"))
        relationships_root = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
        relationships = {item.attrib["Id"]: item.attrib["Target"] for item in relationships_root}
        metadata_sheet = next(
            (
                sheet
                for sheet in workbook_root.findall(f"{{{WORKBOOK_MAIN_NS}}}sheets/{{{WORKBOOK_MAIN_NS}}}sheet")
                if sheet.attrib.get("name") == "Image_Metadata"
            ),
            None,
        )
        if metadata_sheet is None:
            raise ValueError(f"Image_Metadata worksheet is missing from {metadata_path}")
        relation_id = metadata_sheet.attrib[f"{{{WORKBOOK_REL_NS}}}id"]
        sheet_target = relationships[relation_id].lstrip("/")
        sheet_path = sheet_target if sheet_target.startswith("xl/") else f"xl/{sheet_target}"
        sheet_root = ET.fromstring(workbook.read(sheet_path))
        worksheet_rows = sheet_root.findall(
            f"{{{WORKBOOK_MAIN_NS}}}sheetData/{{{WORKBOOK_MAIN_NS}}}row"
        )

    source_classes = {normalize_class_name(name): name for name in class_mapping}
    image_groups: dict[str, str] = {}
    for row in worksheet_rows:
        cells: dict[str, str] = {}
        for cell in row.findall(f"{{{WORKBOOK_MAIN_NS}}}c"):
            cell_type = cell.attrib.get("t")
            value = cell.find(f"{{{WORKBOOK_MAIN_NS}}}v")
            if cell_type == "inlineStr":
                text = "".join(
                    item.text or "" for item in cell.iter(f"{{{WORKBOOK_MAIN_NS}}}t")
                )
            elif value is not None and cell_type == "s":
                text = shared_strings[int(value.text or "0")]
            else:
                text = (value.text or "") if value is not None else ""
            column = "".join(character for character in cell.attrib["r"] if character.isalpha())
            cells[column] = text

        if cells.get("A", "").strip().casefold() == "class":
            continue
        source_class = source_classes.get(normalize_class_name(cells.get("A", "")))
        original_filename = cells.get("B", "")
        output_filename = cells.get("C", "")
        if not source_class and not original_filename and not output_filename:
            continue
        if source_class is None or not original_filename or not output_filename:
            raise ValueError(f"Incomplete image metadata row in {metadata_path}: {cells}")
        if PurePosixPath(output_filename.replace("\\", "/")).name != output_filename.replace("\\", "/"):
            raise ValueError(f"Unexpected path in rice metadata filename: {output_filename!r}")

        relative = f"{source_class}/{output_filename}".casefold()
        image_path = class_root / source_class / output_filename
        if not image_path.is_file():
            raise FileNotFoundError(f"Metadata references a missing rice image: {image_path}")
        group = f"capture-day:{capture_day_from_filename(original_filename)}"
        if relative in image_groups:
            raise ValueError(f"Rice metadata maps an image more than once: {relative}")
        image_groups[relative] = group

    actual_images = {
        path.relative_to(class_root).as_posix().casefold()
        for source_class in class_mapping
        for path in (class_root / source_class).rglob("*")
        if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
    }
    if actual_images != set(image_groups):
        raise ValueError(
            "Rice metadata does not map the complete original-image tree "
            f"(unmapped files: {len(actual_images - set(image_groups))}; "
            f"missing files: {len(set(image_groups) - actual_images)})."
        )

    groups = set(image_groups.values())
    if VALIDATION_CAPTURE_DAY not in groups or TEST_CAPTURE_DAY not in groups:
        raise ValueError("The reviewed validation/test capture days are absent from the rice metadata.")
    group_assignments = {group: "train" for group in groups}
    group_assignments[VALIDATION_CAPTURE_DAY] = "validation"
    group_assignments[TEST_CAPTURE_DAY] = "test"
    return image_groups, group_assignments


def load_acquisition_manifest(data_dir: Path) -> dict[str, Any]:
    manifest_path = data_dir / "datasets" / "RiceLeafDiseaseBD-v3" / "acquisition.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(
            f"Verified RiceLeafDiseaseBD v3 acquisition manifest is missing: {manifest_path}. "
            "Run ml/data/download_rice_dataset.py first."
        )
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if (
        manifest.get("dataset_id") != "86s4jzj2m4"
        or manifest.get("version") != 3
        or manifest.get("license") != "CC BY 4.0"
        or manifest.get("archive_sha256") != "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e"
        or manifest.get("archive_size_bytes") != 5_632_829_086
    ):
        raise ValueError(f"Rice dataset acquisition manifest does not match the reviewed Mendeley v3 source: {manifest_path}")
    archive_path = Path(manifest["archive"])
    if not archive_path.is_file() or archive_path.stat().st_size != manifest["archive_size_bytes"]:
        raise FileNotFoundError(f"Verified RiceLeafDiseaseBD archive is missing or incomplete: {archive_path}")
    return manifest


def discover_class_root(dataset_root: Path) -> tuple[Path, dict[str, str]]:
    root = dataset_root.expanduser().resolve()
    if not root.is_dir():
        raise FileNotFoundError(f"Rice dataset directory does not exist: {root}")

    candidates: list[tuple[Path, dict[str, str]]] = []
    pending = [root]
    while pending:
        candidate = pending.pop()
        child_dirs = sorted(
            (path for path in candidate.iterdir() if path.is_dir()),
            key=lambda path: path.name.casefold(),
        )
        matching = {normalize_class_name(directory.name): directory.name for directory in child_dirs}
        if all(name in matching for name in CLASS_LABELS):
            candidates.append((candidate, {matching[key]: label for key, label in CLASS_LABELS.items()}))
            continue
        pending.extend(reversed(child_dirs))

    if len(candidates) != 1:
        original_candidates = [
            (path, mapping)
            for path, mapping in candidates
            if normalize_class_name(path.name) == "originalimages"
        ]
        if len(original_candidates) == 1:
            return original_candidates[0]
        paths = [str(path) for path, _ in candidates]
        raise ValueError(
            "Expected exactly one directory containing all six RiceLeafDiseaseBD class folders; "
            f"found {len(candidates)}: {paths}. Pass the precise extracted dataset directory."
        )
    return candidates[0]


def make_training_config(
    class_root: Path,
    class_mapping: dict[str, str],
    image_groups: dict[str, str],
    group_assignments: dict[str, str],
    archive_manifest: dict[str, Any],
    seed: int,
    epochs: int,
    batch_size: int,
) -> dict[str, Any]:
    classes = [CLASS_LABELS[key] for key in CLASS_LABELS]
    return {
        "seed": seed,
        "model_version": "riceleafdiseasebd-v3-mobilenetv3-small",
        "classes": classes,
        "sources": [{
            "id": SOURCE_ID,
            "root": str(class_root.resolve()),
            "enabled": True,
            "original_only": True,
            "infer_filename_groups": False,
            "image_groups": image_groups,
            "class_mapping": class_mapping,
        }],
        "image_size": 224,
        "batch_size": batch_size,
        "epochs": epochs,
        "learning_rate": 0.0003,
        "backbone_learning_rate": 0.00001,
        "weight_decay": 0.0001,
        "patience": 3,
        "num_workers": 4,
        "pretrained": True,
        "field_color_augmentation": True,
        "split": {"train": 0.6, "validation": 0.2, "test": 0.2},
        "group_assignments": group_assignments,
        "split_strategy": SPLIT_STRATEGY,
        "source_url": SOURCE_URL,
        "dataset_version": "3",
        "license": "CC BY 4.0",
        "dataset_citation": DATASET_CITATION,
        "dataset_archive_sha256": archive_manifest["archive_sha256"],
        "dataset_archive_size_bytes": archive_manifest["archive_size_bytes"],
        "crop_coverage": ["Rice/Paddy"],
        "limitations": [
            "Only healthy, blast, brown spot, leaf smut, rice tungro, and sheath blight labels are included; bacterial leaf blight and other diseases are not covered.",
            "Images were collected in Gazipur, Bangladesh, during Summer 2025, focusing on BRRI dhan28 and BRRI dhan29; generalization elsewhere is unverified.",
            "Classifier scores are uncalibrated screening scores, not confirmed diagnoses or field-validated accuracy.",
            "The dataset's bounding-box annotations are not used by this image-level classifier.",
        ],
    }


def publish_model(
    run_dir: Path,
    publish_dir: Path,
    overwrite: bool = False,
    allow_low_quality: bool = False,
) -> list[Path]:
    files = [
        (run_dir / "disease_model.onnx", "disease_classifier.onnx"),
        (run_dir / "disease_labels.json", "disease_labels.json"),
        (run_dir / "metadata.json", "disease_metadata.json"),
    ]
    missing = [str(source) for source, _ in files if not source.is_file()]
    if missing:
        raise FileNotFoundError(f"Rice model run is incomplete; missing files: {missing}")
    metadata = json.loads((run_dir / "metadata.json").read_text(encoding="utf-8"))
    metrics = metadata.get("metrics", {})
    export = metadata.get("onnx_export", {})
    labels = json.loads((run_dir / "disease_labels.json").read_text(encoding="utf-8"))
    expected_classes = list(CLASS_LABELS.values())
    per_class = metrics.get("per_class", {})
    macro_f1 = metrics.get("macro_f1")
    quality_passed = (
        isinstance(macro_f1, (int, float))
        and math.isfinite(macro_f1)
        and macro_f1 >= MINIMUM_PUBLISH_MACRO_F1
        and all(
            isinstance(per_class.get(label, {}).get("recall"), (int, float))
            and math.isfinite(per_class[label]["recall"])
            and per_class[label]["recall"] >= MINIMUM_PUBLISH_CLASS_RECALL
            for label in expected_classes
        )
    )
    if (
        metadata.get("source_dataset") != SOURCE_ID
        or metadata.get("source_url") != SOURCE_URL
        or metadata.get("class_count") != len(expected_classes)
        or labels.get("classes") != expected_classes
        or metrics.get("classes") != expected_classes
        or metrics.get("test_count", 0) <= 0
        or any(per_class.get(label, {}).get("support", 0) <= 0 for label in expected_classes)
        or metadata.get("split_strategy") != SPLIT_STRATEGY
        or export.get("parity_passed") is not True
        or export.get("max_abs_error", float("inf")) >= 1e-4
        or metadata.get("license") != "CC BY 4.0"
        or metadata.get("dataset_citation") != DATASET_CITATION
        or metadata.get("dataset_archive_sha256") != "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e"
    ):
        raise ValueError(
            "Rice model failed its source, six-class, held-out test, capture-day holdout, license, or ONNX parity checks."
        )
    if not quality_passed and not allow_low_quality:
        raise ValueError(
            "Rice model failed publication quality gates: held-out macro-F1 must be at least "
            f"{MINIMUM_PUBLISH_MACRO_F1:.2f} and every class recall must be at least "
            f"{MINIMUM_PUBLISH_CLASS_RECALL:.2f}."
        )

    existing = [publish_dir / name for _, name in files if (publish_dir / name).exists()]
    if existing and not overwrite:
        raise FileExistsError(f"Rice model files already exist; pass --overwrite to replace them: {existing}")
    publish_dir.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="farmwise-rice-model-", dir=publish_dir.parent) as temp_dir:
        staging = Path(temp_dir)
        for source, name in files:
            if name != "disease_metadata.json":
                shutil.copy2(source, staging / name)
                continue
            public_metadata = dict(metadata)
            public_metadata["quality_gate"] = {
                "passed": quality_passed,
                "overridden": not quality_passed and allow_low_quality,
                "minimum_macro_f1": MINIMUM_PUBLISH_MACRO_F1,
                "minimum_per_class_recall": MINIMUM_PUBLISH_CLASS_RECALL,
            }
            if not quality_passed and allow_low_quality:
                public_metadata["deployment_status"] = "experimental_low_quality"
            audit = metadata.get("dataset_audit")
            if isinstance(audit, dict):
                public_metadata["dataset_audit"] = {
                    key: audit[key]
                    for key in (
                        "image_count",
                        "usable_unique_images",
                        "corrupt_image_count",
                        "same_label_duplicate_image_count",
                        "conflicting_duplicate_group_count",
                        "conflicting_duplicate_image_count",
                        "excluded_augmented_count",
                    )
                    if key in audit
                }
            export_metadata = metadata.get("onnx_export")
            if isinstance(export_metadata, dict):
                public_export_metadata = dict(export_metadata)
                public_export_metadata["path"] = "disease_classifier.onnx"
                public_export_metadata["labels_path"] = "disease_labels.json"
                public_metadata["onnx_export"] = public_export_metadata
            (staging / name).write_text(json.dumps(public_metadata, indent=2), encoding="utf-8")
        publish_dir.mkdir(parents=True, exist_ok=True)
        for _, name in files:
            os.replace(staging / name, publish_dir / name)
    return [publish_dir / name for _, name in files]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default=os.environ.get("FARMWISE_DATA_DIR"))
    parser.add_argument("--dataset-root", type=Path)
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--seed", type=int, default=20261129)
    parser.add_argument("--publish-dir", type=Path, default=Path("apps/web/public/models/rice"))
    parser.add_argument("--publish-run", type=Path, help="Publish an already trained run after reviewing its held-out metrics.")
    parser.add_argument(
        "--allow-low-quality",
        action="store_true",
        help="Explicitly publish a run that fails the quality thresholds, marked experimental in metadata.",
    )
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()
    if not args.data_dir:
        parser.error("Provide --data-dir or set FARMWISE_DATA_DIR so source provenance can be verified.")
    if args.epochs < 1 or args.batch_size < 1:
        parser.error("--epochs and --batch-size must be positive.")
    if args.allow_low_quality and not args.publish_run:
        parser.error("--allow-low-quality requires --publish-run.")

    data_dir = Path(args.data_dir).expanduser().resolve()
    archive_manifest = load_acquisition_manifest(data_dir)
    if args.publish_run:
        run_dir = args.publish_run.expanduser().resolve()
        metadata = json.loads((run_dir / "metadata.json").read_text(encoding="utf-8"))
        published = publish_model(
            run_dir,
            args.publish_dir.resolve(),
            args.overwrite,
            args.allow_low_quality,
        )
        print(json.dumps({"run_dir": str(run_dir), "metrics": metadata["metrics"], "published": [str(path) for path in published]}, indent=2))
        return

    dataset_root = args.dataset_root or data_dir / "datasets" / "RiceLeafDiseaseBD-v3" / "extracted"
    class_root, class_mapping = discover_class_root(dataset_root)
    image_groups, group_assignments = load_capture_groups(class_root, class_mapping)
    config = make_training_config(
        class_root,
        class_mapping,
        image_groups,
        group_assignments,
        archive_manifest,
        args.seed,
        args.epochs,
        args.batch_size,
    )
    run_dir = data_dir / "runs" / f"rice-{time.strftime('%Y%m%d-%H%M%S')}"
    run_dir.mkdir(parents=True, exist_ok=True)
    config_path = run_dir / "training_config.json"
    config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")
    metadata = train_model(config, run_dir)
    print(json.dumps({"run_dir": str(run_dir), "metrics": metadata["metrics"]}, indent=2))


if __name__ == "__main__":
    main()
