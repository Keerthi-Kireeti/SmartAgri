"""Train/export the Kaggle disease classifier and YOLO insect detector."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import tempfile
import time
from pathlib import Path
from typing import Any

try:
    from .train import make_model, require_runtime, train_model
except ImportError:
    from train import make_model, require_runtime, train_model

DISEASE_DATASET = "nirmalsankalana/crop-pest-and-disease-detection"
PEST_DATASET = "rupankarmajumdar/crop-pests-dataset"
DISEASE_DATASET_PATH = Path("datasets") / "nirmalsankalana" / "crop-pest-and-disease-detection" / "versions"
PEST_DATASET_PATH = Path("datasets") / "rupankarmajumdar" / "crop-pests-dataset" / "versions"
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def latest_cached_dataset(cache_dir: Path, dataset_path: Path) -> Path:
    versions = cache_dir / dataset_path
    available = [path for path in versions.iterdir() if path.is_dir() and path.name.isdigit()] if versions.is_dir() else []
    if not available:
        raise FileNotFoundError(f"No downloaded dataset versions found under {versions}. Run the Kaggle download script first.")
    return max(available, key=lambda path: int(path.name))


def discover_disease_classes(root: Path) -> list[dict[str, Any]]:
    if not root.is_dir():
        raise FileNotFoundError(f"Disease dataset directory does not exist: {root}")
    classes = []
    for directory in sorted(root.iterdir(), key=lambda item: item.name.casefold()):
        if not directory.is_dir():
            continue
        count = sum(1 for path in directory.rglob("*") if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS)
        if count:
            classes.append({"name": directory.name, "images": count})
    if len(classes) != 22:
        raise ValueError(f"Expected exactly 22 disease classes, found {len(classes)} under {root}.")
    return classes


def make_disease_config(
    root: Path,
    classes: list[dict[str, Any]],
    seed: int,
    epochs: int,
    batch_size: int,
) -> dict[str, Any]:
    names = [entry["name"] for entry in classes]
    return {
        "dataset_root": str(root.resolve()),
        "seed": seed,
        "model_version": "kaggle-crop-pest-disease-v1",
        "classes": names,
        "sources": [{
            "id": DISEASE_DATASET,
            "root": str(root.resolve()),
            "enabled": True,
            "original_only": True,
            "class_mapping": {name: name for name in names},
        }],
        "image_size": 224,
        "batch_size": batch_size,
        "epochs": epochs,
        "learning_rate": 0.0003,
        "weight_decay": 0.0001,
        "patience": 3,
        "num_workers": 0,
        "pretrained": True,
        "split": {"train": 0.7, "validation": 0.15, "test": 0.15},
        "dataset_version": root.name,
        "source_url": "https://www.kaggle.com/datasets/nirmalsankalana/crop-pest-and-disease-detection",
        "license": "CC0: Public Domain (Kaggle dataset metadata)",
    }


def make_yolo_config(root: Path, source: dict[str, Any]) -> dict[str, Any]:
    names = source.get("names")
    if isinstance(names, dict):
        names = [names[key] for key in sorted(names, key=lambda value: int(value))]
    if not isinstance(names, list) or len(names) != 12 or not all(isinstance(name, str) for name in names):
        raise ValueError(f"Expected 12 insect names in {root / 'data.yaml'}.")
    splits = {split: root / split / "images" for split in ("train", "valid", "test")}
    if not all(path.is_dir() for path in splits.values()):
        raise FileNotFoundError(f"Expected train/valid/test image folders under {root}.")
    return {
        "path": str(root.resolve()),
        "train": "train/images",
        "val": "valid/images",
        "test": "test/images",
        "nc": len(names),
        "names": names,
    }


def reuse_disease_model(source_run: Path, destination: Path, dataset_root: Path, expected_classes: list[str]) -> dict[str, Any]:
    try:
        import numpy as np
        import onnxruntime as ort
        import torch
    except ImportError as error:
        raise RuntimeError("Reusing a classifier requires torch, numpy, and onnxruntime.") from error

    source_run = source_run.expanduser().resolve()
    metadata = json.loads((source_run / "metadata.json").read_text(encoding="utf-8"))
    labels = json.loads((source_run / "labels.json").read_text(encoding="utf-8"))
    config = json.loads((source_run / "config.json").read_text(encoding="utf-8"))
    audit_path = source_run / "dataset_audit.json"
    model_path = source_run / "model.onnx"
    checkpoint_path = source_run / "best.pt"
    source = next(
        (item for item in config.get("sources", []) if item.get("id") in {DISEASE_DATASET, "kaggle-crop-pest-disease-v1"}),
        None,
    )
    if source is None or Path(source["root"]).resolve() != dataset_root.resolve():
        raise ValueError(f"The classifier run is not tied to the selected Kaggle dataset version: {source_run}.")
    if not all(path.is_file() for path in (model_path, checkpoint_path, audit_path)):
        raise FileNotFoundError(f"The classifier run is missing its ONNX model, checkpoint, or dataset audit: {source_run}.")
    classes = labels.get("classes")
    if classes != expected_classes or metadata.get("class_count") != len(expected_classes):
        raise ValueError("The classifier's label order or class count does not match the selected Kaggle dataset.")
    metrics = metadata.get("metrics", {})
    if metrics.get("classes") != expected_classes or int(metrics.get("test_count", 0)) <= 0:
        raise ValueError("The classifier run has no matching held-out test evaluation.")
    recorded_onnx = metadata.get("onnx", {})
    if not recorded_onnx.get("parity_passed"):
        raise ValueError("The classifier's stored ONNX parity check did not pass.")

    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    inputs, outputs = session.get_inputs(), session.get_outputs()
    expected_shape = [1, 3, int(config.get("image_size", 224)), int(config.get("image_size", 224))]
    if len(inputs) != 1 or len(outputs) != 1 or inputs[0].shape != expected_shape or outputs[0].shape != [1, len(expected_classes)]:
        raise ValueError(f"Unexpected classifier ONNX shape: inputs={[(item.name, item.shape) for item in inputs]}, outputs={[(item.name, item.shape) for item in outputs]}.")

    runtime = require_runtime()
    model = make_model(runtime, len(expected_classes), pretrained=False).eval()
    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
    if checkpoint.get("classes") != expected_classes:
        raise ValueError("The classifier checkpoint labels do not match its exported label file.")
    model.load_state_dict(checkpoint["state_dict"])
    tensor = torch.zeros(1, 3, expected_shape[2], expected_shape[3], dtype=torch.float32)
    with torch.no_grad():
        expected = model(tensor).numpy()
    actual = session.run([outputs[0].name], {inputs[0].name: tensor.numpy()})[0]
    if expected.shape != actual.shape:
        raise ValueError(f"Classifier ONNX output does not match its checkpoint: {expected.shape} != {actual.shape}.")
    max_error = float(np.abs(expected - actual).max())
    if max_error >= 1e-4:
        raise ValueError(f"Classifier ONNX parity check failed with max absolute error {max_error}.")

    destination.mkdir(parents=True, exist_ok=True)
    disease_model = destination / "disease_model.onnx"
    disease_labels = destination / "disease_labels.json"
    shutil.copy2(model_path, disease_model)
    shutil.copy2(source_run / "labels.json", disease_labels)
    shutil.copy2(audit_path, destination / "dataset_audit.json")
    metadata.update({
        "model_version": "kaggle-crop-pest-disease-v1",
        "source_dataset": DISEASE_DATASET,
        "source_url": "https://www.kaggle.com/datasets/nirmalsankalana/crop-pest-and-disease-detection",
        "dataset_version": dataset_root.name,
        "license": "CC0: Public Domain (Kaggle dataset metadata)",
        "crop_coverage": ["Cashew", "Cassava", "Maize", "Tomato"],
        "limitations": [
            "The dataset has no rice/paddy disease classes.",
            "Class scores are uncalibrated and field accuracy is not established by this training run alone.",
        ],
        "onnx_export": {
            "path": str(disease_model),
            "labels_path": str(disease_labels),
            "input_name": inputs[0].name,
            "output_name": outputs[0].name,
            "input_size": expected_shape[2],
            "max_abs_error": max_error,
            "parity_passed": True,
        },
        "training_checkpoint": str(checkpoint_path),
        "training_run_reused": str(source_run),
    })
    (destination / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


def train_pest_detector(
    dataset_root: Path,
    run_dir: Path,
    epochs: int,
    batch_size: int,
    image_size: int,
    seed: int,
    checkpoint: Path | None = None,
) -> dict[str, Any]:
    try:
        import onnxruntime as ort
        import torch
        import yaml
        from ultralytics import YOLO
    except ImportError as error:
        raise RuntimeError("Pest training requires ultralytics, PyYAML, torch, and onnxruntime.") from error

    source = yaml.safe_load((dataset_root / "data.yaml").read_text(encoding="utf-8"))
    config = make_yolo_config(dataset_root, source)
    run_dir.mkdir(parents=True, exist_ok=True)
    data_yaml = run_dir / "dataset.yaml"
    data_yaml.write_text(yaml.safe_dump(config, sort_keys=False), encoding="utf-8")
    device = 0 if torch.cuda.is_available() else "cpu"
    if checkpoint is None:
        YOLO("yolov8n.pt").train(
            data=str(data_yaml),
            project=str(run_dir / "yolo"),
            name="agropest12",
            exist_ok=True,
            epochs=epochs,
            imgsz=image_size,
            batch=batch_size,
            workers=4,
            device=device,
            seed=seed,
            patience=max(5, epochs // 4),
            cache=False,
            plots=False,
            verbose=True,
        )
        best_path = run_dir / "yolo" / "agropest12" / "weights" / "best.pt"
        if not best_path.is_file():
            raise FileNotFoundError(f"YOLO training did not produce its best checkpoint: {best_path}")
    else:
        best_path = checkpoint.expanduser().resolve()
        if not best_path.is_file():
            raise FileNotFoundError(f"YOLO checkpoint does not exist: {best_path}")

    model = YOLO(str(best_path))
    model_names = model.names
    if isinstance(model_names, dict):
        model_names = [model_names[key] for key in sorted(model_names)]
    if model_names != config["names"]:
        raise ValueError(f"Checkpoint classes do not match the dataset class order: {model_names} != {config['names']}.")
    test_metrics = model.val(data=str(data_yaml), split="test", imgsz=image_size, device=device, plots=False, verbose=True)
    exported_path = Path(model.export(format="onnx", imgsz=image_size, opset=17, nms=True, simplify=False, dynamic=False, device="cpu"))
    if not exported_path.is_file():
        raise FileNotFoundError(f"YOLO ONNX export was not created: {exported_path}")
    detector_path = run_dir / "pest_detector.onnx"
    if exported_path.resolve() != detector_path.resolve():
        shutil.copy2(exported_path, detector_path)
    session = ort.InferenceSession(str(exported_path), providers=["CPUExecutionProvider"])
    inputs = session.get_inputs()
    outputs = session.get_outputs()
    if len(inputs) != 1 or len(outputs) != 1:
        raise ValueError(f"Expected one YOLO input/output for browser inference, got {len(inputs)} inputs and {len(outputs)} outputs.")
    output_shape = outputs[0].shape
    if len(output_shape) != 3 or output_shape[-1] != 6:
        raise ValueError(f"Expected NMS output shaped [batch, detections, 6], got {output_shape}.")

    metrics = {
        key: float(value)
        for key, value in test_metrics.results_dict.items()
        if isinstance(value, (int, float))
    }
    metadata = {
        "model_version": "kaggle-agropest12-yolov8n-v1",
        "source_dataset": PEST_DATASET,
        "source_url": "https://www.kaggle.com/datasets/rupankarmajumdar/crop-pests-dataset",
        "dataset_version": dataset_root.name,
        "license": "MIT (Kaggle dataset metadata)",
        "training_framework": "Ultralytics YOLOv8",
        "training_framework_license": "AGPL-3.0; review deployment obligations or obtain a commercial license",
        "class_names": config["names"],
        "input_size": image_size,
        "input_name": inputs[0].name,
        "output_name": outputs[0].name,
        "output_layout": "xyxy_score_class",
        "output_shape": output_shape,
        "metrics": metrics,
        "weights": str(detector_path),
        "training_checkpoint": str(best_path),
        "checkpoint_reused": checkpoint is not None,
        "device": str(device),
        "note": "The dataset does not identify crop species or diagnose plant diseases; source-image rights should be reviewed before commercial deployment.",
    }
    (run_dir / "pest_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return {**metadata, "metadata_path": str(run_dir / "pest_metadata.json")}


def publish_models(
    publish_dir: Path,
    disease_run: Path | None,
    pest_run: Path | None,
    overwrite: bool = False,
) -> list[Path]:
    files: list[tuple[Path, str]] = []
    if disease_run:
        files.extend([
            (disease_run / "disease_model.onnx", "disease_classifier.onnx"),
            (disease_run / "disease_labels.json", "disease_labels.json"),
            (disease_run / "metadata.json", "disease_metadata.json"),
        ])
    if pest_run:
        files.extend([
            (pest_run / "pest_detector.onnx", "pest_detector.onnx"),
            (pest_run / "pest_metadata.json", "pest_metadata.json"),
        ])
    missing = [str(source) for source, _ in files if not source.is_file()]
    if missing:
        raise FileNotFoundError(f"Cannot publish incomplete model output; missing files: {missing}")
    existing = [publish_dir / name for _, name in files if (publish_dir / name).exists()]
    if existing and not overwrite:
        raise FileExistsError(f"Model files already exist; pass --overwrite to replace them: {existing}")

    publish_dir.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="farmwise-models-", dir=publish_dir.parent) as temp_dir:
        staging = Path(temp_dir)
        for source, name in files:
            shutil.copy2(source, staging / name)
        publish_dir.mkdir(parents=True, exist_ok=True)
        for _, name in files:
            os.replace(staging / name, publish_dir / name)
    return [publish_dir / name for _, name in files]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default=os.environ.get("FARMWISE_DATA_DIR"))
    parser.add_argument("--model", choices=("all", "disease", "pests"), default="all")
    parser.add_argument("--epochs", type=int, default=12)
    parser.add_argument("--pest-epochs", type=int, default=20)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--pest-batch-size", type=int, default=8)
    parser.add_argument("--disease-run", type=Path, help="Reuse a disease-classifier run with held-out metrics and a matching ONNX parity check.")
    parser.add_argument("--pest-checkpoint", type=Path, help="Reuse a previously trained YOLO checkpoint; it will still be tested and exported.")
    parser.add_argument("--image-size", type=int, default=640)
    parser.add_argument("--seed", type=int, default=20261117)
    parser.add_argument("--publish-dir", type=Path, default=Path("apps/web/public/models/kaggle"))
    parser.add_argument("--publish-web", action="store_true", help="Copy verified ONNX files into the web app's public model directory.")
    parser.add_argument("--overwrite", action="store_true", help="Allow replacing existing files in --publish-dir.")
    args = parser.parse_args()
    if not args.data_dir:
        parser.error("Provide --data-dir or set FARMWISE_DATA_DIR to an external directory.")
    if args.epochs < 1 or args.pest_epochs < 1:
        parser.error("Epoch counts must be at least one.")
    if args.disease_run and args.model not in ("all", "disease"):
        parser.error("--disease-run requires --model all or --model disease.")
    if args.publish_web and args.model != "all":
        parser.error("--publish-web requires --model all so both browser models are available together.")

    data_dir = Path(args.data_dir).expanduser().resolve()
    cache = data_dir / "kagglehub-cache"
    disease_root = latest_cached_dataset(cache, DISEASE_DATASET_PATH) if args.model in ("all", "disease") else None
    pest_root = latest_cached_dataset(cache, PEST_DATASET_PATH) if args.model in ("all", "pests") else None

    run_root = data_dir / "runs" / f"kaggle-{args.model}-{time.strftime('%Y%m%d-%H%M%S')}"
    disease_run: Path | None = None
    pest_run: Path | None = None
    result: dict[str, Any] = {"run_dir": str(run_root)}
    if disease_root is not None:
        disease_classes = discover_disease_classes(disease_root)
        disease_run = run_root / "disease"
        if args.disease_run:
            result["disease"] = reuse_disease_model(
                args.disease_run,
                disease_run,
                disease_root,
                [entry["name"] for entry in disease_classes],
            )
        else:
            config = make_disease_config(disease_root, disease_classes, args.seed, args.epochs, args.batch_size)
            config_path = run_root / "disease_config.json"
            config_path.parent.mkdir(parents=True, exist_ok=True)
            config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")
            result["disease"] = train_model(config, disease_run)
    if pest_root is not None:
        pest_run = run_root / "pests"
        result["pests"] = train_pest_detector(
            pest_root,
            pest_run,
            args.pest_epochs,
            args.pest_batch_size,
            args.image_size,
            args.seed,
            args.pest_checkpoint,
        )

    if args.publish_web:
        result["published"] = [str(path) for path in publish_models(args.publish_dir.resolve(), disease_run, pest_run, args.overwrite)]
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()