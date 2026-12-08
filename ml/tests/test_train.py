from pathlib import Path

import pytest
from PIL import Image

from ml.train import (
    ImageDataset,
    Sample,
    build_transforms,
    collect_samples,
    inferred_group,
    require_runtime,
    split_samples,
)


def test_collection_excludes_corrupt_files_and_conflicting_exact_duplicates(tmp_path: Path) -> None:
    root = tmp_path / "dataset"
    first_class = root / "Class A"
    second_class = root / "Class B"
    first_class.mkdir(parents=True)
    second_class.mkdir(parents=True)
    Image.new("RGB", (4, 4), "red").save(first_class / "valid.jpg", format="JPEG")
    (first_class / "corrupt.jpg").write_text("not an image", encoding="utf-8")
    duplicate = root / "duplicate.jpg"
    Image.new("RGB", (4, 4), "blue").save(duplicate, format="JPEG")
    (first_class / "conflict.jpg").write_bytes(duplicate.read_bytes())
    (second_class / "conflict.jpg").write_bytes(duplicate.read_bytes())

    samples, audit = collect_samples({
        "sources": [{
            "id": "test",
            "root": str(root),
            "class_mapping": {"Class A": "class-a", "Class B": "class-b"},
        }],
    })

    assert [sample.label for sample in samples] == ["class-a"]
    assert audit["corrupt_image_count"] == 1
    assert audit["conflicting_duplicate_group_count"] == 1
    assert audit["conflicting_duplicate_image_count"] == 2


def test_collection_fully_decodes_images_before_training(tmp_path: Path) -> None:
    root = tmp_path / "dataset"
    class_dir = root / "Class A"
    class_dir.mkdir(parents=True)
    Image.new("RGB", (4, 4), "blue").save(class_dir / "valid.jpg", format="JPEG")
    image_path = class_dir / "broken.jpg"
    Image.new("RGB", (4, 4), "red").save(image_path, format="JPEG")
    image_path.write_bytes(image_path.read_bytes()[:-2])

    samples, audit = collect_samples({
        "sources": [{
            "id": "test",
            "root": str(root),
            "class_mapping": {"Class A": "class-a"},
        }],
    })

    assert len(samples) == 1
    assert audit["corrupt_image_count"] == 1


def test_collection_finds_nested_class_images_and_excludes_augmented_folders(tmp_path: Path) -> None:
    root = tmp_path / "dataset"
    original = root / "Class A" / "images"
    augmented = root / "Class A" / "augmented"
    original.mkdir(parents=True)
    augmented.mkdir(parents=True)
    Image.new("RGB", (4, 4), "blue").save(original / "valid.jpg", format="JPEG")
    Image.new("RGB", (4, 4), "red").save(augmented / "copy.jpg", format="JPEG")

    samples, audit = collect_samples({
        "sources": [{
            "id": "test",
            "root": str(root),
            "class_mapping": {"Class A": "class-a"},
        }],
    })

    assert len(samples) == 1
    assert audit["excluded_augmented_count"] == 1


def test_collection_keeps_sequential_original_filenames_as_independent_groups(tmp_path: Path) -> None:
    class_dir = tmp_path / "Blast"
    class_dir.mkdir(parents=True)
    for index in range(60):
        image = Image.new("RGB", (8, 8))
        image.putpixel((0, 0), (index, 0, 0))
        image.save(class_dir / f"blast_{index + 1}.png")

    samples, _ = collect_samples({
        "sources": [{
            "id": "rice",
            "root": str(tmp_path),
            "class_mapping": {"Blast": "rice-blast"},
            "infer_filename_groups": False,
        }],
    })

    assert len({sample.group for sample in samples}) == 60
    splits = split_samples(samples, {}, seed=42)
    assert all(splits.values())


def test_related_filename_variants_share_a_group() -> None:
    assert inferred_group(Path("healthy/leaf_1.jpg")) == inferred_group(Path("healthy/leaf_2.jpg"))


def test_exact_duplicate_images_never_cross_dataset_splits() -> None:
    samples = [
        Sample(
            path=f"crop-{index % 2}/image-{index}-leaf.jpg",
            label=f"class-{index % 2}",
            group=inferred_group(Path(f"crop-{index % 2}/image-{index}-leaf.jpg")),
            source="test",
            sha256=f"digest-{index}",
            likely_augmented=False,
        )
        for index in range(100)
    ]
    samples.append(Sample(
        path="another-class/duplicate.jpg",
        label="class-duplicate",
        group=inferred_group(Path("another-class/duplicate.jpg")),
        source="test",
        sha256=samples[0].sha256,
        likely_augmented=False,
    ))

    splits = split_samples(samples, {}, seed=42)
    duplicate_splits = {
        split_name
        for split_name, items in splits.items()
        if any(sample.path in {samples[0].path, "another-class/duplicate.jpg"} for sample in items)
    }

    assert len(duplicate_splits) == 1


def test_image_dataset_loads_with_spawned_dataloader_workers(tmp_path: Path) -> None:
    import torch

    runtime = require_runtime()
    samples = []
    for index in range(4):
        image_path = tmp_path / f"image-{index}.png"
        Image.new("RGB", (16, 16), (index * 40, 0, 0)).save(image_path)
        samples.append(
            Sample(
                path=str(image_path),
                label="rice",
                group=f"image-{index}",
                source="rice",
                sha256=f"digest-{index}",
                likely_augmented=False,
            )
        )
    dataset = ImageDataset(samples, build_transforms(runtime, 16, training=False), {"rice": 0})
    loader = torch.utils.data.DataLoader(dataset, batch_size=2, num_workers=2)

    batches = list(loader)

    assert sum(len(labels) for _, labels in batches) == 4
    assert all(images.shape == (2, 3, 16, 16) for images, _ in batches)


def test_explicit_capture_group_assignments_select_the_requested_partitions() -> None:
    assignments = {
        "capture-day:train": "train",
        "capture-day:validation": "validation",
        "capture-day:test": "test",
    }
    samples = [
        Sample(
            path=f"{day}/image.jpg",
            label="rice",
            group=f"capture-day:{day}",
            source="rice",
            sha256=f"digest-{day}",
            likely_augmented=False,
        )
        for day in ("train", "validation", "test")
    ]

    splits = split_samples(samples, {"group_assignments": assignments}, seed=42)

    assert {name: [sample.group for sample in items] for name, items in splits.items()} == {
        "train": ["capture-day:train"],
        "validation": ["capture-day:validation"],
        "test": ["capture-day:test"],
    }


def test_exact_duplicate_groups_cannot_have_conflicting_explicit_partitions() -> None:
    samples = [
        Sample("day-a/image.jpg", "rice", "capture-day:a", "rice", "same-digest", False),
        Sample("day-b/image.jpg", "rice", "capture-day:b", "rice", "same-digest", False),
    ]

    with pytest.raises(ValueError, match="conflicting explicit splits"):
        split_samples(
            samples,
            {"group_assignments": {"capture-day:a": "train", "capture-day:b": "test"}},
            seed=42,
        )