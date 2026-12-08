import json
from pathlib import Path
from xml.sax.saxutils import escape
from zipfile import ZipFile

import pytest

from ml.train_rice import (
    CLASS_LABELS,
    DATASET_CITATION,
    SOURCE_ID,
    SOURCE_URL,
    SPLIT_STRATEGY,
    capture_day_from_filename,
    discover_class_root,
    load_capture_groups,
    make_training_config,
    publish_model,
)


def write_metadata_workbook(path: Path, rows: list[tuple[str, str, str]]) -> None:
    strings = ["Class", "Original_Filename", "New_Filename"]
    for row in rows:
        strings.extend(row)
    indexes = {value: index for index, value in enumerate(strings)}
    shared = (
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        f'count="{len(strings)}" uniqueCount="{len(strings)}">'
        + "".join(f"<si><t>{escape(value)}</t></si>" for value in strings)
        + "</sst>"
    )
    worksheet_rows = [("Class", "Original_Filename", "New_Filename"), *rows]
    worksheet = (
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
        + "".join(
            f'<row r="{row_index}">'
            + "".join(
                f'<c r="{column}{row_index}" t="s"><v>{indexes[value]}</v></c>'
                for column, value in zip("ABC", values)
            )
            + "</row>"
            for row_index, values in enumerate(worksheet_rows, start=1)
        )
        + "</sheetData></worksheet>"
    )
    workbook = (
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Image_Metadata" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    relationships = (
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        'Target="worksheets/sheet1.xml"/></Relationships>'
    )
    with ZipFile(path, "w") as archive:
        archive.writestr("xl/sharedStrings.xml", shared)
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", relationships)
        archive.writestr("xl/worksheets/sheet1.xml", worksheet)


def test_discovers_the_six_source_classes_case_and_separator_insensitively(tmp_path: Path) -> None:
    class_root = tmp_path / "source" / "Original Images"
    for folder in ("HEALTHY", "Blast", "Brown_Spot", "Leaf Smut", "Rice_Tungro", "Sheath-Blight"):
        (class_root / folder).mkdir(parents=True)

    discovered_root, mapping = discover_class_root(tmp_path / "source")

    assert discovered_root == class_root.resolve()
    assert mapping == {
        "HEALTHY": "Rice Healthy",
        "Blast": "Rice Blast",
        "Brown_Spot": "Rice Brown Spot",
        "Leaf Smut": "Rice Leaf Smut",
        "Rice_Tungro": "Rice Tungro",
        "Sheath-Blight": "Rice Sheath Blight",
    }


def test_rejects_ambiguous_class_roots(tmp_path: Path) -> None:
    for parent in ("original", "visualized"):
        for folder in ("Healthy", "Blast", "Brown Spot", "Leaf Smut", "Rice Tungro", "Sheath Blight"):
            (tmp_path / parent / folder).mkdir(parents=True)

    with pytest.raises(ValueError, match="found 2"):
        discover_class_root(tmp_path)


def test_prefers_original_images_over_labeled_visualizations(tmp_path: Path) -> None:
    for parent in ("Original images", "Annotated images ( visual with labels)"):
        for folder in ("Healthy", "Blast", "Brown spot", "Leaf smut", "Rice Tungro", "Sheath blight"):
            (tmp_path / parent / folder).mkdir(parents=True)

    class_root, _ = discover_class_root(tmp_path)

    assert class_root == (tmp_path / "Original images").resolve()


@pytest.mark.parametrize(
    ("filename", "expected"),
    [
        ("IMG20250401165527.jpg", "2025-04-01"),
        ("20250429_180929 (1).jpg", "2025-04-29"),
        ("1743593818130.jpg", "2025-04-02"),
    ],
)
def test_capture_day_parses_source_filename_formats(filename: str, expected: str) -> None:
    assert capture_day_from_filename(filename) == expected


