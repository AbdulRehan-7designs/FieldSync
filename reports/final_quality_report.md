# Source and Canonical Quality Report

## Input integrity and row handling

- Readable tabular input rows: 34,966; profiled source columns: 133.
- Additional raw files discovered: 1. They are listed in `incoming_sources.csv`; additional CSVs are profiled but remain pending provenance review and are not transformed.
- Candidate variety-evidence rows requiring human review: 232. See `variety_evidence_intake_review.csv`; no candidate row was accepted or discarded.
- Null cells: 1,355 / 391,588 (0.3460% overall). Per-source rates are in `source_quality_checks.csv`.
- Exact full-row duplicate records found: 0; none were removed.
- Invalid values in fields named as dates: 0; date coverage and field-level counts are in `source_profile.csv`.
- Candidate yield key: `State, District, Crop_Type, Season, Year`. There are 1,789 repeated key groups, 2,244 excess rows, and 4,033 rows in those groups. All are reported; none were removed.
- Pipeline-rejected rows: 0. No transformations silently discard source rows; grouped outputs retain source row counts and purpose in `pipeline_steps.csv`.

## Matching and measurement quality

- District-level input records audited against DBF names: 27,677; accepted exact/normalized matches: 16,135 (58.30% weighted by source rows) where the denominator includes every district-grain source row in the crosswalk. Fuzzy suggestions are not accepted; details and unmatched/coarse names are in `geo_match_report.csv`.
- Yield crop labels: 8; exact normalized overlaps with recommendation labels: 3; overlap is 37.50% of yield labels and 11.11% of the combined label set. This is not an approved taxonomy mapping.
- Units remain unconverted. Unknown measurement meanings, field bases and ranges are listed in `units_registry.csv`; numeric min/max from the data itself are in `source_profile.csv`.
- No numeric threshold was invented to label a value impossible. Each numeric range is visible in the profile; interpretation is blocked wherever source units or methodology are unknown.

## Geometry and relational checks

- `output.shp` present: false. Invalid/null geometries, coordinate validity and shape/DBF alignment are **not verified** because the geometry component is absent.
- Orphan foreign keys: not applicable; no normalized observation table with foreign keys was emitted.
- Coarse meteorological-subdivision rainfall remains context-only and is not allocated to districts.
- No source observation tables were emitted to a database. Canonical outputs are limited to source-scoped crop labels, proposed aliases, the geography crosswalk, and unvalidated crop-recommendation reference quantiles.

## Verdict

**Not ready for import.** Resolve the blockers in `import_readiness.md` and `decisions_needed.csv`, then rerun the pipeline and validate against approved geographic/crop keys and documented units.
