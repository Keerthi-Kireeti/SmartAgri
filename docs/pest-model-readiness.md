# FarmWiseAI image-model readiness contract

This document records the current Kaggle-based image-screening implementation and the remaining gates before any diagnostic or production-accuracy claim. The browser runs exported ONNX artifacts; KaggleHub is only used to acquire training datasets.

## Current model scope

- Crop-condition classifier: pretrained MobileNetV3-Small, 224 × 224 RGB input, trained on the Kaggle 22-folder dataset.
- Visible-insect detector: YOLOv8n fine-tuned on AgroPest-12, letterboxed RGB input and ONNX NMS output with bounding boxes.
- Browser inference: ONNX Runtime Web. The training scripts evaluate held-out test data and verify the exported model contract.
- Crop-condition coverage: cashew, cassava, maize, and tomato. Some dataset folders are pest-labeled categories, not plant diseases.
- Insect coverage: ants, bees, beetles, caterpillars, earthworms, earwigs, grasshoppers, moths, slugs, snails, wasps, and weevils.
- Rice/Paddy: the RiceLeafDiseaseBD v3 candidate supplies six labels and is served as experimental only after an explicit low-quality override. Its date-held-out results were 50% accuracy and 0.36 macro-F1, with weak recall for several classes. The Kaggle classifier and insect detector do not supply rice disease labels. Bacterial leaf blight and other rice diseases remain unsupported.
- Existing PlantVillage classifier remains available for potato and bell pepper.

These are dataset-label claims, not field-accuracy claims. See [the dataset registry](../ml/data/dataset_registry.md) and [coverage matrix](../ml/data/coverage_matrix.md).

## Data and split gates

The Kaggle class folders and detector splits are kept outside Git. The classifier creates deterministic train/validation/test splits and groups related filenames and exact-content duplicates so those images cannot cross partitions. The RiceLeafDiseaseBD v3 archive is also external and SHA-256 verified; training uses its 9,769 original images, excludes annotated/visualized copies, and groups images by the capture date in `Dataset metadata.xlsx` as well as by exact content. The fixed date holdouts are April 25, 2025 for validation and May 3, 2025 for test; all other capture dates are used for training. Its 8 cross-label exact-image conflict groups are excluded. The detector uses the provided train/valid/test splits. The downloaded Kaggle disease dataset contains 25,220 image files while its Kaggle description reports 24,881; this discrepancy needs investigation.

The Kaggle dataset metadata reports CC0 for the classifier data and MIT for AgroPest-12. The detector dataset aggregates publicly available images, so underlying source-image terms must be reviewed before commercial deployment.

## Rejection and interpretation limits

The classifier's softmax scores are uncalibrated. Crop mismatch is shown as “Needs expert review,” but the model does not yet reject non-plant, low-quality, or unknown-condition images reliably. The object detector reports only its 12 known classes; no detections do not establish that an image is pest-free. Neither output is a confirmed diagnosis or pesticide recommendation.

## Deployment gate

Before making a production accuracy or diagnostic claim, record:

1. Per-class precision, recall, F1, confusion matrix, and calibration results on independently collected field images.
2. Unknown/unclear rejection rate and false-accept rate.
3. P50/P95 browser latency and memory on supported devices.
4. Maximum accepted upload size and privacy/storage behavior.
5. Model version, dataset version, preprocessing version, and prediction timestamp in the existing analysis record.
6. Source-image license/provenance review for the aggregated insect dataset.

Until these gates pass, the UI must identify the outputs as screening results, show the supported class limits, and avoid presenting them as confirmed disease or pest diagnoses.