def test_capture_groups_map_metadata_filenames_to_date_holdout_splits(tmp_path: Path) -> None:
    class_root = tmp_path / "Original images"
    entries = [
        ("Healthy", "IMG20250401165527.jpg", "Healthy_1.jpg"),
        ("Blast", "20250425_173808.jpg", "blast_1.jpg"),
        ("Rice Tungro", "20250503123456.jpg", "Rice Tungro_1.jpg"),
    ]
    for source_class, _, output_filename in entries:
        class_dir = class_root / source_class
        class_dir.mkdir(parents=True, exist_ok=True)
        (class_dir / output_filename).write_bytes(b"image")
    write_metadata_workbook(tmp_path / "Dataset metadata.xlsx", entries)

    image_groups, assignments = load_capture_groups(
        class_root,
        {"Healthy": "Rice Healthy", "Blast": "Rice Blast", "Rice Tungro": "Rice Tungro"},
    )

    assert image_groups == {
        "healthy/healthy_1.jpg": "capture-day:2025-04-01",
        "blast/blast_1.jpg": "capture-day:2025-04-25",
        "rice tungro/rice tungro_1.jpg": "capture-day:2025-05-03",
    }
    assert assignments == {
        "capture-day:2025-04-01": "train",
        "capture-day:2025-04-25": "validation",
        "capture-day:2025-05-03": "test",
    }


def test_training_config_preserves_exact_six_class_scope(tmp_path: Path) -> None:
    mapping = {name: label for name, label in zip(
        ("Healthy", "Blast", "Brown Spot", "Leaf Smut", "Rice Tungro", "Sheath Blight"),
        CLASS_LABELS.values(),
    )}
    manifest = {
        "archive_sha256": "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e",
        "archive_size_bytes": 5_632_829_086,
    }

    image_groups = {"healthy/healthy_1.jpg": "capture-day:2025-04-01"}
    group_assignments = {"capture-day:2025-04-01": "train"}
    config = make_training_config(
        tmp_path,
        mapping,
        image_groups,
        group_assignments,
        manifest,
        seed=7,
        epochs=3,
        batch_size=8,
    )

    assert config["classes"] == list(CLASS_LABELS.values())
    assert config["crop_coverage"] == ["Rice/Paddy"]
    assert config["license"] == "CC BY 4.0"
    assert config["dataset_archive_sha256"] == manifest["archive_sha256"]
    assert config["sources"][0]["image_groups"] == image_groups
    assert config["group_assignments"] == group_assignments
    assert config["backbone_learning_rate"] < config["learning_rate"]
    assert config["field_color_augmentation"] is True
    assert "bacterial leaf blight" in config["limitations"][0]


