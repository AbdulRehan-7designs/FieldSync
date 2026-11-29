"""Biodiversity and research gap analysis.

Answers "what don't we know, and where should research be prioritised?" for the
catalogue, optionally scoped to a region, crop and primary stress.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from recommendation_engine import (
    get_confidence_label,
    get_evidence_sources,
    get_stress_tolerance,
    get_variety_class,
    normalize_str_list,
)

SPARSE_CROP_THRESHOLD = 3
UNDER_DOCUMENTED_REGION_THRESHOLD = 2


def _count_noun(n: int, singular: str, plural: str | None = None) -> str:
    return f"{n} {singular if n == 1 else (plural or singular + 's')}"


def _variety_ref(variety: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": variety.get("id"),
        "name": variety.get("name", "Unknown Variety"),
        "crop_type": variety.get("crop_type"),
        "origin_state": variety.get("origin_state") or variety.get("state"),
        "origin_district": variety.get("origin_district"),
        "variety_class": get_variety_class(variety)[0],
        "data_confidence": get_confidence_label(variety),
    }


def _match_crop(variety: dict[str, Any], crop: str | None) -> bool:
    if not crop:
        return True
    needle = crop.strip().lower()
    if not needle:
        return True
    return needle in str(variety.get("crop_type") or "").strip().lower()


def _same_state(variety: dict[str, Any], state: str | None) -> bool:
    if not state:
        return False
    region_states = normalize_str_list(state)
    variety_states = normalize_str_list(variety.get("origin_state") or variety.get("state"))
    for vs in variety_states:
        for rs in region_states:
            if vs == rs or vs in rs or rs in vs:
                return True
    return False


def _severity(count: int, total: int) -> str:
    if count == 0:
        return "low"
    if total and count / total >= 0.2:
        return "high"
    return "medium"


def _gap(
    gap_id: str,
    title: str,
    description: str,
    count: int,
    total: int,
    varieties: list[dict[str, Any]],
    action: str,
    basis: str,
    severity: str | None = None,
    crops: list[dict[str, Any]] | None = None,
    regions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "id": gap_id,
        "title": title,
        "description": description,
        "severity": severity or _severity(count, total),
        "count": count,
        "total": total,
        "basis": basis,
        "action": action,
        "varieties": [_variety_ref(v) for v in varieties[:12]],
        "crops": crops or [],
        "regions": regions or [],
    }


def build_gap_analysis(
    varieties: list[dict[str, Any]],
    regions: list[dict[str, Any]],
    region: dict[str, Any] | None = None,
    crop: str | None = None,
    stress: str | None = None,
) -> dict[str, Any]:
    """Compute gap items, a narrative finding and scope metadata."""
    region = region or {}
    primary_stress = (
        str(stress or region.get("primary_stress") or "drought").strip().lower()
    )
    region_state = region.get("state")
    region_label = (
        region.get("name")
        or ", ".join(part for part in (region.get("district"), region.get("state")) if part)
        or "the catalogue"
    )

    scoped = [v for v in varieties if _match_crop(v, crop)]
    associated = [v for v in scoped if _same_state(v, region_state)] if region_state else scoped
    traditionals = [v for v in scoped if get_variety_class(v)[0] == "Traditional"]
    associated_traditionals = [v for v in associated if get_variety_class(v)[0] == "Traditional"]

    crop_note = f"crop = {crop}" if crop else "no crop filter"
    scope_basis = f"Scope: {crop_note}; region = {region_label}."

    missing_stress = [v for v in associated_traditionals if get_stress_tolerance(v, primary_stress) is None]
    missing_origin = [
        v
        for v in traditionals
        if not (v.get("origin_state") or v.get("state")) or not v.get("origin_district")
    ]

    crop_counts = Counter(
        str(v.get("crop_type") or "unspecified").strip().lower() for v in varieties
    )
    sparse_crop_rows = sorted(
        (
            {"crop": crop_name.title(), "count": count}
            for crop_name, count in crop_counts.items()
            if count < SPARSE_CROP_THRESHOLD
        ),
        key=lambda item: (item["count"], item["crop"]),
    )

    region_rows: list[dict[str, Any]] = []
    for reg in regions:
        state = reg.get("state")
        count = sum(1 for v in varieties if _same_state(v, state))
        if count < UNDER_DOCUMENTED_REGION_THRESHOLD:
            region_rows.append(
                {
                    "id": reg.get("id"),
                    "name": reg.get("name"),
                    "state": state,
                    "district": reg.get("district"),
                    "primary_stress": reg.get("primary_stress"),
                    "variety_count": count,
                }
            )
    region_rows.sort(key=lambda item: (item["variety_count"], item["name"] or ""))

    low_confidence = []
    for variety in scoped:
        raw = str(
            variety.get("data_confidence")
            or variety.get("confidence_level")
            or variety.get("confidence")
            or ""
        ).strip().lower()
        if get_confidence_label(variety) in (None, "low") or raw == "inferred":
            low_confidence.append(variety)

    untraceable = [
        v
        for v in scoped
        if any(get_stress_tolerance(v, s) is not None for s in ("drought", "flood", "salinity", "heat", "cold"))
        and not get_evidence_sources(v)
    ]

    no_evaluation_year = [
        v
        for v in scoped
        if not (v.get("evaluation_year") or v.get("study_year") or v.get("trial_year"))
    ]

    gaps = [
        _gap(
            "missing_primary_stress_evidence",
            f"Traditional varieties with no documented {primary_stress} tolerance",
            (
                (
                    f"No traditional varieties are recorded from {region_label}, so "
                    f"{primary_stress}-tolerance evidence cannot yet be assessed for this region."
                    if not associated_traditionals
                    else (
                        f"All {len(associated_traditionals)} traditional records associated with {region_label} "
                        f"have a documented {primary_stress}-tolerance score."
                        if not missing_stress
                        else (
                            f"{len(missing_stress)} of {len(associated_traditionals)} traditional records associated "
                            f"with {region_label} have no documented {primary_stress}-tolerance score."
                        )
                    )
                )
                if region_state
                else (
                    f"All {len(traditionals)} traditional records in scope have a documented "
                    f"{primary_stress}-tolerance score."
                    if not missing_stress
                    else (
                        f"{len(missing_stress)} of {len(traditionals)} traditional records in scope have no "
                        f"documented {primary_stress}-tolerance score."
                    )
                )
            ),
            len(missing_stress),
            len(associated_traditionals) if region_state else len(traditionals),
            missing_stress,
            "Prioritise literature review or field screening for these records before considering them as stress-tolerant candidates.",
            scope_basis,
        ),
        _gap(
            "missing_origin_location",
            "Traditional varieties with incomplete origin data",
            f"{len(missing_origin)} of {len(traditionals)} traditional records lack a documented state or district of origin.",
            len(missing_origin),
            len(traditionals),
            missing_origin,
            "Trace passport or seed-bank accession records to restore provenance before mapping these varieties to regions.",
            f"Scope: traditional records, {crop_note}.",
        ),
        _gap(
            "sparse_crops",
            "Crops with very limited variety records",
            f"{_count_noun(len(sparse_crop_rows), 'crop')} have fewer than {SPARSE_CROP_THRESHOLD} catalogued variety records.",
            len(sparse_crop_rows),
            max(len(crop_counts), 1),
            [],
            "Target accession sourcing and documentation for under-represented crops.",
            "Scope: all catalogued varieties, counted by crop type.",
            crops=sparse_crop_rows,
        ),
        _gap(
            "under_documented_regions",
            "Climate-stressed regions with little documented local biodiversity",
            (
                f"{len(region_rows)} of {len(regions)} catalogued regions have fewer than "
                f"{UNDER_DOCUMENTED_REGION_THRESHOLD} varieties recorded from their state."
            ),
            len(region_rows),
            max(len(regions), 1),
            [],
            "Commission collection or passport-data review for these regions; zero-count regions are the highest priority.",
            "Scope: catalogued climate_regions; variety count by origin state.",
            regions=region_rows,
        ),
        _gap(
            "low_confidence_traits",
            "Varieties and traits requiring further field evaluation",
            f"{_count_noun(len(low_confidence), 'record')} in scope carry low, missing or inferred catalogue confidence.",
            len(low_confidence),
            len(scoped),
            low_confidence,
            "Schedule participatory or multi-location trials for low-confidence records before operational use.",
            f"Scope: {crop_note}.",
        ),
        _gap(
            "untraceable_tolerance_claims",
            "Tolerance claims without a cited source",
            f"{_count_noun(len(untraceable), 'record')} document a stress tolerance but attach no source.",
            len(untraceable),
            len(scoped),
            untraceable,
            "Attach the originating publication, accession record or trial report to each tolerance claim.",
            f"Scope: {crop_note}.",
            severity="high" if untraceable else "low",
        ),
        _gap(
            "no_current_climate_evaluation",
            "No documented evaluation under current climatic conditions",
            (
                f"{len(no_evaluation_year)} of {len(scoped)} records in scope have no evaluation year, "
                "so trait performance under recent climate conditions cannot be assessed."
            ),
            len(no_evaluation_year),
            len(scoped),
            no_evaluation_year,
            "Capture evaluation year and location for every trait record; prioritise re-evaluation of the oldest evidence.",
            f"Scope: {crop_note}. This is a catalogue-wide metadata gap, not a variety-specific deficiency.",
        ),
    ]

    if region_state and associated_traditionals:
        count = len(associated_traditionals)
        noun = "record" if count == 1 else "records"
        missing = len(missing_stress)
        if missing:
            narrative = (
                f"The available database contains {count} traditional {noun} associated "
                f"with {region_label}, but {primary_stress}-response evidence is missing for "
                f"{missing} of them. Further documentation and field evaluation may be prioritised."
            )
        else:
            narrative = (
                f"The available database contains {count} traditional {noun} associated "
                f"with {region_label}, and each has a documented {primary_stress}-response score. "
                "The remaining priority is field validation under current climatic conditions."
            )
    elif region_state:
        narrative = (
            f"No traditional variety in the catalogue records {region_label} as its origin state. "
            f"National context: {len(traditionals)} traditional records are catalogued, but none are "
            "associated with this region, so local biodiversity documentation is the first gap to close."
        )
    elif traditionals:
        narrative = (
            f"Across the catalogue, {_count_noun(len(traditionals), 'traditional record')} are in scope for {crop or 'all crops'}, "
            f"and {len(missing_stress)} lack documented {primary_stress} tolerance. "
            "No variety records an evaluation year, so current-climate performance is largely undocumented."
        )
    else:
        narrative = (
            "No traditional varieties match the current scope. This itself is a biodiversity documentation gap: "
            "widen the crop or region filter, or source new accession records."
        )

    data_notes: list[str] = []
    if not region:
        data_notes.append(
            f"No region was resolved, so national counts are shown and '{primary_stress}' is used as the reference stress."
        )
    if crop:
        data_notes.append(f"Crop filter '{crop}' matched {len(scoped)} of {len(varieties)} catalogued varieties.")
    if any(str(r.get("state") or "").strip().lower() == "sundarbans" for r in regions):
        data_notes.append(
            "One catalogued region (Khulna, 'Sundarbans') lies outside India; IMD joins and Indian district counts skip it."
        )

    return {
        "scope": {
            "region_id": region.get("id"),
            "region_name": region.get("name"),
            "state": region.get("state"),
            "district": region.get("district"),
            "crop": crop or None,
            "primary_stress": primary_stress,
            "varieties_considered": len(scoped),
            "traditional_considered": len(traditionals),
            "associated_traditional": len(associated_traditionals),
        },
        "gaps": gaps,
        "narrative": narrative,
        "data_notes": data_notes,
    }