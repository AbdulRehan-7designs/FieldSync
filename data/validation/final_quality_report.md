# Final Data Quality Report

## Scope and ingestion status

Source files were copied from the pre-existing `backend/` directory into `data/raw/` without renaming or editing. SHA-256 parity is recorded in `data/validation/source_inventory.csv` and `raw_copy_verification.csv`. No Supabase connection, schema execution, write, or data import was performed.

- **Source files found:** 12 — `Crop_recommendation.csv`, `DATA_DICTIONARY (1).csv`, `datafile.xls`, `datafile (1).xls`, `datafile (2).xls`, `district wise rainfall normal.csv`, `india_rainfall_crop_yield_2014_2024.csv`, `rainfall in india 1901-2015.csv`, `gis/output.dbf`, `gis/output.shx`, `gis/output.prj`, `gis/output.cpg`.
- **Source files missing:** 1 — `gis/output.shp`.
- **Missing required GIS component:** `data/raw/gis/output.shp`; the shapefile set is incomplete.
- **Available GIS attributes:** 693 records from `output.dbf`; `output.prj` declares WGS 84 geographic coordinates, but no geometry is available to verify.
- **Excel integrity:** all three `.xls` workbooks fail strict xlrd parsing and were read only with its corruption-tolerant salvage option. Source bytes are unchanged.

## Rows per source

| Source dataset | Rows | Columns | Null cells | Exact duplicate rows | Schema/name-check flags |
|---|---:|---:|---:|---:|---:|
| `Crop_recommendation.csv` | 2200 | 8 | 0 | 0 | 0 |
| `datafile (1).xls` | 7956 | 7 | 0 | 0 | 0 |
| `datafile (2).xls` | 8680 | 7 | 0 | 0 | 0 |
| `datafile.xls` | 2480 | 7 | 0 | 0 | 0 |
| `district wise rainfall normal.csv` | 641 | 19 | 0 | 0 | 0 |
| `india_rainfall_crop_yield_2014_2024.csv` | 7920 | 17 | 0 | 0 | 0 |
| `output.dbf` | 693 | 13 | 196 | 0 | 0 |
| `rainfall in india 1901-2015.csv` | 4116 | 19 | 134 | 0 | 0 |
| **Total observed data (excluding dictionary metadata)** | **34,686** | — | **330** | **0** | **0** |

The separate dictionary has 48 definition records and 24 blank metadata statistics; those are not data observations. It states a non-null record count of 34,903 for its own referenced dataset, which is not among the supplied files.

## Profiling and dictionary review

- Per-field profile: `109` field rows in `data/validation/source_data_profile.csv`, including dtypes, null counts/rates, categorical values, numeric min/max, date coverage, geographic/crop indicators, unit hints, and conservative anomaly checks.
- Source-field mapping: `109` rows in `data/metadata/dataset_mapping.csv`; each profiled field is listed. No unit conversions were applied.
- Dictionary review: `data/metadata/source_dictionary_review.md`; its 48 field definitions have **0 exact column-name overlaps** with the other supplied tabular sources, so its units/definitions were not transferred.
- Date/year ranges: see `source_data_profile.csv`. The rain series uses 1901–2015, yield file uses 2014–2024, and soil workbooks contain dates in 2020; those periods are not treated as a shared time basis.
- District/state mismatch audit: `data/validation/geography_match_audit.csv` lists every unique state/district pair, exact normalized match result, occurrence count, and any same-district/different-state candidate. Candidates are diagnostic only; no joins were made.

## Geography and crop reconciliation

Only case-insensitive exact text matches after trimming/collapsing whitespace were counted; no alias, punctuation, transliteration, or fuzzy matching was applied. Match rates are not validation of the source geography.

| Source | Exact matches against DBF names |
|---|---|
| `district wise rainfall normal.csv` | 409/641 (63.81%) rows; 409/641 (63.81%) distinct state/district pairs |
| `datafile (1).xls` | 0/7956 (0.00%) rows; 0/32 (0.00%) distinct state/district pairs |
| `datafile (2).xls` | 8432/8680 (97.14%) rows; 34/35 (97.14%) distinct state/district pairs |
| `datafile.xls` | 1736/2480 (70.00%) rows; 7/10 (70.00%) distinct state/district pairs |
| `india_rainfall_crop_yield_2014_2024.csv` | 5544/7920 (70.00%) rows; 28/40 (70.00%) distinct state/district pairs |

- Crop recommendation raw labels: 22; yield raw crop labels: 8; exact case-folded overlap: 3 (cotton, maize, rice). See `data/validation/crop_label_comparison.json`.
- The yield source has 2244 repeated `(State, District, Year, Season, Crop_Type)` keys despite unique Record_ID values; these are unresolved, not automatically deduplicated.

## Missingness and row disposition

- **Data-cell missingness (excluding dictionary metadata):** 330/385,444 = 0.0856%. Most missing cells are in DBF population attributes and historical rainfall; consult per-field profiles.
- **Rows rejected:** 0. No observations were filtered or discarded. The recommendation reference copy only adds source-row provenance and a caution note; no feature values or labels are transformed.
- **Rows flagged by generic schema/name-derived numeric checks:** 0. Separately, repeated yield observation keys and workbook integrity warnings remain unresolved issues; no arbitrary plausibility thresholds were applied.
- **Open unresolved issues:** 17, listed in `data/validation/unresolved_issues.csv`.

## Canonical outputs and import decision

- **Canonical dataset created:** `data/final/sources.csv` contains 9 provenance registry rows. It records local paths and source-file hashes; unknown publisher, license, URL, and publication year remain blank.
- **Processed dataset created:** `data/processed/crop_recommendation_reference.csv` contains 2,200 rows with labels preserved verbatim, source IDs/row numbers, and an explicit unvalidated-reference notice. It is not imported as validated suitability ground truth.
- **Other final observation datasets:** none. No fabricated or empty placeholders were emitted. No `geography.geojson` was produced because `output.shp` is absent.
- **Safe to import:** **NO**.
- **Why not:** missing shapefile geometry; three corrupt workbooks only salvage-readable; missing or inapplicable field dictionaries; undocumented rainfall and soil-moisture units/methodology; incomplete district crosswalks; distinct crop vocabularies; ambiguous yield ton definition and repeated observation keys; missing recommendation-dataset provenance/validation.

Resolve the open issues, supply the missing source documentation and shapefile, review `data/metadata/dataset_mapping.csv`, and rerun `python scripts/etl/run_pipeline.py`. Raw sources remain preserved under `data/raw/`.