def test_publish_rejects_a_run_without_a_held_out_test_set(tmp_path: Path) -> None:
    run_dir = tmp_path / "run"
    run_dir.mkdir()
    classes = list(CLASS_LABELS.values())
    (run_dir / "disease_model.onnx").write_bytes(b"model")
    (run_dir / "disease_labels.json").write_text(json.dumps({"classes": classes}), encoding="utf-8")
    metadata = {
        "source_dataset": SOURCE_ID,
        "source_url": SOURCE_URL,
        "class_count": len(classes),
        "license": "CC BY 4.0",
        "dataset_citation": DATASET_CITATION,
        "dataset_archive_sha256": "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e",
        "metrics": {"classes": classes, "test_count": 0, "per_class": {label: {"support": 0} for label in classes}},
        "onnx_export": {"parity_passed": True, "max_abs_error": 0},
    }
    (run_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

    with pytest.raises(ValueError, match="held-out test"):
        publish_model(run_dir, tmp_path / "published")


def test_publish_rejects_a_model_without_the_capture_day_holdout(tmp_path: Path) -> None:
    run_dir = tmp_path / "run"
    run_dir.mkdir()
    classes = list(CLASS_LABELS.values())
    (run_dir / "disease_model.onnx").write_bytes(b"model")
    (run_dir / "disease_labels.json").write_text(json.dumps({"classes": classes}), encoding="utf-8")
    metadata = {
        "source_dataset": SOURCE_ID,
        "source_url": SOURCE_URL,
        "class_count": len(classes),
        "license": "CC BY 4.0",
        "dataset_citation": DATASET_CITATION,
        "dataset_archive_sha256": "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e",
        "split_strategy": "random image split",
        "metrics": {
            "classes": classes,
            "test_count": len(classes),
            "macro_f1": 0.8,
            "per_class": {label: {"support": 1, "recall": 0.8} for label in classes},
        },
        "onnx_export": {"parity_passed": True, "max_abs_error": 0},
    }
    (run_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

    with pytest.raises(ValueError, match="capture-day holdout"):
        publish_model(run_dir, tmp_path / "published")


@pytest.mark.parametrize(("macro_f1", "failing_recall"), [(0.59, 0.8), (0.8, 0.49)])
def test_publish_rejects_a_candidate_below_quality_thresholds(
    tmp_path: Path, macro_f1: float, failing_recall: float
) -> None:
    run_dir = tmp_path / "run"
    run_dir.mkdir()
    classes = list(CLASS_LABELS.values())
    (run_dir / "disease_model.onnx").write_bytes(b"model")
    (run_dir / "disease_labels.json").write_text(json.dumps({"classes": classes}), encoding="utf-8")
    metadata = {
        "source_dataset": SOURCE_ID,
        "source_url": SOURCE_URL,
        "class_count": len(classes),
        "license": "CC BY 4.0",
        "dataset_citation": DATASET_CITATION,
        "dataset_archive_sha256": "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e",
        "split_strategy": SPLIT_STRATEGY,
        "metrics": {
            "classes": classes,
            "test_count": len(classes),
            "macro_f1": macro_f1,
            "per_class": {
                label: {"support": 1, "recall": failing_recall if label == classes[0] else 0.8}
                for label in classes
            },
        },
        "onnx_export": {"parity_passed": True, "max_abs_error": 0},
    }
    (run_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

    with pytest.raises(ValueError, match="quality"):
        publish_model(run_dir, tmp_path / "published")

    published = publish_model(
        run_dir,
        tmp_path / "published",
        allow_low_quality=True,
    )
    public_metadata = json.loads(published[2].read_text(encoding="utf-8"))
    assert public_metadata["quality_gate"] == {
        "passed": False,
        "overridden": True,
        "minimum_macro_f1": 0.6,
        "minimum_per_class_recall": 0.5,
    }
    assert public_metadata["deployment_status"] == "experimental_low_quality"


def test_publish_strips_external_paths_from_public_model_metadata(tmp_path: Path) -> None:
    run_dir = tmp_path / "external-run"
    run_dir.mkdir()
    classes = list(CLASS_LABELS.values())
    (run_dir / "disease_model.onnx").write_bytes(b"model")
    (run_dir / "disease_labels.json").write_text(json.dumps({"classes": classes}), encoding="utf-8")
    metadata = {
        "source_dataset": SOURCE_ID,
        "source_url": SOURCE_URL,
        "class_count": len(classes),
        "license": "CC BY 4.0",
        "dataset_citation": DATASET_CITATION,
        "dataset_archive_sha256": "00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e",
        "split_strategy": "Capture-day holdout from Dataset metadata.xlsx: 2025-04-25 validation, 2025-05-03 test, all other capture days train.",
        "metrics": {
            "classes": classes,
            "test_count": len(classes),
            "macro_f1": 0.8,
            "per_class": {label: {"support": 1, "recall": 0.8} for label in classes},
        },
        "dataset_audit": {
            "image_count": 9769,
            "usable_unique_images": 9722,
            "conflicting_duplicate_group_count": 8,
            "conflicting_duplicate_groups": [{"paths": [str(run_dir / "private-image.jpg")]}],
        },
        "onnx_export": {
            "path": str(run_dir / "disease_model.onnx"),
            "labels_path": str(run_dir / "disease_labels.json"),
            "parity_passed": True,
            "max_abs_error": 0,
        },
    }
    (run_dir / "metadata.json").write_text(json.dumps(metadata), encoding="utf-8")

    publish_model(run_dir, tmp_path / "published")

    public_metadata_path = tmp_path / "published" / "disease_metadata.json"
    public_metadata = json.loads(public_metadata_path.read_text(encoding="utf-8"))
    serialized = public_metadata_path.read_text(encoding="utf-8")
    assert public_metadata["dataset_audit"] == {
        "image_count": 9769,
        "usable_unique_images": 9722,
        "conflicting_duplicate_group_count": 8,
    }
    assert public_metadata["onnx_export"]["path"] == "disease_classifier.onnx"
    assert public_metadata["onnx_export"]["labels_path"] == "disease_labels.json"
    assert str(run_dir) not in serialized
