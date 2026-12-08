# Acquisition status — 2026-11-29

The acquisition script was executed once with an external data directory at `S:\FarmWiseAI-vision-data`.

- PlantDoc: **blocked**. The official GitHub clone failed because the environment could not resolve `github.com`. No authentication or access control was bypassed, and no repeated retry was made.
- PlantVillage: **skipped**. The original-source license remains unresolved; the script now requires the explicit `-IncludePlantVillage` flag after rights confirmation.
- RiceLeafDiseaseBD v3: **acquired and verified externally**. The 5,632,829,086-byte archive matches SHA-256 `00999f0aa30d7063fe32befefd51317b9a7cb0f8fdf0ed1e1df165eebf47110e`; its original image tree contains 9,769 images across six classes. The audit found no corrupt files and excluded 8 conflicting exact-image label groups.
- Chili Krishna River Basin v3: **not downloaded**. The official Mendeley record requires the operator’s manual download step.
- MGLeaf-Disease v2: **not downloaded**. The official Mendeley record requires the operator’s manual download step.

The external script also writes a machine-readable `acquisition_status.json` beside the external data directory. No source archive or dataset image is present in the repository.
