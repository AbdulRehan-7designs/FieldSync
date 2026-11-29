"""Trait-level evidence grading and trust cards.

Statuses follow the four-level scale used by the DHARA output specification:

* verified — traceable cited record plus high catalogue confidence
* reported — trait is recorded, but not independently confirmed
* inferred — possible relevance from associated information, not direct proof
* unknown — no adequate information; absence of evidence is not evidence of absence
"""

from __future__ import annotations

from typing import Any

from recommendation_engine import (
    STRESS_TYPES,
    get_confidence_label,
    get_evidence_sources,
    get_stress_tolerance,
    normalize_str_list,
)

EVIDENCE_DEFINITIONS = {
    "verified": "Supported by a traceable, credible record or study.",
    "reported": "Trait reported in a source but not independently confirmed by the platform.",
    "inferred": "Possible relevance based on environmental or associated information, not direct proof.",
    "unknown": "No adequate information available to determine the trait.",
}

STATUS_LABELS = {
    "verified": "Verified",
    "reported": "Reported",
    "inferred": "Inferred",
    "unknown": "Unknown",
}


def _raw_confidence(variety: dict[str, Any]) -> str | None:
    raw = variety.get("data_confidence") or variety.get("confidence_level") or variety.get("confidence")
    return str(raw).strip().lower() if raw is not None else None


def _same_state(variety: dict[str, Any], region: dict[str, Any] | None) -> bool:
    if not region:
        return False
    region_states = normalize_str_list(region.get("state"))
    variety_states = normalize_str_list(
        variety.get("origin_state") or variety.get("state") or variety.get("states")
    )
    if not region_states or not variety_states:
        return False
    for state in variety_states:
        for region_state in region_states:
            if state == region_state or state in region_state or region_state in state:
                return True
    return False


def classify_trait_evidence(
    variety: dict[str, Any],
    stress: str,
    region: dict[str, Any] | None = None,
) -> tuple[str, str]:
    """Return (status, reason) for one trait of one variety."""
    stress_key = stress.strip().lower()
    tolerance = get_stress_tolerance(variety, stress_key)
    sources = get_evidence_sources(variety)
    confidence = get_confidence_label(variety)

    if tolerance is not None:
        if sources and confidence == "high":
            return (
                "verified",
                "A 1–5 tolerance score is recorded with a cited source and high catalogue confidence.",
            )
        if sources:
            label = confidence or "unspecified"
            return (
                "reported",
                f"A tolerance score and source are recorded, but catalogue confidence is {label}, "
                "so the platform does not treat it as independently verified.",
            )
        return (
            "reported",
            "A tolerance score is recorded in the catalogue, but no source is attached to this record.",
        )

    if _same_state(variety, region):
        return (
            "inferred",
            "No tolerance score is recorded. Relevance is inferred only from the variety's state of origin "
            "matching the region; provenance is not direct trait evidence.",
        )

    if _raw_confidence(variety) == "inferred":
        return (
            "inferred",
            "The catalogue flags this record as inferred; no direct trait measurement is recorded.",
        )

    return (
        "unknown",
        f"No {stress_key} tolerance is documented for this variety. Absence of evidence is not evidence of absence.",
    )


def _evaluation_metadata(variety: dict[str, Any]) -> tuple[str | None, int | None]:
    location = (
        variety.get("evaluation_location")
        or variety.get("study_location")
        or variety.get("trial_location")
    )
    year_raw = (
        variety.get("evaluation_year")
        or variety.get("study_year")
        or variety.get("trial_year")
    )
    year: int | None = None
    if isinstance(year_raw, (int, float)) and not isinstance(year_raw, bool):
        year = int(year_raw)
    elif isinstance(year_raw, str) and year_raw.strip().isdigit():
        year = int(year_raw.strip())
    return (str(location).strip() if location else None, year)


def build_evidence_card(
    variety: dict[str, Any],
    stress: str,
    region: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a trust card for one variety/trait pair."""
    stress_key = stress.strip().lower()
    status, reason = classify_trait_evidence(variety, stress_key, region)
    sources = get_evidence_sources(variety)
    confidence = get_confidence_label(variety)
    tolerance = get_stress_tolerance(variety, stress_key)
    evaluation_location, evaluation_year = _evaluation_metadata(variety)

    limitations: list[str] = []
    if not sources:
        limitations.append("No source is recorded for this trait.")
    if confidence is None:
        limitations.append("Catalogue confidence is not recorded.")
    elif confidence == "low":
        limitations.append("Catalogue confidence is low; treat the trait as indicative.")
    if tolerance is None:
        limitations.append(f"No 1–5 {stress_key} tolerance score is recorded.")
    elif tolerance <= 2:
        limitations.append(f"Documented {stress_key} tolerance is limited ({tolerance:g}/5).")
    if evaluation_location is None:
        limitations.append("Evaluation location is not recorded in this catalogue.")
    if evaluation_year is None:
        limitations.append("Evaluation year is not recorded, so performance under current climate is unknown.")
    if status == "reported":
        limitations.append("The trait has not been independently confirmed by the platform.")

    return {
        "variety_id": variety.get("id"),
        "variety_name": variety.get("name", "Unknown Variety"),
        "trait": f"{stress_key.title()} tolerance",
        "trait_key": stress_key,
        "status": status,
        "status_label": STATUS_LABELS[status],
        "status_definition": EVIDENCE_DEFINITIONS[status],
        "status_reason": reason,
        "tolerance_score": tolerance,
        "tolerance_scale": "Documented tolerance scale 1–5 (5 = strongest)" if tolerance is not None else None,
        "source": sources,
        "source_count": len(sources),
        "evaluation_location": evaluation_location,
        "evaluation_year": evaluation_year,
        "confidence": confidence,
        "limitations": limitations,
    }


def build_evidence_cards(
    variety: dict[str, Any],
    stresses: tuple[str, ...] | list[str] | None = None,
    region: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Build trust cards for several stress traits, documented traits first."""
    ordered = list(stresses or STRESS_TYPES)
    cards = [build_evidence_card(variety, stress, region) for stress in ordered]
    status_rank = {"verified": 0, "reported": 1, "inferred": 2, "unknown": 3}
    return sorted(cards, key=lambda card: (status_rank[card["status"]], ordered.index(card["trait_key"])))