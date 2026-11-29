# Import Readiness

**Verdict: NO — not ready for database import.**

## What is resolved

- The expected raw files are hash-checked against the previous ingestion baseline; no raw files are written.
- Three OLE/BIFF `.xls` sources were recovered with xlrd tolerant mode after `pandas.read_html` failed and LibreOffice was unavailable. Recovered row counts equal the earlier reads (total row-count delta: 0); all interim copies retain source column names.
- State/district names are Unicode/case/punctuation/whitespace normalized for comparison. Exact and normalized matches to the DBF reference are accepted with score 100; RapidFuzz suggestions are review-only and same-state constrained for district names.
- Crop IDs remain source-scoped. No alias is accepted; the four requested example aliases are proposals only.
- Crop recommendation quantiles are computed with labels intact and marked `unvalidated reference`.
- The 2,244 excess repeated yield candidate-key rows are listed for review and none are deleted.
- 1 additional raw file(s) were discovered; 1 tabular file(s) were profiled but remain pending source review and are not transformed.
- No Supabase or other database was written.

## Blocking items

- `output.shp` is absent, so geometry, CRS application, invalid/null geometries, duplicate codes and feature count cannot be verified.
- 58 numeric fields have unknown units/definitions; no conversions were applied. See `units_registry.csv` and `decisions_needed.csv`.
- Geography has 266 fuzzy suggestions requiring review and 36 unmatched entries. No LGD codebook or boundary vintages were provided.
- The district/season/year dictionary has partial semantic similarities but no single provided dataset matches its full 48-field schema; source-specific definitions remain needed.
- Crop taxonomy/scientific names and all proposed aliases require approval.
- Repeated yield keys have 1789 groups; 1789 show differing values and require interpretation.
- Source provenance and methodology are missing for several sources; the recommendation dataset is not validated ground truth.

## Exact conditions to change verdict to YES

1. Provide the matching `output.shp` bundle and source CRS/boundary-vintage documentation; run the listed geometry/code checks successfully.
2. Provide source-specific data dictionaries/methodology and confirm every unknown unit, denominator, temporal period, yield convention, and area basis in `units_registry.csv`.
3. Supply an authoritative LGD/Census crosswalk with effective dates; approve or reject every needs-review match and resolve every unmatched name, including state reorganizations and renamed/split districts.
4. Approve a crop taxonomy/scientific names and each proposed alias; maintain separate labels where equivalence is not approved.
5. Resolve workbook integrity with the source owner and classify repeated yield keys; retain or remove nothing without an explicit decision and row-loss log.
6. Rerun this pipeline, confirm raw hashes unchanged, zero unexplained row loss, complete accepted-match method/score fields, and all validation/foreign-key checks pass.
7. Obtain explicit import approval. This pipeline does not connect to or write to Supabase.
8. Review each additional intake file in `incoming_sources.csv` and `variety_evidence_intake_review.csv`; no generated or self-labelled record is accepted automatically.

Open decisions: 363. Crop labels observed: 8 yield labels and 22 recommendation labels.
