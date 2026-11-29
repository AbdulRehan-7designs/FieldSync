"""Conservation-priority intelligence (PS 1803: Seed Bank Intelligence).

Computed from recorded fields only: institution locations, origin states and
stress tolerances. Coverage is a state-level institution check; the catalogue
holds no accession-level conservation records. A state with no registered
institution is a gap in this catalogue, not proof that its material is
unconserved elsewhere.
"""

from __future__ import annotations

import re
from typing import Any

from recommendation_engine import (
    get_all_stress_tolerances,
    get_confidence_label,
    get_evidence_sources,
    get_variety_class,
)

STRONG_TOLERANCE = 4.0
CONFIDENCE_POINTS = {"high": 20, "medium": 15, "low": 8}
SCORE_BANDS = ((0, 19), (20, 39), (40, 59), (60, 79), (80, 100))

NOTES = [
    "Coverage is a state-level institution check, not an accession-level holding record: "
    "the catalogue contains no per-accession conservation records.",
    "Scores weight documented adaptation, state coverage and data confidence; they order "
    "the queue, they do not certify conservation status.",
    "A state without a registered institution is a gap in this catalogue, not proof that "
    "its material is unconserved elsewhere.",
]


def _state_key(value: Any) -> str:
    text = str(value or "").lower().replace("&", " and ")
    text = re.sub(r"[^a-z ]+", " ", text)
    return " ".join(text.split())


def _max_tolerance(variety: dict[str, Any]) -> tuple[str | None, float | None]:
    tolerances = get_all_stress_tolerances(variety)
    if not tolerances:
        return None, None
    stress, value = max(tolerances.items(), key=lambda item: item[1])
    return stress, float(value)


