# Data Dictionary Assessment

- Dictionary rows assessed: 48.
- Case-insensitive exact field matches to provided data: 4 dictionary fields.
- Unicode/punctuation-normalized exact matches: 4 dictionary fields.
- These partial matches occur in: district wise rainfall normal.csv, fieldsync_salinity_focused_dataset.csv, india_rainfall_crop_yield_2014_2024.csv.
- Per-source field-name evidence: india_rainfall_crop_yield_2014_2024.csv: 4 exact, 35 fuzzy-name candidates; fieldsync_salinity_focused_dataset.csv: 2 exact, 5 fuzzy-name candidates; district wise rainfall normal.csv: 1 exact, 6 fuzzy-name candidates; Crop_recommendation.csv: 0 exact, 7 fuzzy-name candidates; rainfall in india 1901-2015.csv: 0 exact, 4 fuzzy-name candidates; datafile (1).xls: 0 exact, 2 fuzzy-name candidates; datafile (2).xls: 0 exact, 2 fuzzy-name candidates; datafile.xls: 0 exact, 2 fuzzy-name candidates; output.dbf: 0 exact, 1 fuzzy-name candidates (fuzzy candidate threshold >=85 is diagnostic only; semantic evidence is in `dictionary_source_coverage.csv`).
- RapidFuzz field-name scores and semantic keyword candidates are recorded in `dictionary_assessment.csv`; they are suggestions only and are not accepted mappings.
- No single supplied dataset contains the dictionary's full 48-field schema or its stated 34,903 non-null records. Its `source` values refer to India boundary, agriculture, NASA POWER and SoilGrids inputs, suggesting a separately assembled district/year/season feature panel that is not present as a file here.
- The dictionary may have partial similarities to several files (for example state/district/season/rainfall/year/yield concepts), but this does not establish that it defines those files. It was not used to assign their field meanings, units, years or bounds.
