# Source Data Dictionary Review

- Dictionary file: `data/raw/DATA_DICTIONARY (1).csv`
- Definition records: 48
- Dictionary metadata columns: column, type, unit, source, description, model_input, non_null, nulls, unique, min, mean, max
- Exact source-field overlap with the other supplied tabular files: 0
- Dictionary-stated source record count: 34903 (describes its referenced source, which is not among the supplied files)

The dictionary describes fields such as `district_key`, `Dist_LGD`, `crop_year`, district centroids, soil properties, NASA POWER seasonal weather, and dominant crop/yield labels. None of those field names occurs in the other supplied datasets. The file therefore does not define units or semantics for the recommendation CSV, yield CSV, rainfall files, Excel soil-moisture files, or DBF fields. Its definitions and expected ranges are preserved, not transferred to unrelated columns.

Documented examples retained as written:

- `district_key`: Census-2011 state code plus district code; example `09_146`.
- `crop_year`: agricultural year Y means Y/Y+1 for the dictionary's own dataset.
- SoilGrids variables specify depth intervals and units in their field definitions.
- NASA POWER weather variables specify seasonal or June-to-May annual windows.
- `dominant_yield` is explicitly marked as mixed source units with 45 blanks in the dictionary's own dataset.

These statements are not used to impute missing units, years, location codes, or crop mappings in other files.
