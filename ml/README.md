# FarmWiseAI image-model training

This directory contains training/evaluation pipelines for the Kaggle disease-classification dataset and the AgroPest-12 insect-detection dataset. Dataset downloads and training checkpoints stay under `FARMWISE_DATA_DIR`; only verified ONNX models and their label metadata are copied into the web app.

## Requirements

Python 3.11–3.13 is recommended. Install PyTorch/Torchvision using the official instructions for the selected CPU/CUDA runtime, then install the remaining training dependencies:

```powershell
python -m pip install -r ml/requirements-gpu.txt
```

The Kaggle models are trained with CUDA when available and otherwise fall back to CPU. GPU training is recommended for the object detector. YOLOv8 is AGPL-3.0; review its deployment obligations or obtain a commercial license before distributing a commercial service.

## Kaggle datasets

Set an external data directory and download the latest public Kaggle dataset versions with KaggleHub:

```powershell
$env:FARMWISE_DATA_DIR = 'S:\FarmWiseAI-vision-data'
python ml/data/download_kaggle_datasets.py
```

The script validates the 22 class folders and the 12-class YOLO dataset layout, then records exact version paths and dataset metadata in `kaggle_acquisition.json`. It never places images in Git.

The disease dataset covers cashew, cassava, maize, and tomato. The insect dataset detects visible ants, bees, beetles, caterpillars, earthworms, earwigs, grasshoppers, moths, slugs, snails, wasps, and weevils. Neither dataset contains paddy disease classes. Kaggle's reported licenses are recorded in the registry; the underlying provenance of images aggregated into the insect dataset still needs review before commercial deployment.

## Rice/Paddy screening

RiceLeafDiseaseBD v3 is a separate field-image dataset under CC BY 4.0. Download and verify the official archive outside the repository, then train and evaluate the six-class rice model:

```powershell
$env:FARMWISE_DATA_DIR = 'S:\FarmWiseAI-vision-data'
python ml/data/download_rice_dataset.py --data-dir $env:FARMWISE_DATA_DIR
python ml/train_rice.py --data-dir $env:FARMWISE_DATA_DIR --epochs 12
```

Inspect the run's `dataset_audit.json`, per-class test metrics, and `metadata.json` before publishing. Rice capture days are kept intact across partitions: April 25, 2025 is held out for validation, May 3, 2025 for test, and other days for training. Publishing is blocked unless held-out macro-F1 is at least 0.60 and recall is at least 0.50 for every class; these are minimum screening gates, not evidence of field accuracy. The current candidate scored 50% accuracy and 0.36 macro-F1, but was published as experimental at the user's request. To explicitly publish a below-gate candidate, add `--allow-low-quality`; this marks the metadata and the app warns users. Do not treat this override as validation:

```powershell
python ml/train_rice.py --data-dir $env:FARMWISE_DATA_DIR --publish-run 'S:\FarmWiseAI-vision-data\runs\rice-<timestamp>' --allow-low-quality
```

Replacing existing rice artifacts requires `--overwrite`. The browser routes Paddy and Rice to this dedicated classifier and still runs the optional insect detector.

The six source labels are healthy, blast, brown spot, leaf smut, rice tungro, and sheath blight. Bacterial leaf blight and other diseases are not represented. The source images are from Gazipur, Bangladesh, and a passing classifier would still need field validation outside the dataset's collection conditions. The app includes dataset attribution; include the CC BY 4.0 link and identify any derived model in other distributions.

## Train, test, export, and publish

```powershell
python ml/train_kaggle.py --model all --data-dir $env:FARMWISE_DATA_DIR --publish-web
```

The image classifier validates image files, excludes corrupt images and exact duplicates with conflicting labels, then uses a deterministic train/validation/test split, class-weighted MobileNetV3-Small training, held-out per-class metrics, and an ONNX Runtime parity check. The YOLO detector uses the dataset's provided train/validation/test splits, evaluates on the held-out test split, and exports an NMS-enabled ONNX model. Use `--pest-checkpoint` to re-evaluate and export an existing trained checkpoint without retraining it. Training runs, checkpoints, metrics, and dataset YAML are kept outside the repository. `--publish-web` writes the verified ONNX files and metadata into `apps/web/public/models/kaggle`; it refuses to replace existing artifacts unless `--overwrite` is supplied.

