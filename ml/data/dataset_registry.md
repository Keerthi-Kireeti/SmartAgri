# FarmWiseAI dataset registry — Vision v1 Milestone 2

Audit date: 2026-11-29. Dataset images and training runs remain outside this repository under `FARMWISE_DATA_DIR`.

## Contract taxonomy

The readiness contract in [pest-model-readiness.md](../../docs/pest-model-readiness.md) proposes these classes:

- Rice: healthy, blast, brown spot, bacterial leaf blight
- Tomato: healthy, early blight, late blight, leaf mold
- Mango: healthy, anthracnose, powdery mildew
- Chilli: healthy, leaf curl symptoms, leaf spot
- Groundnut: healthy, tikka/late leaf spot, rust

These are candidate classes, not yet approved production labels.

## Registry

### PlantVillage original

- Source/version: [official GitHub repository](https://github.com/spMohanty/PlantVillage-Dataset), current repository; dataset introduced in 2016.
- Reported data: 54,306 images, 14 crop species, 26 diseases, 38 combinations.
- Target coverage: tomato is covered; rice, mango, chilli, and groundnut are not covered by the documented 14-species scope.
- Conditions: controlled/lab-style leaf images; unsuitable as the sole field-evaluation source.
- License: HOLD. The original GitHub repository does not provide a dataset license file. A mirror’s license must not be applied to the original images. Commercial use requires rights-holder confirmation.
- Acquisition: use the source-linked Hugging Face loader only after license review; do not use a Kaggle mirror as the legal source.
- Size: mirror-specific; record the actual downloaded archive checksum and size.

### PlantDoc original

- Source/version: [official Cropped-PlantDoc repository](https://github.com/pratikkayal/PlantDoc-Dataset), current repository; paper dataset 2020.
- Reported data: 2,598 images across 13 plant species and up to 17 disease classes.
- License: repository states CC BY 4.0. Because the images were scraped from the internet, image-level rights and commercial reuse must be reviewed separately.
- Conditions: non-laboratory images with varied backgrounds; useful for robustness testing.
- Target coverage: tomato likely overlaps, but exact class-to-crop mapping must be confirmed by running the audit script after download. No other target crop is approved from the source README alone.
- Acquisition: clone the official repository; do not use a rehosted mirror without preserving the source license and provenance.

### RiceLeafDiseaseBD v3

- Source/version: [Mendeley Data version 3](https://data.mendeley.com/datasets/86s4jzj2m4/3), DOI `10.17632/86s4jzj2m4.3`.
- Reported data: 9,769 high-resolution images and 21,460 bounding boxes.
- Classes: healthy, blast, brown spot, leaf smut, rice tungro, sheath blight.
- Conditions: smartphone field images from Gazipur, Dhaka, Bangladesh, Summer 2025; BRRI dhan28/dhan29 focus.
- License: CC BY 4.0 on the Mendeley record.
- Audit status: acquired and SHA-256 verified externally. The 9,769 originals are organized into the six listed classes; image-level classification uses original images and metadata capture dates, not the 21,460 bounding boxes. April 25, 2025 and May 3, 2025 are held out for validation and test respectively. The audit found 31 same-label exact duplicates, 8 exact-image label-conflict groups (excluded), and no corrupt images.
- Acquisition: `ml/data/download_rice_dataset.py`; archive size 5,632,829,086 bytes, SHA-256 `00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e`.

### Chili Krishna River Basin v3

- Source/version: [Mendeley Data version 3](https://data.mendeley.com/datasets/ymt8k9bjkn/3), DOI `10.17632/ymt8k9bjkn.3`.
- Reported data: 1,856 original JPG images and 12,000 augmented images.
- Classes: bacterial spot, curl virus, Cercospora leaf spot, nutrition deficiency, white spot, healthy leaves.
- Conditions: field images from Karnataka and Andhra Pradesh, India, collected October 2024–February 2025 in natural daylight.
- License: CC BY 4.0 on the Mendeley record.
- Audit status: useful chilli field source. The proposed generic `leaf spot` label cannot be silently mapped to `Cercospora Leaf Spot`; nutrition deficiency should remain a separate non-disease condition or be excluded.
- Acquisition: manual download from Mendeley; use only original images for split assignment and regenerate augmentation in our pipeline.

### MGLeaf-Disease v2

- Source/version: [Mendeley Data version 2](https://data.mendeley.com/datasets/7m8n4ym4nm/2), DOI `10.17632/7m8n4ym4nm.2`.
- Reported data: version 1 description reports 91,438 images; version 2 removes the physical train/validation/test split and provides class directories.
- Classes: Anthracnose, Dieback, EarlyLeafspot, HealthyGroundnut, LateLeafSpot, MangoHealthy, MangoHealthyLeaf, PowderyMildew, Rust.
- Conditions: real-time mango and groundnut leaf imagery; detailed collection geography is not stated on the landing page.
- License: CC BY 4.0 on the Mendeley record.
- Audit status: useful source for mango and groundnut. Mango healthy labels require reconciliation. Early/late leaf spot must not be merged into `tikka/late leaf spot` without evidence.
- Acquisition: manual download from Mendeley; verify the version 2 file count against the version 1 reported total.

### Crop Pest and Disease Detection

- Source/version: [Kaggle dataset](https://www.kaggle.com/datasets/nirmalsankalana/crop-pest-and-disease-detection), latest downloaded version 1.
- Reported data: 24,881 images across 22 classes according to the Kaggle description; the downloaded version 1 tree contains 25,220 image files, so reconcile the count discrepancy before relying on reported totals.
- Classes/crops: cashew (anthracnose, gumosis, healthy, leaf miner, red rust), cassava (bacterial blight, brown spot, green mite, healthy, mosaic), maize (fall armyworm, grasshoper, healthy, leaf beetle, leaf blight, leaf spot, streak virus), and tomato (healthy, leaf blight, leaf curl, Septoria leaf spot, verticulium wilt).
- License: CC0 / Public Domain in Kaggle dataset metadata.
- Conditions: dataset description reports images from farms in Ghana; field and regional generalization must be measured independently.
- Audit status: downloaded outside Git. Train as a 22-class screening classifier only; it has no rice/paddy classes. Preserve source spellings in labels and do not claim class scores are calibrated probabilities.
- Acquisition: `ml/data/download_kaggle_datasets.py`; the exact cache path and class counts are recorded in the external acquisition manifest.

### Crop Pests Dataset (AgroPest-12)

- Source/version: [Kaggle dataset](https://www.kaggle.com/datasets/rupankarmajumdar/crop-pests-dataset), latest downloaded version 2.
- Reported data: YOLO annotations in train/valid/test splits. The downloaded tree contains 11,502 train, 1,095 validation, and 546 test images, with 15,282/1,341/689 bounding boxes respectively.
- Classes: ants, bees, beetles, caterpillars, earthworms, earwigs, grasshoppers, moths, slugs, snails, wasps, and weevils.
- License: MIT in Kaggle dataset metadata. The dataset description aggregates publicly available image sources; source-image provenance and terms require review before commercial deployment. The YOLOv8 training framework is AGPL-3.0; deployment obligations must also be reviewed.
- Conditions: object detection of visible insects; the labels do not identify crop species or plant diseases. It is not a paddy-specific pest model.
- Audit status: downloaded outside Git. Train/evaluate as a 12-class visible-insect detector only; a negative result is not proof that no pest is present.
- Acquisition: `ml/data/download_kaggle_datasets.py`; the exact cache path, split counts, and class names are recorded in the external acquisition manifest.

## Legal and provenance rule

Only the license attached to the actual original source record governs acquisition. Research papers, GitHub code, Kaggle mirrors, and Hugging Face cards may have different terms. Any conflict is a HOLD until the rights holder or source record resolves it.

## Current approval summary

The Kaggle classifier covers cashew, cassava, maize, and tomato; AgroPest-12 detects 12 insect categories but has no crop or disease labels. RiceLeafDiseaseBD v3 is a six-label rice source; it does not include bacterial leaf blight and does not establish accuracy outside its Bangladesh collection conditions. The current candidate scored 50% accuracy and 0.36 macro-F1 on its fixed date-held-out test set, and is served only as an experimental low-accuracy model. Other models remain conditional screening candidates pending held-out metrics, independent field validation, and applicable source-image rights review.

| Dataset | Technical usefulness | Legal status | Training status |
| --- | --- | --- | --- |
| PlantVillage | Tomato baseline only; controlled images | Original terms unresolved | HOLD |
| PlantDoc | Field-like robustness; likely tomato overlap | CC BY repo, scraped-image rights review | CONDITIONAL |
| RiceLeafDiseaseBD v3 | Six rice labels; latest candidate failed screening quality gates (50% accuracy, 0.36 macro-F1) | CC BY 4.0, attribution required | EXPERIMENTAL ONLY |
| Chili Krishna v3 | Chilli field data; exact label mapping needed | CC BY 4.0 | CONDITIONAL |
| MGLeaf-Disease v2 | Mango/groundnut coverage; healthy and spot conflicts | CC BY 4.0 | CONDITIONAL |

No source is approved for production training yet. See [dataset_manifest.json](./dataset_manifest.json) for machine-readable metadata.
