# Data Lineage

## Raw source files

The supplied source files were found in the project `backend/` directory and copied byte-for-byte, with their original filenames, into `data/raw/`. SHA-256 comparison results are recorded in `data/validation/raw_copy_verification.csv`; the individual file inventory and raw-file hashes are recorded in `data/validation/source_inventory.csv`.

The following are present under `data/raw/`: `Crop_recommendation.csv`, `DATA_DICTIONARY (1).csv`, `datafile.xls`, `datafile (1).xls`, `datafile (2).xls`, `district wise rainfall normal.csv`, `india_rainfall_crop_yield_2014_2024.csv`, `rainfall in india 1901-2015.csv`, and the GIS sidecars `output.dbf`, `output.shx`, `output.prj`, and `output.cpg`. The required `output.shp` was not present and was not invented.

## Profiling and source mapping

`scripts/etl/profile_sources.py` reads source data and writes per-field profiles under `data/validation/`. It does not write to `data/raw/`. The three legacy `.xls` workbooks fail strict xlrd parsing; the profile records that rows were read with the corruption-tolerant salvage option. Source workbooks were not repaired.

`data/raw/DATA_DICTIONARY (1).csv` defines 48 fields for a different dataset. Its defined field names have zero exact overlap with the columns in the other supplied tables, so its units, ranges, and definitions were not applied to those files. See `data/metadata/source_dictionary_review.md` and `data/metadata/dataset_mapping.csv`.

`data/validation/geography_match_audit.csv` compares state/district text against DBF attribute names using only case-insensitive exact matching after whitespace normalization. It is an audit, not a join or approved crosswalk. No crop aliases or unit conversions were applied.

## Current outputs

- `data/final/sources.csv` is a deterministic provenance registry of the nine available tabular source files. Publisher, publication year, URL, and license are blank where not supplied.
- `data/processed/crop_recommendation_reference.csv` copies the recommendation features and raw labels, adding source row IDs and an explicit unvalidated-reference notice. It is not ground truth and is not included in the live recommendation model.
- No canonical locations, crops, rainfall, climate, soil, yield, or GIS datasets were emitted because their mappings, units, methodology, or geometry could not be verified. No placeholder exports were created.

## Supabase status

No Supabase connection or write was used during this ingestion stage. Existing live records and the operational `supabase/schema.sql` were not changed or applied. `database/schema.sql` remains a draft and is not approved for import.