Use `--disease-run <external-run-folder>` to reuse a classifier only when its class order matches the downloaded Kaggle version, it contains held-out test metrics, and its checkpoint passes a fresh ONNX parity check.

Adjust training duration with `--epochs` and `--pest-epochs`; the defaults are starting points, not proof of production accuracy. Inspect held-out metrics and representative field images before relying on results. Classifier scores are uncalibrated. The object detector can only identify its 12 listed insect classes when visible in the photo.

The app routes cashew, cassava, maize, and tomato through the Kaggle classifier, keeps the existing PlantVillage model for potato and bell pepper, and runs visible-insect detection for all selected crops. Paddy is routed to the experimental RiceLeafDiseaseBD v3 model; the app discloses its measured low scores. Its labels are healthy, blast, brown spot, leaf smut, rice tungro, and sheath blight; bacterial leaf blight and other diseases are not supported.

## Recorded model metrics

These are dataset test scores, not field-accuracy guarantees; the datasets, splits, and tasks differ, so scores are not directly comparable.

- Kaggle MobileNetV3-Small crop-condition classifier: **89.35% accuracy** (derived from class recalls and supports) and **88.48% macro-F1** across 22 classes on 3,625 test images. Per-class F1 ranges from 0.68 to 1.00; the weakest classes include tomato leaf curl (0.68), tomato verticillium wilt (0.68), tomato leaf blight (0.70), and maize healthy (0.76).
- RiceLeafDiseaseBD v3 experimental classifier: **50.00% accuracy** and **35.96% macro-F1** on the fixed, date-held-out test set of 1,964 images. Per-class F1: healthy 0.29, blast 0.30, brown spot 0.17, leaf smut 0.18, tungro 0.54, sheath blight 0.69.
- YOLOv8n visible-insect detector: test precision 76.51%, recall 66.38%, mAP@0.50 71.81%, and mAP@0.50:0.95 41.43%. The saved evaluation does not include accuracy or an F1 score; for object detection, mAP and precision/recall are the recorded metrics.
- PlantVillage MobileNetV3 model used for potato and bell pepper: its publisher reports **99.77% test accuracy** across 15 PlantVillage classes. The public model metadata does not provide F1, and this result has not been independently reproduced on this project. The dataset uses curated/lab-style imagery; field accuracy and source-data commercial rights are not established.

## Classifier smoke test

The smoke test uses random tensors and `weights=None`. It validates model construction, preprocessing shape, PyTorch forward output, ONNX export, ONNX Runtime execution, and numerical parity. It is not a training result.

```powershell
python ml/train.py --config ml/config.example.json --smoke --run-dir ml/runs/smoke
```

## Generic classifier training

For other explicitly reviewed folder-classification datasets, configure `config.example.json` with an eligible source:

```powershell
python ml/train.py --config path\to\farmwise-training.json --train --run-dir ml/runs/baseline-v1
```

The command writes a checkpoint, metadata, per-class metrics, confusion-matrix CSV, split counts, and an ONNX artifact only when export and parity verification pass. Validation is used for checkpoint selection. The held-out test split is evaluated once after selection.

[inference.py](./inference.py) provides the same 224 × 224 normalization for ONNX inference and a conservative confidence/margin rejection wrapper. Its thresholds are raw-score heuristics until calibration and unknown-input evaluation are completed; it must not be treated as a validated unknown-disease detector.

Training is intentionally modest and configurable: fixed seed, AdamW, early stopping, no hyperparameter search. The output softmax values are not calibrated probabilities, and no unknown-disease rejection claim is made by this baseline.

## Data and legal gate

Use [../docs/pest-model-readiness.md](../docs/pest-model-readiness.md), [data/dataset_registry.md](./data/dataset_registry.md), [data/coverage_matrix.md](./data/coverage_matrix.md), and [data/split_strategy.md](./data/split_strategy.md) before enabling a class. Training on application demo images or synthetic images is not permitted. Synthetic tensors are used only by the smoke test.
