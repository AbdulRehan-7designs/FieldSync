from __future__ import annotations

import hashlib
import uuid
from datetime import date
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"
FINAL = ROOT / "data" / "final"
NAMESPACE = uuid.UUID("d6cf3b0d-61a0-5fa8-83b8-03e22e99773f")
SOURCE_PATHS = [
    "Crop_recommendation.csv",
    "DATA_DICTIONARY (1).csv",
    "datafile.xls",
    "datafile (1).xls",
    "datafile (2).xls",
    "district wise rainfall normal.csv",
    "india_rainfall_crop_yield_2014_2024.csv",
    "rainfall in india 1901-2015.csv",
    "gis/output.dbf",
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def make_sources() -> pd.DataFrame:
    rows = []
    for relative in SOURCE_PATHS:
        path = RAW / relative
        if not path.is_file():
            continue
        checksum = sha256(path)
        source_id = uuid.uuid5(NAMESPACE, f"{relative}|{checksum}")
        rows.append(
            {
                "source_id": str(source_id),
                "title": Path(relative).name,
                "publisher": "",
                "url": "",
                "dataset_name": Path(relative).name,
                "publication_year": "",
                "access_date": date.today().isoformat(),
                "license": "",
                "description": "Local source file. Publisher, citation, license, and methodology were not supplied; source values have not been independently verified.",
                "local_path": f"data/raw/{relative}",
                "sha256": checksum,
            }
        )
    return pd.DataFrame(
        rows,
        columns=[
            "source_id",
            "title",
            "publisher",
            "url",
            "dataset_name",
            "publication_year",
            "access_date",
            "license",
            "description",
            "local_path",
            "sha256",
        ],
    )


def make_crop_recommendation_reference(source_id: str) -> pd.DataFrame:
    source_path = RAW / "Crop_recommendation.csv"
    frame = pd.read_csv(source_path, keep_default_na=False)
    frame.insert(0, "source_row_number", range(2, len(frame) + 2))
    frame.insert(1, "source_id", source_id)
    frame.insert(2, "source_dataset", source_path.name)
    frame["interpretation_note"] = (
        "Unvalidated recommendation reference; preserve raw label. Feature units and source methodology are undocumented."
    )
    return frame


def main() -> None:
    PROCESSED.mkdir(parents=True, exist_ok=True)
    FINAL.mkdir(parents=True, exist_ok=True)
    sources = make_sources()
    if sources.empty:
        raise RuntimeError("No available source files to register.")
    sources.to_csv(FINAL / "sources.csv", index=False)
    recommendation_source = sources.loc[
        sources["dataset_name"] == "Crop_recommendation.csv"
    ]
    if not recommendation_source.empty:
        reference = make_crop_recommendation_reference(
            str(recommendation_source.iloc[0]["source_id"])
        )
        reference.to_csv(
            PROCESSED / "crop_recommendation_reference.csv", index=False
        )
        if len(reference) != 2200:
            raise RuntimeError(
                f"Expected 2200 recommendation rows; read {len(reference)}."
            )
        raw_labels = pd.read_csv(
            RAW / "Crop_recommendation.csv", keep_default_na=False
        )["label"].tolist()
        if reference["label"].tolist() != raw_labels:
            raise RuntimeError("Recommendation labels changed during processing.")
    print(f"Created final/sources.csv with {len(sources)} source records.")
    print(
        "Created processed/crop_recommendation_reference.csv with "
        f"{len(reference) if not recommendation_source.empty else 0} rows; labels preserved and explicitly unvalidated."
    )


if __name__ == "__main__":
    main()
