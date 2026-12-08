from pathlib import Path

from ml.train_kaggle import (
    latest_cached_dataset,
    make_disease_config,
    make_yolo_config,
)


def test_latest_cached_dataset_uses_highest_numeric_version(tmp_path: Path) -> None:
    versions = tmp_path / "datasets" / "owner" / "dataset" / "versions"
    (versions / "2").mkdir(parents=True)
    (versions / "10").mkdir()
    (versions / "notes").mkdir()

    assert latest_cached_dataset(tmp_path, Path("datasets") / "owner" / "dataset" / "versions") == versions / "10"


def test_disease_config_maps_all_source_class_names(tmp_path: Path) -> None:
    classes = [{"name": f"Crop condition {index}", "images": 20} for index in range(22)]

    config = make_disease_config(tmp_path, classes, seed=7, epochs=3, batch_size=8)

    assert config["classes"] == [entry["name"] for entry in classes]
    assert config["sources"][0]["class_mapping"] == {entry["name"]: entry["name"] for entry in classes}
    assert config["sources"][0]["root"] == str(tmp_path.resolve())


def test_yolo_config_uses_external_dataset_splits(tmp_path: Path) -> None:
    for split in ("train", "valid", "test"):
        (tmp_path / split / "images").mkdir(parents=True)
    names = [f"Pest {index}" for index in range(12)]

    config = make_yolo_config(tmp_path, {"names": names})

    assert config["path"] == str(tmp_path.resolve())
    assert config["train"] == "train/images"
    assert config["val"] == "valid/images"
    assert config["test"] == "test/images"
    assert config["names"] == names