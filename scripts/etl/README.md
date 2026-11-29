# Agricultural source ingestion

Run the read-only ingestion/profile workflow from the project root:

```powershell
python scripts\etl\run_pipeline.py
```

Install the ETL dependencies once with:

```powershell
python -m pip install -r scripts\etl\requirements.txt
```

The pipeline verifies the byte-for-byte copies under `data/raw/`, profiles every available source, registers source-file provenance in `data/final/sources.csv`, preserves the crop-recommendation records and labels in a clearly unvalidated reference file under `data/processed/`, reviews the supplied dictionary, creates a source-column mapping, calculates exact-text geography/crop diagnostics, and writes unresolved issues and a quality report under `data/validation/`.

The three `.xls` workbooks currently require xlrd's corruption-tolerant read option. Their source bytes are not repaired or rewritten. `output.shp` is absent, so the GIS feature set cannot be opened, validated, or converted.

The pipeline deliberately does not create final observation datasets while units, methodology, crop taxonomy, geographic crosswalks, and GIS geometry remain unresolved. The source registry is a provenance artifact, not proof of scientific validity. It never writes to `data/raw/`, executes `database/schema.sql`, connects to Supabase, or imports records. Resolve the open issues and review `data/metadata/dataset_mapping.csv` before adding any canonical transformation.
