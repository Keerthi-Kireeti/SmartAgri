"""Reproducible MobileNetV3-Small training, evaluation, export and smoke tests."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import random
import re
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
AUGMENTED_TOKEN = re.compile(r"(?:^|[_-])(aug|augment|augmented|flip|flipped|rotate|rotated|zoom|contrast|brightness|shear|crop)(?:[_-]|$)", re.I)


@dataclass(frozen=True)
class Sample:
    path: str
    label: str
    group: str
    source: str
    sha256: str
    likely_augmented: bool


class ImageDataset:
    def __init__(self, items: list[Sample], transform: Any, class_index: dict[str, int]) -> None:
        self.items = items
        self.transform = transform
        self.class_index = class_index

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, index: int) -> tuple[Any, int]:
        from PIL import Image

        item = self.items[index]
        with Image.open(item.path) as source:
            image = source.convert("RGB")
        return self.transform(image), self.class_index[item.label]


def require_runtime() -> dict[str, Any]:
    try:
        import torch
        import torchvision
        from PIL import Image
        from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
    except ImportError as error:
        raise RuntimeError("Training requires torch, torchvision, Pillow and scikit-learn. Install ml/README.md dependencies.") from error
    return {"torch": torch, "torchvision": torchvision, "Image": Image, "confusion_matrix": confusion_matrix, "metrics": precision_recall_fscore_support}


def set_seed(seed: int, torch: Any) -> None:
    random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def inferred_group(relative: Path) -> str:
    stem = AUGMENTED_TOKEN.sub("_", relative.stem.lower())
    stem = re.sub(r"(?:[_-](?:copy|v\d+|\d+))+$", "", stem)
    return f"{relative.parent.as_posix()}::{stem}"


def collect_samples(config: dict[str, Any]) -> tuple[list[Sample], dict[str, Any]]:
    try:
        from PIL import Image
    except ImportError as error:
        raise RuntimeError("Dataset validation requires Pillow.") from error

    digest_groups: dict[str, list[Sample]] = {}
    corrupt_images: list[str] = []
    excluded_augmented: list[str] = []
    image_count = 0
    for source in config.get("sources", []):
        if not source.get("enabled", True):
            continue
        root = Path(os.path.expandvars(source["root"])).expanduser().resolve()
        if not root.is_dir():
            raise FileNotFoundError(f"enabled dataset source does not exist: {root}")
        mapping = source.get("class_mapping", {})
        for path in sorted(root.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            relative = path.relative_to(root)
            original_label = next((part for part in reversed(relative.parts[:-1]) if part in mapping), None)
            if original_label is None:
                continue
            label = mapping[original_label]
            likely_augmented = any(AUGMENTED_TOKEN.search(part) for part in relative.parts)
            if source.get("original_only", True) and likely_augmented:
                excluded_augmented.append(str(path))
                continue
            image_count += 1
            try:
                with Image.open(path) as image:
                    image.convert("RGB").load()
            except Exception:
                corrupt_images.append(str(path))
                continue
            digest = sha256_file(path)
            relative_key = relative.as_posix().casefold()
            image_groups = source.get("image_groups")
            if image_groups is not None:
                group = image_groups.get(relative_key)
                if not group:
                    raise ValueError(f"Image is missing from the configured group map: {path}")
            else:
                group = (
                    inferred_group(relative)
                    if source.get("infer_filename_groups", True)
                    else f"{source['id']}::{relative_key}"
                )
            digest_groups.setdefault(digest, []).append(
                Sample(str(path), label, group, source["id"], digest, likely_augmented)
            )

    samples: list[Sample] = []
    conflicting_duplicate_groups: list[dict[str, Any]] = []
    duplicate_image_count = 0
    for digest, group in digest_groups.items():
        labels = {sample.label for sample in group}
        if len(labels) > 1:
            conflicting_duplicate_groups.append({
                "sha256": digest,
                "labels": sorted(labels),
                "paths": [sample.path for sample in group],
            })
            continue
        samples.append(group[0])
        duplicate_image_count += len(group) - 1

    audit = {
        "image_count": image_count,
        "usable_unique_images": len(samples),
        "corrupt_image_count": len(corrupt_images),
        "corrupt_images": corrupt_images,
        "same_label_duplicate_image_count": duplicate_image_count,
        "conflicting_duplicate_group_count": len(conflicting_duplicate_groups),
        "conflicting_duplicate_image_count": sum(len(group["paths"]) for group in conflicting_duplicate_groups),
        "conflicting_duplicate_groups": conflicting_duplicate_groups,
        "excluded_augmented_count": len(excluded_augmented),
        "excluded_augmented_images": excluded_augmented,
    }
    if not samples:
        raise ValueError("No mapped original images were found in enabled dataset sources.")
    return samples, audit


def split_samples(samples: list[Sample], config: dict[str, Any], seed: int) -> dict[str, list[Sample]]:
    proportions = config.get("split", {"train": 0.7, "validation": 0.15, "test": 0.15})
    parents: dict[str, str] = {}

    def find(group: str) -> str:
        parents.setdefault(group, group)
        if parents[group] != group:
            parents[group] = find(parents[group])
        return parents[group]

    def union(left: str, right: str) -> None:
        left_root, right_root = find(left), find(right)
        if left_root != right_root:
            first, second = sorted((left_root, right_root))
            parents[second] = first

    for sample in samples:
        union(sample.group, f"sha256:{sample.sha256}")

    groups: dict[str, list[Sample]] = {}
    source_groups: dict[str, set[str]] = {}
    for sample in samples:
        root = find(sample.group)
        groups.setdefault(root, []).append(sample)
        source_groups.setdefault(root, set()).add(sample.group)
    assignments: dict[str, str] = {}
    explicit_assignments = config.get("group_assignments")
    for group in sorted(groups, key=lambda value: hashlib.sha256(f"{seed}:{value}".encode()).hexdigest()):
        if explicit_assignments is not None:
            group_splits = {explicit_assignments.get(source_group) for source_group in source_groups[group]}
            if None in group_splits:
                raise ValueError(f"Explicit split assignments are missing a group in {sorted(source_groups[group])}.")
            if len(group_splits) != 1:
                raise ValueError(f"Related samples map to conflicting explicit splits: {sorted(source_groups[group])}.")
            split_name = next(iter(group_splits))
            if split_name not in {"train", "validation", "test"}:
                raise ValueError(f"Invalid explicit split assignment {split_name!r} for {sorted(source_groups[group])}.")
            assignments[group] = split_name
        else:
            fraction = int(hashlib.sha256(f"{seed}:{group}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
            if fraction < proportions["train"]:
                assignments[group] = "train"
            elif fraction < proportions["train"] + proportions["validation"]:
                assignments[group] = "validation"
            else:
                assignments[group] = "test"
    result = {"train": [], "validation": [], "test": []}
    for group, members in groups.items():
        result[assignments[group]].extend(members)
    if not all(result.values()):
        raise ValueError("Group split produced an empty partition; add independent source groups or adjust the split.")
    return result


def build_transforms(
    runtime: dict[str, Any],
    image_size: int,
    training: bool,
    field_color_augmentation: bool = False,
) -> Any:
    transforms = runtime["torchvision"].transforms
    operations = [transforms.Resize((image_size, image_size))]
    if training:
        operations.extend([transforms.RandomHorizontalFlip(), transforms.RandomRotation(10)])
        if field_color_augmentation:
            operations.append(transforms.ColorJitter(brightness=0.2, contrast=0.2, saturation=0.15, hue=0.03))
    operations.extend([transforms.ToTensor(), transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
    return transforms.Compose(operations)


def make_model(runtime: dict[str, Any], class_count: int, pretrained: bool) -> Any:
    models = runtime["torchvision"].models
    weights = models.MobileNet_V3_Small_Weights.DEFAULT if pretrained else None
    model = models.mobilenet_v3_small(weights=weights)
    model.classifier[-1] = runtime["torch"].nn.Linear(model.classifier[-1].in_features, class_count)
    return model


def smoke_test(config: dict[str, Any], run_dir: Path) -> dict[str, Any]:
    runtime = require_runtime()
    torch = runtime["torch"]
    model = make_model(runtime, len(config["classes"]), pretrained=False).eval()
    image_size = int(config.get("image_size", 224))
    tensor = torch.randn(1, 3, image_size, image_size)
    with torch.no_grad():
        output = model(tensor)
    run_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = run_dir / "mobilenetv3_small_smoke.onnx"
    torch.onnx.export(model, tensor, onnx_path, input_names=["image"], output_names=["logits"], opset_version=17, dynamo=False)
    try:
        import onnxruntime as ort
        session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
        onnx_output = session.run(["logits"], {"image": tensor.numpy()})[0]
        max_error = float(abs(output.numpy() - onnx_output).max())
        parity = max_error < 1e-4
    except ImportError as error:
        raise RuntimeError("ONNX smoke test requires onnxruntime.") from error
    result = {"mode": "smoke", "model_version": config.get("model_version", "unversioned"), "classes": config["classes"], "input_shape": list(tensor.shape), "output_shape": list(output.shape), "onnx": str(onnx_path), "max_abs_error": max_error, "parity_passed": parity}
    (run_dir / "smoke_metadata.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    if not parity:
        raise RuntimeError(f"ONNX parity failed: max absolute error {max_error}")
    return result


def export_onnx(model: Any, classes: list[str], image_size: int, run_dir: Path, torch: Any) -> dict[str, Any]:
    try:
        import onnxruntime as ort
    except ImportError as error:
        raise RuntimeError("Training export requires onnxruntime.") from error

    model = model.to("cpu").eval()
    tensor = torch.zeros(1, 3, image_size, image_size, dtype=torch.float32)
    with torch.no_grad():
        expected = model(tensor).numpy()

    onnx_path = run_dir / "disease_model.onnx"
    torch.onnx.export(
        model,
        tensor,
        onnx_path,
        input_names=["image"],
        output_names=["logits"],
        opset_version=17,
        dynamo=False,
    )
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    actual = session.run(["logits"], {"image": tensor.numpy()})[0]
    if expected.shape != actual.shape:
        raise RuntimeError(f"Trained model ONNX output shape mismatch: {expected.shape} vs {actual.shape}.")
    max_error = float(abs(expected - actual).max())
    if max_error >= 1e-4:
        raise RuntimeError(f"Trained model ONNX parity failed: output {expected.shape} vs {actual.shape}, max error {max_error}.")

    labels_path = run_dir / "disease_labels.json"
    labels_path.write_text(json.dumps({"classes": classes}, indent=2), encoding="utf-8")
    return {
        "path": str(onnx_path),
        "labels_path": str(labels_path),
        "input_name": session.get_inputs()[0].name,
        "output_name": session.get_outputs()[0].name,
        "input_size": image_size,
        "max_abs_error": max_error,
        "parity_passed": True,
    }


def train_model(config: dict[str, Any], run_dir: Path) -> dict[str, Any]:
    runtime = require_runtime()
    torch = runtime["torch"]
    set_seed(int(config.get("seed", 0)), torch)
    classes = list(config["classes"])
    class_index = {name: index for index, name in enumerate(classes)}
    samples, dataset_audit = collect_samples(config)
    splits = split_samples(samples, config, int(config.get("seed", 0)))
    split_class_counts = {
        split_name: {label: sum(sample.label == label for sample in items) for label in classes}
        for split_name, items in splits.items()
    }
    for split_name, counts in split_class_counts.items():
        missing = [label for label, count in counts.items() if count == 0]
        if missing:
            raise ValueError(f"{split_name} split is missing classes: {missing}. Adjust the split or add independent samples.")

    image_size = int(config.get("image_size", 224))
    worker_count = int(config.get("num_workers", 0))
    loaders = {}
    for name, items in splits.items():
        dataset = ImageDataset(
            items,
            build_transforms(runtime, image_size, name == "train", bool(config.get("field_color_augmentation", False))),
            class_index,
        )
        loaders[name] = torch.utils.data.DataLoader(
            dataset,
            batch_size=int(config.get("batch_size", 16)),
            shuffle=name == "train",
            num_workers=worker_count,
            persistent_workers=worker_count > 0,
            prefetch_factor=int(config.get("prefetch_factor", 2)) if worker_count > 0 else None,
            pin_memory=torch.cuda.is_available(),
        )
    model = make_model(runtime, len(classes), bool(config.get("pretrained", True)))
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    classifier_learning_rate = float(config.get("learning_rate", 3e-4))
    backbone_learning_rate = float(config.get("backbone_learning_rate", classifier_learning_rate))
    optimizer = torch.optim.AdamW(
        [
            {"params": model.features.parameters(), "lr": backbone_learning_rate},
            {"params": model.classifier.parameters(), "lr": classifier_learning_rate},
        ],
        weight_decay=float(config.get("weight_decay", 1e-4)),
    )
    train_counts = [sum(sample.label == label for sample in splits["train"]) for label in classes]
    if any(count == 0 for count in train_counts):
        raise ValueError(f"Training split is missing one or more classes: {dict(zip(classes, train_counts))}")
    class_weights = torch.tensor(
        [len(splits["train"]) / (len(classes) * count) for count in train_counts],
        dtype=torch.float32,
        device=device,
    )
    loss_function = torch.nn.CrossEntropyLoss(weight=class_weights)
    best_loss, best_epoch, stale = float("inf"), -1, 0
    run_dir.mkdir(parents=True, exist_ok=True)
    (run_dir / "dataset_audit.json").write_text(json.dumps(dataset_audit, indent=2), encoding="utf-8")
    history: list[dict[str, Any]] = []
    for epoch in range(int(config.get("epochs", 8))):
        model.train()
        train_loss = 0.0
        for images, labels in loaders["train"]:
            optimizer.zero_grad(set_to_none=True)
            loss = loss_function(
                model(images.to(device, non_blocking=device.type == "cuda")),
                labels.to(device, non_blocking=device.type == "cuda"),
            )
            loss.backward()
            optimizer.step()
            train_loss += loss.item() * len(labels)
        model.eval()
        validation_loss = 0.0
        with torch.no_grad():
            for images, labels in loaders["validation"]:
                validation_loss += loss_function(
                    model(images.to(device, non_blocking=device.type == "cuda")),
                    labels.to(device, non_blocking=device.type == "cuda"),
                ).item() * len(labels)
        record = {"epoch": epoch + 1, "train_loss": train_loss / len(splits["train"]), "validation_loss": validation_loss / len(splits["validation"])}
        history.append(record)
        if record["validation_loss"] < best_loss:
            best_loss, best_epoch, stale = record["validation_loss"], epoch + 1, 0
            torch.save({"state_dict": model.state_dict(), "classes": classes, "config": config, "best_epoch": best_epoch}, run_dir / "best.pt")
        else:
            stale += 1
            if stale >= int(config.get("patience", 2)):
                break

    checkpoint = torch.load(run_dir / "best.pt", map_location=device, weights_only=False)
    model.load_state_dict(checkpoint["state_dict"])
    predictions, targets = [], []
    model.eval()
    with torch.no_grad():
        for images, labels in loaders["test"]:
            predictions.extend(
                model(images.to(device, non_blocking=device.type == "cuda")).argmax(dim=1).cpu().tolist()
            )
            targets.extend(labels.tolist())
    precision, recall, f1, support = runtime["metrics"](targets, predictions, labels=list(range(len(classes))), zero_division=0)
    matrix = runtime["confusion_matrix"](targets, predictions, labels=list(range(len(classes))))
    metrics = {"classes": classes, "per_class": {name: {"precision": float(precision[index]), "recall": float(recall[index]), "f1": float(f1[index]), "support": int(support[index])} for index, name in enumerate(classes)}, "macro_f1": float(f1.mean()), "test_count": len(targets), "best_epoch": best_epoch}
    with (run_dir / "confusion_matrix.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["true\\pred", *classes])
        for name, row in zip(classes, matrix.tolist()):
            writer.writerow([name, *row])
    onnx_export = export_onnx(model, classes, image_size, run_dir, torch)
    metadata = {"mode": "training", "model_version": config.get("model_version", "unversioned"), "architecture": "MobileNetV3-Small", "pretrained": bool(config.get("pretrained", True)), "device": str(device), "class_count": len(classes), "history": history, "split_strategy": config.get("split_strategy", "deterministic group-based split"), "split_counts": {name: len(items) for name, items in splits.items()}, "split_class_counts": split_class_counts, "dataset_audit": dataset_audit, "metrics": metrics, "onnx_export": onnx_export, "preprocessing": {"resize": [image_size, image_size], "normalization_mean": [0.485, 0.456, 0.406], "normalization_std": [0.229, 0.224, 0.225]}, "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    if config.get("license"):
        metadata["source_dataset"] = config.get("sources", [{}])[0].get("id")
        metadata["source_url"] = config.get("source_url")
        metadata["dataset_version"] = config.get("dataset_version")
        metadata["license"] = config["license"]
        metadata["crop_coverage"] = config.get("crop_coverage", ["Cashew", "Cassava", "Maize", "Tomato"])
        metadata["limitations"] = config.get("limitations", [
            "The dataset has no rice/paddy disease classes.",
            "Class scores are uncalibrated and field accuracy is not established by this training run alone.",
        ])
    for key in ("dataset_citation", "dataset_archive_sha256", "dataset_archive_size_bytes"):
        if config.get(key) is not None:
            metadata[key] = config[key]
    (run_dir / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--run-dir", required=True)
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--train", action="store_true")
    args = parser.parse_args()
    if args.smoke == args.train:
        parser.error("choose exactly one of --smoke or --train")
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))
    result = smoke_test(config, Path(args.run_dir)) if args.smoke else train_model(config, Path(args.run_dir))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
