# Dataset acquisition instructions

Set a data directory outside the repository. PowerShell example:

```powershell
$env:FARMWISE_DATA_DIR = 'D:\FarmWiseAI\datasets'
```

Run `ml/data/acquire_datasets.ps1` only after reviewing each source license. The script skips PlantVillage by default because its original-source license is unresolved; pass `-IncludePlantVillage` only after rights are confirmed. RiceLeafDiseaseBD v3 is available under CC BY 4.0 and can be downloaded from its public Mendeley record with the checksum-verifying script below.

## Automated source access

- PlantVillage: clone the official GitHub repository or use the source-linked Hugging Face loader after resolving the original image license. Do not use a Kaggle mirror as the legal source.
- PlantDoc: clone the official classification repository. Review the repository CC BY 4.0 notice and the underlying scraped-image rights before commercial use.

## Manual source access

Download these exact versions from their Mendeley records, then record the archive filename, byte size and SHA-256:

- RiceLeafDiseaseBD v3: https://data.mendeley.com/datasets/86s4jzj2m4/3
- Chili Krishna River Basin v3: https://data.mendeley.com/datasets/ymt8k9bjkn/3
- MGLeaf-Disease v2: https://data.mendeley.com/datasets/7m8n4ym4nm/2

RiceLeafDiseaseBD v3 download and extraction:

```powershell
$env:FARMWISE_DATA_DIR = 'S:\FarmWiseAI-vision-data'
python ml/data/download_rice_dataset.py --data-dir $env:FARMWISE_DATA_DIR
```

The script pins version 3, checks the Mendeley file-list metadata against the published archive size and SHA-256, resumes interrupted downloads, safely extracts the verified ZIP outside Git, and writes an acquisition manifest. Its six image-level labels are healthy, blast, brown spot, leaf smut, rice tungro, and sheath blight; bacterial leaf blight is not included.

Train a rice candidate and review the data audit and held-out results:

```powershell
python ml/train_rice.py --data-dir $env:FARMWISE_DATA_DIR --epochs 12
```

Publishing is blocked unless held-out macro-F1 is at least 0.60 and recall is at least 0.50 for every class; these are minimum screening gates, not evidence of field accuracy. Review the held-out per-class metrics and ONNX parity before publishing a passing run:

```powershell
python ml/train_rice.py --data-dir $env:FARMWISE_DATA_DIR --publish-run 'S:\FarmWiseAI-vision-data\runs\rice-<timestamp>'
```

The trainer uses only those six original-image folders, reads capture dates from `Dataset metadata.xlsx`, holds April 25, 2025 out for validation and May 3, 2025 out for test, and verifies ONNX Runtime parity. A published model is a screening tool for those labels, not a field-validated diagnosis for every rice variety or region.

After extraction, run:

```powershell
corepack pnpm exec python ml/tools/audit_images.py --data-dir $env:FARMWISE_DATA_DIR --output ml/data/audit_report.json
```

The audit is read-only and does not delete, rename or modify source images.

For downloaded archives, record checksums with:

```powershell
Get-ChildItem $env:FARMWISE_DATA_DIR -File -Include *.zip,*.tar,*.gz -Recurse |
  Get-FileHash -Algorithm SHA256 |
  Export-Csv ml/data/archive_checksums.csv -NoTypeInformation
```