def _bank_index(banks: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    index: dict[str, list[dict[str, Any]]] = {}
    for bank in banks:
        key = _state_key(bank.get("state"))
        if key:
            index.setdefault(key, []).append(bank)
    return index


def _bank_names(banks: list[dict[str, Any]]) -> list[str]:
    return sorted({str(b.get("name")).strip() for b in banks if str(b.get("name") or "").strip()})


def classify_variety(
    variety: dict[str, Any],
    banks_by_state: dict[str, list[dict[str, Any]]],
    strong_threshold: float = STRONG_TOLERANCE,
) -> dict[str, Any]:
    """Classify one variety as conserve, multiply or prioritize."""
    state = str(variety.get("origin_state") or "").strip()
    key = _state_key(state)
    banks = banks_by_state.get(key, []) if key else []
    stress, tolerance = _max_tolerance(variety)
    confidence = get_confidence_label(variety)
    sources = get_evidence_sources(variety)

    reasons: list[str] = []
    if tolerance is not None:
        reasons.append(f"Documented {stress} tolerance {tolerance:g}/5")
    if key:
        if banks:
            reasons.append(
                f"{len(banks)} seed bank(s) registered in {state}: "
                + ", ".join(_bank_names(banks))
            )
        else:
            reasons.append(f"No seed bank registered in {state} in this catalogue")
    else:
        reasons.append("Origin state missing from the accession record")

    strong = tolerance is not None and tolerance >= strong_threshold
    if strong and key and not banks:
        action = "conserve"
    elif strong and key and banks:
        action = "multiply"
    else:
        action = "prioritize"

    if action == "prioritize":
        if strong:
            reasons.append(
                "Climate-adaptive traits documented but origin state is missing; "
                "confirm provenance before a conservation decision"
            )
        elif tolerance is not None:
            reasons.append(
                f"Tolerance {tolerance:g}/5 is below the strong-adaptation threshold "
                f"({strong_threshold:g}); verify with site-level trials"
            )
        else:
            reasons.append(
                "No stress tolerance documented; characterize before a conservation decision"
            )

    adaptation_points = round(min(tolerance or 0.0, 5.0) / 5.0 * 50)
    if not key:
        coverage_points = 15
    elif banks:
        coverage_points = 0
    else:
        coverage_points = 30
    score = adaptation_points + coverage_points + CONFIDENCE_POINTS.get(confidence or "", 0)

    return {
        "variety_id": variety.get("id"),
        "name": str(variety.get("name") or "Unknown variety"),
        "crop_type": variety.get("crop_type"),
        "origin_state": state or None,
        "origin_district": variety.get("origin_district"),
        "variety_class": get_variety_class(variety)[0],
        "data_confidence": confidence,
        "action": action,
        "priority_score": score,
        "max_tolerance": tolerance,
        "max_tolerance_stress": stress,
        "tolerance_profile": get_all_stress_tolerances(variety),
        "banks_in_state": len(banks),
        "bank_names": _bank_names(banks),
        "reasons": reasons,
        "source_reference": sources[0] if sources else None,
    }


def _coverage_rows(
    varieties: list[dict[str, Any]],
    banks_by_state: dict[str, list[dict[str, Any]]],
    strong_threshold: float,
) -> list[dict[str, Any]]:
    rows: dict[str, dict[str, Any]] = {}

    def row_for(key: str, label: Any) -> dict[str, Any]:
        return rows.setdefault(
            key,
            {
                "state": str(label or key),
                "seed_banks": 0,
                "bank_names": [],
                "catalogue_varieties": 0,
                "strong_tolerance_varieties": 0,
                "coverage_gap": False,
            },
        )

    for variety in varieties:
        key = _state_key(variety.get("origin_state"))
        if not key:
            continue
        row = row_for(key, variety.get("origin_state"))
        row["catalogue_varieties"] += 1
        _, tolerance = _max_tolerance(variety)
        if tolerance is not None and tolerance >= strong_threshold:
            row["strong_tolerance_varieties"] += 1

    for key, banks in banks_by_state.items():
        row = row_for(key, banks[0].get("state") if banks else key)
        row["seed_banks"] = len(banks)
        row["bank_names"] = _bank_names(banks)

    for row in rows.values():
        row["coverage_gap"] = row["seed_banks"] == 0 and row["catalogue_varieties"] > 0

    return sorted(
        rows.values(),
        key=lambda r: (not r["coverage_gap"], -r["catalogue_varieties"], r["state"]),
    )


def _insights(
    items: list[dict[str, Any]],
    coverage_rows: list[dict[str, Any]],
) -> dict[str, Any]:
    """Catalogue-wide aggregates for the interactive charts on /seed-banks."""
    crops: dict[str, dict[str, Any]] = {}
    bands = [
        {"band": f"{lo}-{hi}", "conserve": 0, "multiply": 0, "prioritize": 0}
        for lo, hi in SCORE_BANDS
    ]
    stress_counts: dict[str, int] = {}
    confidence = {"high": 0, "medium": 0, "low": 0, "unspecified": 0}

    for item in items:
        crop = str(item.get("crop_type") or "").strip()
        if crop:
            row = crops.setdefault(
                crop.lower(),
                {"crop": crop, "conserve": 0, "multiply": 0, "prioritize": 0},
            )
            row[item["action"]] += 1

        for band, (low, high) in zip(bands, SCORE_BANDS):
            if low <= item["priority_score"] <= high:
                band[item["action"]] += 1
                break

        stress = item.get("max_tolerance_stress")
        if stress:
            stress_counts[stress] = stress_counts.get(stress, 0) + 1

        label = str(item.get("data_confidence") or "").lower()
        confidence[label if label in ("high", "medium", "low") else "unspecified"] += 1

    crop_rows = sorted(
        crops.values(),
        key=lambda r: -(r["conserve"] + r["multiply"] + r["prioritize"]),
    )
    top, rest = crop_rows[:8], crop_rows[8:]
    if rest:
        other = {"crop": "Other", "conserve": 0, "multiply": 0, "prioritize": 0}
        for row in rest:
            for key in ("conserve", "multiply", "prioritize"):
                other[key] += row[key]
        top.append(other)

    gap_rows = [row for row in coverage_rows if row["coverage_gap"]]
    return {
        "action_by_crop": top,
        "score_bands": bands,
        "strongest_stress": [
            {"stress": stress, "varieties": count}
            for stress, count in sorted(stress_counts.items(), key=lambda kv: -kv[1])
        ],
        "confidence_mix": confidence,
        "coverage_gap_states": len(gap_rows),
        "coverage_gap_varieties": sum(r["catalogue_varieties"] for r in gap_rows),
    }


def build_conservation_report(
    varieties: list[dict[str, Any]],
    banks: list[dict[str, Any]],
    *,
    action: str | None = None,
    state: str | None = None,
    crop_type: str | None = None,
    limit: int = 50,
    strong_threshold: float = STRONG_TOLERANCE,
) -> dict[str, Any]:
    """Build the full conservation-priority payload from catalogue rows."""
    banks_by_state = _bank_index(banks)

    counts = {"conserve": 0, "multiply": 0, "prioritize": 0, "unsupported": 0}
    items: list[dict[str, Any]] = []
    for variety in varieties:
        _, tolerance = _max_tolerance(variety)
        has_state = bool(_state_key(variety.get("origin_state")))
        if tolerance is None and not has_state:
            counts["unsupported"] += 1
            continue
        item = classify_variety(variety, banks_by_state, strong_threshold)
        counts[item["action"]] += 1
        items.append(item)

    filtered = items
    if action:
        wanted = action.strip().lower()
        filtered = [item for item in filtered if item["action"] == wanted]
    if state:
        state_needle = _state_key(state)
        filtered = [
            item for item in filtered if state_needle in _state_key(item.get("origin_state"))
        ]
    if crop_type:
        crop_needle = crop_type.strip().lower()
        filtered = [
            item
            for item in filtered
            if str(item.get("crop_type") or "").strip().lower() == crop_needle
        ]

    filtered = sorted(
        filtered,
        key=lambda item: (-item["priority_score"], -(item["max_tolerance"] or 0), item["name"]),
    )

    variety_states = {_state_key(v.get("origin_state")) for v in varieties} - {""}
    summary = {
        "total_seed_banks": len(banks),
        "states_with_seed_bank": len(banks_by_state),
        "total_varieties": len(varieties),
        "states_with_varieties": len(variety_states),
        "conserve": counts["conserve"],
        "multiply": counts["multiply"],
        "prioritize": counts["prioritize"],
        "unsupported": counts["unsupported"],
        "strong_tolerance_threshold": strong_threshold,
    }

    coverage_rows = _coverage_rows(varieties, banks_by_state, strong_threshold)

    return {
        "summary": summary,
        "insights": _insights(items, coverage_rows),
        "state_coverage": coverage_rows,
        "priorities": filtered[: max(1, limit)],
        "total_priorities": len(filtered),
        "notes": NOTES,
    }