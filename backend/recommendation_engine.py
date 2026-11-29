"""Recommendation engine for mapping India's traditional seed varieties to climate-stressed regions.

Scoring is deliberately conservative: a variety is only recommended when it clears
an evidence threshold, its documented stress tolerance matches the region, and the
crop is actually part of the region's cropping pattern. Otherwise the engine
abstains instead of guessing.
"""

from __future__ import annotations

import math
import re
from functools import lru_cache
from typing import Any

STRESS_TYPES = ("drought", "flood", "salinity", "heat", "cold")

MIN_RECOMMENDATION_SCORE = 55.0

SOIL_FAMILIES: dict[str, set[str]] = {
    "alluvial": {"alluvial", "loam", "loamy", "silty", "silt", "sandy loam", "clay loam"},
    "black": {"black", "vertisol", "regur", "cotton soil", "clay", "heavy clay"},
    "red": {"red", "red loam", "red sandy", "alfisol"},
    "laterite": {"laterite", "lateritic", "acidic"},
    "sandy": {"sandy", "arid", "desert", "sandy loam"},
    "saline": {"saline", "alkaline", "sodic", "coastal", "marshy", "brackish"},
    "mountain": {"mountain", "hill", "forest", "terrace", "sub-montane"},
}

CONFIDENCE_SCORES: dict[str, float] = {
    "high": 10.0,
    "medium": 6.0,
    "moderate": 6.0,
    "low": 3.0,
}

# Canonical crop groups. Cereals are intentionally kept separate (rice != wheat)
# so that a region growing paddy is never matched with a wheat variety.
CROP_GROUPS: dict[str, set[str]] = {
    "rice": {"rice", "paddy"},
    "wheat": {"wheat"},
    "maize": {"maize", "corn"},
    "millet": {
        "millet", "pearl millet", "bajra", "finger millet", "ragi", "sorghum",
        "jowar", "kodo millet", "little millet", "barnyard millet",
        "foxtail millet", "proso millet",
    },
    "pulses": {
        "pulse", "chickpea", "pigeonpea", "arhar", "tur", "black gram", "urad",
        "uradbean", "green gram", "mungbean", "mung", "moong", "cowpea", "lobia",
        "lentil", "masur", "moth bean", "cluster bean", "guar", "horse gram",
        "peas", "kidney bean", "gram",
    },
    "oilseeds": {
        "oilseed", "mustard", "rapeseed", "sesame", "linseed", "flaxseed",
        "groundnut", "sunflower", "soybean", "niger", "castor",
    },
    "potato": {"potato"},
    "cotton": {"cotton"},
    "sugarcane": {"sugarcane"},
    "barley": {"barley"},
    "buckwheat": {"buckwheat"},
    "vegetables": {"vegetable", "chilli", "onion", "tomato"},
    "coconut": {"coconut"},
    "jute": {"jute"},
    "saffron": {"saffron"},
    "fruits": {"banana", "mango", "fruit"},
}

GENERIC_CROP_TERMS = {"millet", "pulse", "oilseed", "vegetable", "fruit", "gram"}

STATE_ZONES: dict[str, str] = {
    "punjab": "north", "haryana": "north", "delhi": "north", "chandigarh": "north",
    "himachal pradesh": "north", "jammu and kashmir": "north", "ladakh": "north",
    "uttarakhand": "north", "uttar pradesh": "north",
    "rajasthan": "west", "gujarat": "west",
    "madhya pradesh": "central", "chhattisgarh": "central",
    "bihar": "east", "jharkhand": "east", "west bengal": "east", "odisha": "east",
    "assam": "northeast", "meghalaya": "northeast", "manipur": "northeast",
    "mizoram": "northeast", "nagaland": "northeast", "tripura": "northeast",
    "sikkim": "northeast", "arunachal pradesh": "northeast",
    "kerala": "south", "tamil nadu": "south", "karnataka": "south",
    "andhra pradesh": "south", "telangana": "south", "goa": "south",
    "puducherry": "south",
}

TRADITIONAL_CATEGORIES = {"landrace", "land race", "farmer variety", "wild relative", "traditional"}
RELEASED_CATEGORIES = {"released cultivar", "released variety", "improved variety", "hybrid"}

# Provisional classification for records stored before the category migration.
# Every name below is documented with an institutional breeding/release reference
# in its source_reference field; none is documented as a farmer-conserved landrace.
PROVISIONAL_RELEASED_NAMES = {
    "aathira", "c-306", "co-9", "cs-56", "dhbh-87", "gpu-67",
    "gujarat bajra hybrid-1", "gujarat mustard-3", "hd-2967", "hhb-67 improved",
    "ipm-02-14", "jalpriya", "jts-8", "kalinga iii", "kiran", "krl-210", "lok-1",
    "lunishree", "meha", "pkv-nt-11", "pant lobia-4", "pratap urd-1", "pusa vishal",
    "raj-3765", "sahbhagi dhan", "shalimar rice-1", "swarna-sub1", "vl gehun 907",
    "vl mandua 352",
}

_ALL_CROP_PHRASES = sorted(
    {phrase for members in CROP_GROUPS.values() for phrase in members},
    key=len,
    reverse=True,
)


def normalize_str_list(value: Any) -> list[str]:
    """Normalize a string, comma-separated string, or list into lowercase trimmed strings."""
    if value is None:
        return []
    if isinstance(value, str):
        return list(_normalize_split_cached(value))
    if isinstance(value, (list, tuple, set)):
        return list(
            _normalize_items_cached(
                tuple(str(item) if item is not None else None for item in value)
            )
        )
    text = str(value).strip().lower()
    return [text] if text else []


@lru_cache(maxsize=8192)
def _normalize_split_cached(value: str) -> tuple[str, ...]:
    return tuple(item for item in (part.strip().lower() for part in value.split(",")) if item)


@lru_cache(maxsize=8192)
def _normalize_items_cached(items: tuple[str | None, ...]) -> tuple[str, ...]:
    result: list[str] = []
    for item in items:
        if item is None:
            continue
        text = item.strip().lower()
        if text:
            result.append(text)
    return tuple(result)


@lru_cache(maxsize=8192)
def _normalize_geo_name(value: Any) -> str:
    text = str(value or "").lower().replace("&", " and ")
    text = re.sub(r"[^a-z ]+", " ", text)
    return " ".join(text.split())


def _state_zone(state: str) -> str | None:
    return STATE_ZONES.get(_normalize_geo_name(state))


def get_stress_tolerance(variety: dict[str, Any], stress_type: str) -> float | None:
    """Extract a 1-5 tolerance score for a given stress type from a variety record."""
    stress_key = stress_type.strip().lower()
    if not stress_key:
        return None

    flat_candidates = [
        f"{stress_key}_tolerance",
        f"{stress_key}_resistance",
        stress_key,
    ]
    for col in flat_candidates:
        val = variety.get(col)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return max(0.0, min(5.0, float(val)))

    tolerances = variety.get("stress_tolerances") or variety.get("tolerances") or {}
    if isinstance(tolerances, dict):
        for k, val in tolerances.items():
            if str(k).strip().lower() == stress_key and isinstance(val, (int, float)) and not isinstance(val, bool):
                return max(0.0, min(5.0, float(val)))

    return None


def get_all_stress_tolerances(variety: dict[str, Any]) -> dict[str, float]:
    """Return a mapping of known stress types to tolerance scores present on the variety."""
    result: dict[str, float] = {}
    for stress in STRESS_TYPES:
        val = get_stress_tolerance(variety, stress)
        if val is not None:
            result[stress] = val
    return result


def get_confidence_label(variety: dict[str, Any]) -> str | None:
    """Extract normalized data confidence label ('high', 'medium', 'low') if present."""
    raw = (
        variety.get("data_confidence")
        or variety.get("confidence_level")
        or variety.get("confidence")
    )
    if raw is None:
        return None
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        num = float(raw)
        if num > 1.0:
            num = num / 100.0
        if num >= 0.75:
            return "high"
        if num >= 0.45:
            return "medium"
        return "low"
    label = str(raw).strip().lower()
    if label in ("high", "medium", "moderate", "low"):
        return "medium" if label == "moderate" else label
    return None


def get_evidence_sources(variety: dict[str, Any]) -> list[str]:
    """Extract evidence sources as a list of non-empty strings."""
    raw = (
        variety.get("evidence_sources")
        or variety.get("source_reference")
        or variety.get("source_references")
        or variety.get("sources")
        or variety.get("references")
    )
    if raw is None:
        return []
    if isinstance(raw, str):
        return list(_split_evidence_str(raw))
    if isinstance(raw, (list, tuple, set)):
        return list(_evidence_items_cached(tuple(str(item) for item in raw if item is not None)))
    text = str(raw).strip()
    return [text] if text else []


@lru_cache(maxsize=4096)
def _split_evidence_str(raw: str) -> tuple[str, ...]:
    if ";" in raw:
        return tuple(s.strip() for s in raw.split(";") if s.strip())
    if "\n" in raw:
        return tuple(s.strip() for s in raw.splitlines() if s.strip())
    return (raw.strip(),) if raw.strip() else ()


@lru_cache(maxsize=1024)
def _evidence_items_cached(items: tuple[str, ...]) -> tuple[str, ...]:
    return tuple(s for s in (item.strip() for item in items) if s)


def get_variety_class(variety: dict[str, Any]) -> tuple[str, str]:
    """Return (class_label, note) separating traditional material from released cultivars."""
    raw = str(variety.get("category") or "").strip().lower()
    name = str(variety.get("name") or "").strip().lower()

    if raw in RELEASED_CATEGORIES:
        return "Released", "Recorded as a released or improved cultivar."
    if name in PROVISIONAL_RELEASED_NAMES:
        return (
            "Released",
            "Provisional: institutional release-catalog name; not documented as a landrace. "
            "Separated per PS 1803 pending curator sign-off.",
        )
    if raw in TRADITIONAL_CATEGORIES:
        return "Traditional", "Recorded as traditional/landrace material."
    if name in {"kalanamak", "navara", "pokkali", "getu"}:
        return "Traditional", "Documented landrace."
    return "Unclassified", "Conservation category is not documented; flagged for review."


def _extract_soils(record: dict[str, Any]) -> list[str]:
    return normalize_str_list(
        record.get("suitable_soils")
        or record.get("soil_type_preference")
        or record.get("soil_types")
        or record.get("soil_type")
        or record.get("dominant_soil")
    )


def _extract_seasons(record: dict[str, Any]) -> list[str]:
    return normalize_str_list(
        record.get("growing_seasons")
        or record.get("seasons")
        or record.get("season")
        or record.get("primary_season")
    )


def _clean_crop_text(value: Any) -> str:
    if isinstance(value, (list, tuple, set)):
        text = " ".join(str(item) for item in value if item is not None)
    else:
        text = str(value or "")
    return " " + re.sub(r"[^a-z0-9]+", " ", text.lower()) + " "


def _crop_phrases(text: str) -> set[str]:
    """Return canonical crop phrases found in a text, matching longest phrases first."""
    found: set[str] = set()
    for phrase in _ALL_CROP_PHRASES:
        needle = f" {phrase} "
        if needle in text:
            found.add(phrase)
            text = text.replace(needle, "  ")
    aliases = {
        "paddy": "rice", "bajra": "pearl millet", "ragi": "finger millet",
        "jowar": "sorghum", "urad": "black gram", "uradbean": "black gram",
        "mungbean": "green gram", "mung": "green gram", "moong": "green gram",
        "lobia": "cowpea", "masur": "lentil", "arhar": "pigeonpea", "tur": "pigeonpea",
        "flaxseed": "linseed", "corn": "maize", "guar": "cluster bean",
    }
    return {aliases.get(token, token) for token in found}


def _crop_groups(phrases: set[str]) -> set[str]:
    return set(_crop_groups_cached(frozenset(phrases)))


def _variety_crop_phrases(variety: dict[str, Any]) -> set[str]:
    return set(
        _variety_phrases_cached(
            (
                str(variety.get("crop_type") or ""),
                str(variety.get("name") or ""),
                str(variety.get("description") or ""),
            )
        )
    )


@lru_cache(maxsize=8192)
def _variety_phrases_cached(payload: tuple[str, str, str]) -> frozenset[str]:
    return frozenset(_crop_phrases(_clean_crop_text(" ".join(payload))))


def _region_crop_phrases(region: dict[str, Any]) -> set[str]:
    raw = region.get("current_crops")
    if isinstance(raw, (list, tuple, set)):
        text = " ".join(str(item) for item in raw if item is not None)
    else:
        text = str(raw or "")
    return set(_region_phrases_cached(text))


@lru_cache(maxsize=4096)
def _region_phrases_cached(crops: str) -> frozenset[str]:
    return frozenset(_crop_phrases(_clean_crop_text(crops)))


@lru_cache(maxsize=4096)
def _crop_groups_cached(phrases: frozenset[str]) -> frozenset[str]:
    groups = set()
    for group, members in CROP_GROUPS.items():
        if phrases & members:
            groups.add(group)
    return frozenset(groups)


def _score_region_crop_fit(variety: dict[str, Any], region: dict[str, Any]) -> tuple[float, str, str]:
    """Score whether the variety's crop is part of the region's cropping pattern (25 points)."""
    region_crops = normalize_str_list(region.get("current_crops"))
    if not region_crops:
        return 8.0, "incomplete", "Target region cropping pattern is not documented."

    variety_phrases = _variety_crop_phrases(variety)
    region_phrases = _region_crop_phrases(region)

    if variety_phrases and region_phrases and variety_phrases & region_phrases:
        shared = ", ".join(sorted(variety_phrases & region_phrases))
        return 25.0, "exact", f"Crop is part of the region's cropping pattern ({shared})."

    variety_groups = _crop_groups(variety_phrases)
    region_groups = _crop_groups(region_phrases)
    if variety_groups and region_groups and variety_groups & region_groups:
        shared = ", ".join(sorted(variety_groups & region_groups))
        return 12.0, "partial", f"Related crop group present in the region ({shared}); exact crop unverified."

    if not variety_groups:
        return 6.0, "unknown", "Variety crop identity could not be established."

    return 0.0, "mismatch", "Crop is not part of the region's reported cropping pattern."


def region_supports_variety_crop(variety: dict[str, Any], region: dict[str, Any]) -> bool:
    """True when the crop plausibly belongs in the region's cropping pattern."""
    return _score_region_crop_fit(variety, region)[1] != "mismatch"


def _score_origin_adaptation(variety: dict[str, Any], region: dict[str, Any]) -> tuple[float, str, str]:
    """Score origin/agro-zone proximity between the variety and target region (5 points)."""
    v_state = _normalize_geo_name(
        variety.get("origin_state") or variety.get("state") or variety.get("states")
    )
    r_state = _normalize_geo_name(region.get("state"))
    if not v_state or not r_state:
        return 2.5, "unknown", "Origin or target state is not documented."

    if v_state == r_state:
        return 5.0, "same-state", "Origin state matches the target region."
    v_zone, r_zone = _state_zone(v_state), _state_zone(r_state)
    if v_zone and v_zone == r_zone:
        return 3.5, "same-zone", "Origin and target share an agro-climatic zone."
    return 1.5, "different-zone", "Cross-zone adaptation is unverified for this material."


def _score_soil_compatibility(variety: dict[str, Any], region: dict[str, Any]) -> tuple[float, str]:
    """Score soil compatibility out of 20.0 points."""
    variety_soils = _extract_soils(variety)
    region_soils = _extract_soils(region)

    if not variety_soils or not region_soils:
        return 10.0, "incomplete"

    if any(s in ("all", "any", "adaptable", "wide") for s in variety_soils):
        return 16.0, "broad"

    for vs in variety_soils:
        for rs in region_soils:
            if vs == rs or vs in rs or rs in vs:
                return 20.0, "exact"

    v_tokens: set[str] = set()
    for vs in variety_soils:
        v_tokens.update(_soil_family_tokens(vs))
    r_tokens: set[str] = set()
    for rs in region_soils:
        r_tokens.update(_soil_family_tokens(rs))

    if v_tokens & r_tokens:
        return 14.0, "partial"

    return 0.0, "mismatch"


def _soil_family_tokens(soil: str) -> set[str]:
    return set(_soil_family_tokens_cached(soil))


@lru_cache(maxsize=2048)
def _soil_family_tokens_cached(soil: str) -> frozenset[str]:
    tokens = {soil}
    for family, members in SOIL_FAMILIES.items():
        if soil == family or soil in members or any(m in soil for m in members):
            tokens.add(family)
            tokens.update(members)
    return frozenset(tokens)


def _score_season_match(variety: dict[str, Any], region: dict[str, Any]) -> tuple[float, str]:
    """Score season compatibility out of 10.0 points."""
    variety_seasons = _extract_seasons(variety)
    region_seasons = _extract_seasons(region)

    if not variety_seasons or not region_seasons:
        return 5.0, "incomplete"

    if any(s in ("all", "any", "year-round", "perennial") for s in variety_seasons):
        return 10.0, "exact"

    for vs in variety_seasons:
        for rs in region_seasons:
            if vs == rs or vs in rs or rs in vs:
                return 10.0, "exact"

    return 0.0, "mismatch"


def _score_evidence(variety: dict[str, Any], primary_tolerance: float | None) -> tuple[float, int, str | None]:
    """Score evidence strength out of 10, gated on citations and stress evidence."""
    label = get_confidence_label(variety)
    sources = get_evidence_sources(variety)
    score = CONFIDENCE_SCORES.get(label or "", 0.0)

    if not sources:
        score = min(score, 3.0)
    if primary_tolerance is None:
        score = min(score, 2.0)
    return round(score, 2), len(sources), label


def calculate_score_breakdown(variety: dict[str, Any], region: dict[str, Any]) -> dict[str, Any]:
    """Compute detailed component scores summing to 0-100."""
    # 1. Primary stress match (30%)
    primary_stress = (region.get("primary_stress") or "").strip().lower()
    primary_tol = get_stress_tolerance(variety, primary_stress) if primary_stress else None
    primary_score = (primary_tol / 5.0) * 30.0 if primary_tol is not None else 0.0

    # 2. Secondary stress matches (12%)
    secondary_stresses = [
        s for s in normalize_str_list(region.get("secondary_stresses") or region.get("secondary_stress"))
        if s != primary_stress
    ]
    secondary_details: dict[str, float | None] = {}
    if secondary_stresses:
        tol_ratios: list[float] = []
        for stress in secondary_stresses:
            tol = get_stress_tolerance(variety, stress)
            secondary_details[stress] = tol
            tol_ratios.append((tol / 5.0) if tol is not None else 0.0)
        secondary_score = (sum(tol_ratios) / len(tol_ratios)) * 12.0
    else:
        other_tols = [
            val for key, val in get_all_stress_tolerances(variety).items()
            if key != primary_stress
        ]
        secondary_score = ((sum(other_tols) / len(other_tols)) / 5.0) * 12.0 if other_tols else 6.0

    # 3. Soil compatibility (13%)
    soil_score_raw, soil_status = _score_soil_compatibility(variety, region)
    soil_score = soil_score_raw * (13.0 / 20.0)

    # 4. Season match (5%)
    season_score_raw, season_status = _score_season_match(variety, region)
    season_score = season_score_raw * 0.5

    # 5. Regional crop suitability (25%)
    crop_score, crop_status, crop_note = _score_region_crop_fit(variety, region)

    # 6. Origin / agro-zone adaptation (5%)
    origin_score, origin_status, origin_note = _score_origin_adaptation(variety, region)

    # 7. Evidence strength (10%)
    evidence_score, source_count, confidence_label = _score_evidence(variety, primary_tol)

    total = round(
        max(
            0.0,
            min(
                100.0,
                primary_score + secondary_score + soil_score + season_score
                + crop_score + origin_score + evidence_score,
            ),
        ),
        2,
    )

    return {
        "total": total,
        "primary_stress": round(primary_score, 2),
        "primary_stress_type": primary_stress or None,
        "primary_stress_tolerance": primary_tol,
        "secondary_stresses": round(secondary_score, 2),
        "secondary_stress_tolerances": secondary_details,
        "soil_compatibility": round(soil_score, 2),
        "soil_status": soil_status,
        "season_match": round(season_score, 2),
        "season_status": season_status,
        "region_crop_fit": round(crop_score, 2),
        "region_crop_status": crop_status,
        "region_crop_note": crop_note,
        "origin_adaptation": round(origin_score, 2),
        "origin_status": origin_status,
        "origin_note": origin_note,
        "evidence_points": round(evidence_score, 2),
        "evidence_source_count": source_count,
        "confidence_label": confidence_label,
    }


def is_eligible_match(variety: dict[str, Any], region: dict[str, Any], breakdown: dict[str, Any]) -> bool:
    """Eligibility gate: documented stress evidence and a plausible regional crop fit."""
    if breakdown["primary_stress_tolerance"] is None:
        return False
    return region_supports_variety_crop(variety, region)


def count_qualifying_matches(
    varieties: list[dict[str, Any]],
    region: dict[str, Any],
    min_score: float = MIN_RECOMMENDATION_SCORE,
) -> int:
    count = 0
    for variety in varieties:
        breakdown = calculate_score_breakdown(variety, region)
        if (
            breakdown["total"] >= min_score
            and breakdown["primary_stress_tolerance"] is not None
            and breakdown["region_crop_status"] != "mismatch"
        ):
            count += 1
    return count


def _variety_profile(variety: dict[str, Any]) -> dict[str, Any]:
    tolerances = {
        stress: get_stress_tolerance(variety, stress) for stress in STRESS_TYPES
    }
    soils = _extract_soils(variety)
    soil_tokens: set[str] = set()
    for soil in soils:
        soil_tokens.update(_soil_family_tokens(soil))
    phrases = _variety_crop_phrases(variety)
    return {
        "tolerances": tolerances,
        "present": [s for s, val in tolerances.items() if val is not None],
        "soils": soils,
        "soil_tokens": soil_tokens,
        "seasons": _extract_seasons(variety),
        "crop_phrases": phrases,
        "crop_groups": _crop_groups(phrases),
        "origin_state": _normalize_geo_name(
            variety.get("origin_state") or variety.get("state") or variety.get("states")
        ),
        "confidence": get_confidence_label(variety),
        "source_count": len(get_evidence_sources(variety)),
    }


def _region_profile(region: dict[str, Any]) -> dict[str, Any]:
    primary = (region.get("primary_stress") or "").strip().lower()
    secondary = [
        s
        for s in normalize_str_list(
            region.get("secondary_stresses") or region.get("secondary_stress")
        )
        if s != primary
    ]
    soils = _extract_soils(region)
    soil_tokens: set[str] = set()
    for soil in soils:
        soil_tokens.update(_soil_family_tokens(soil))
    phrases = _region_crop_phrases(region)
    return {
        "primary": primary,
        "secondary": secondary,
        "soils": soils,
        "soil_tokens": soil_tokens,
        "seasons": _extract_seasons(region),
        "crop_phrases": phrases,
        "crop_groups": _crop_groups(phrases),
        "has_crops": bool(normalize_str_list(region.get("current_crops"))),
        "state": _normalize_geo_name(region.get("state")),
    }


def score_pair_core(vp: dict[str, Any], rp: dict[str, Any]) -> tuple[float, float | None, str]:
    """Fast equivalent of calculate_score_breakdown for bulk counting.

    Returns (total, primary_tolerance, crop_status). Must stay numerically equal to
    calculate_score_breakdown; backend/tests covers the parity.
    """
    primary = rp["primary"]
    primary_tol = vp["tolerances"].get(primary) if primary else None
    primary_score = (primary_tol / 5.0) * 30.0 if primary_tol is not None else 0.0

    secondary = rp["secondary"]
    if secondary:
        ratios = [
            ((vp["tolerances"].get(stress) or 0.0) / 5.0) for stress in secondary
        ]
        secondary_score = (sum(ratios) / len(ratios)) * 12.0
    else:
        others = [val for key, val in vp["tolerances"].items() if val is not None and key != primary]
        secondary_score = ((sum(others) / len(others)) / 5.0) * 12.0 if others else 6.0

    v_soils, r_soils = vp["soils"], rp["soils"]
    if not v_soils or not r_soils:
        soil_raw = 10.0
    elif any(s in ("all", "any", "adaptable", "wide") for s in v_soils):
        soil_raw = 16.0
    else:
        soil_raw = 0.0
        for vs in v_soils:
            for rs in r_soils:
                if vs == rs or vs in rs or rs in vs:
                    soil_raw = 20.0
                    break
            if soil_raw:
                break
        if not soil_raw and vp["soil_tokens"] & rp["soil_tokens"]:
            soil_raw = 14.0
    soil_score = soil_raw * (13.0 / 20.0)

    v_seasons, r_seasons = vp["seasons"], rp["seasons"]
    if not v_seasons or not r_seasons:
        season_raw = 5.0
    elif any(s in ("all", "any", "year-round", "perennial") for s in v_seasons):
        season_raw = 10.0
    else:
        season_raw = 0.0
        for vs in v_seasons:
            if any(vs == rs or vs in rs or rs in vs for rs in r_seasons):
                season_raw = 10.0
                break
    season_score = season_raw * 0.5

    if not rp["has_crops"]:
        crop_score, crop_status = 8.0, "incomplete"
    elif vp["crop_phrases"] & rp["crop_phrases"]:
        crop_score, crop_status = 25.0, "exact"
    elif vp["crop_groups"] & rp["crop_groups"]:
        crop_score, crop_status = 12.0, "partial"
    elif not vp["crop_groups"]:
        crop_score, crop_status = 6.0, "unknown"
    else:
        crop_score, crop_status = 0.0, "mismatch"

    v_state, r_state = vp["origin_state"], rp["state"]
    if not v_state or not r_state:
        origin_score = 2.5
    elif v_state == r_state:
        origin_score = 5.0
    elif _state_zone(v_state) and _state_zone(v_state) == _state_zone(r_state):
        origin_score = 3.5
    else:
        origin_score = 1.5

    label = vp["confidence"]
    evidence_score = CONFIDENCE_SCORES.get(label or "", 0.0)
    if not vp["source_count"]:
        evidence_score = min(evidence_score, 3.0)
    if primary_tol is None:
        evidence_score = min(evidence_score, 2.0)
    evidence_score = round(evidence_score, 2)

    total = round(
        max(
            0.0,
            min(
                100.0,
                primary_score + secondary_score + soil_score + season_score
                + crop_score + origin_score + evidence_score,
            ),
        ),
        2,
    )
    return total, primary_tol, crop_status


def count_qualifying_matches_fast(
    varieties: list[dict[str, Any]],
    region: dict[str, Any],
    min_score: float = MIN_RECOMMENDATION_SCORE,
    variety_profiles: list[dict[str, Any]] | None = None,
) -> int:
    vps = variety_profiles if variety_profiles is not None else variety_profiles_for(varieties)
    rp = _region_profile(region)
    count = 0
    for vp in vps:
        total, primary_tol, crop_status = score_pair_core(vp, rp)
        if total >= min_score and primary_tol is not None and crop_status != "mismatch":
            count += 1
    return count


def variety_profiles_for(varieties: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [_variety_profile(variety) for variety in varieties]


build_variety_profile = _variety_profile
build_region_profile = _region_profile


def generate_match_reasoning(variety: dict[str, Any], region: dict[str, Any], score: float) -> str:
    """Generate a human-readable explanation of why a variety matches or mismatches a region."""
    breakdown = calculate_score_breakdown(variety, region)
    variety_name = variety.get("name") or "This variety"
    crop_type = variety.get("crop_type")
    region_name = (
        region.get("name")
        or region.get("district")
        or region.get("state")
        or "the target region"
    )

    if score >= 85:
        tier = "Highly suitable"
    elif score >= 70:
        tier = "Suitable"
    elif score >= MIN_RECOMMENDATION_SCORE:
        tier = "Moderately suitable"
    else:
        tier = "Below the evidence threshold"

    parts: list[str] = []
    crop_desc = f" ({crop_type})" if crop_type else ""
    parts.append(f"{tier}: {score:.1f}/100 for {variety_name}{crop_desc} in {region_name}.")

    primary_stress = breakdown["primary_stress_type"]
    primary_tol = breakdown["primary_stress_tolerance"]
    if primary_stress:
        if primary_tol is not None:
            strength = "strong" if primary_tol >= 4 else ("moderate" if primary_tol >= 2.5 else "limited")
            parts.append(
                f"Documented {strength} {primary_stress} tolerance ({primary_tol:g}/5) "
                f"contributes {breakdown['primary_stress']:.1f}/30."
            )
        else:
            parts.append(f"No documented {primary_stress} tolerance, so no stress score is awarded.")
    else:
        parts.append("No primary climate stress was specified, so stress fit cannot be scored.")

    sec_tols: dict[str, float | None] = breakdown["secondary_stress_tolerances"]
    if sec_tols:
        formatted = ", ".join(
            f"{k} ({v:g}/5)" if v is not None else f"{k} (unrated)"
            for k, v in sec_tols.items()
        )
        parts.append(f"Secondary stresses [{formatted}] contribute {breakdown['secondary_stresses']:.1f}/12.")
    else:
        parts.append(f"Multi-stress resilience contributes {breakdown['secondary_stresses']:.1f}/12.")

    parts.append(
        f"{breakdown['region_crop_note']} ({breakdown['region_crop_fit']:.0f}/25 regional crop fit.)"
    )
    parts.append(
        f"{breakdown['origin_note']} ({breakdown['origin_adaptation']:.1f}/5 adaptation.)"
    )

    soil_status = breakdown["soil_status"]
    if soil_status == "exact":
        parts.append("Soil profile matches the region's dominant soil (13/13).")
    elif soil_status == "broad":
        parts.append("Broad soil adaptability fits the target region (10.4/13).")
    elif soil_status == "partial":
        parts.append("Compatible within the same soil family (9.1/13).")
    elif soil_status == "incomplete":
        parts.append("Soil compatibility estimated with missing metadata (6.5/13).")
    else:
        parts.append("Preferred soils differ from the region's soil profile (0/13).")

    season_status = breakdown["season_status"]
    if season_status == "exact":
        parts.append("Growing season aligns with the local cultivation window (5/5).")
    elif season_status == "incomplete":
        parts.append("Season alignment unverified due to missing season data (2.5/5).")
    else:
        parts.append("Growing season does not align with the selected window (0/5).")

    conf_label = breakdown["confidence_label"]
    if conf_label:
        parts.append(
            f"Evidence score {breakdown['evidence_points']:.0f}/10 from {breakdown['evidence_source_count']} cited source(s); "
            f"declared confidence is {conf_label}."
        )
    else:
        parts.append(
            f"Evidence score {breakdown['evidence_points']:.0f}/10; no declared confidence level."
        )

    return " ".join(parts)


def identify_data_gaps(variety: dict[str, Any], region: dict[str, Any]) -> list[str]:
    """Identify missing or uncertain agronomic, climate, and provenance data for a variety-region pair."""
    gaps: list[str] = []
    breakdown = calculate_score_breakdown(variety, region)

    primary_stress = (region.get("primary_stress") or "").strip().lower()
    if not primary_stress:
        gaps.append("Target region is missing a defined primary climate stress.")
    elif breakdown["primary_stress_tolerance"] is None:
        gaps.append(f"Missing {primary_stress} tolerance rating for this variety.")

    secondary_stresses = normalize_str_list(region.get("secondary_stresses") or region.get("secondary_stress"))
    for stress in secondary_stresses:
        if stress != primary_stress and get_stress_tolerance(variety, stress) is None:
            gaps.append(f"Missing secondary stress rating for {stress}.")

    if not normalize_str_list(region.get("current_crops")):
        gaps.append("Target region cropping pattern is not documented.")
    elif breakdown["region_crop_status"] == "partial":
        gaps.append("Exact crop is not listed in the region's cropping pattern (related group only).")
    elif breakdown["region_crop_status"] == "mismatch":
        gaps.append("Crop is not reported in the region's current cropping pattern.")

    if breakdown["origin_status"] == "different-zone":
        gaps.append("No local adaptation trials documented for this origin-to-target pair.")

    if not _extract_soils(variety):
        gaps.append("Variety soil compatibility data is missing.")
    if not _extract_soils(region):
        gaps.append("Target region dominant soil type is unspecified.")

    if not _extract_seasons(variety):
        gaps.append("Variety growing season information is missing.")
    if not _extract_seasons(region):
        gaps.append("Target region cultivation season is unspecified.")

    conf_label = get_confidence_label(variety)
    if conf_label is None:
        gaps.append("Data confidence score is not documented.")
    elif conf_label == "low":
        gaps.append("Low data confidence; field trials or participatory validation recommended.")

    if not get_evidence_sources(variety):
        gaps.append("No primary research or institutional evidence sources cited.")

    if variety.get("yield_potential") is None and variety.get("expected_yield") is None:
        gaps.append("Yield potential under stress conditions is not recorded.")

    if variety.get("maturity_days") is None and variety.get("duration_days") is None:
        gaps.append("Crop maturity duration (days) is not recorded.")

    return gaps


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two coordinates in kilometers."""
    radius_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * radius_km * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _resolve_target_region(
    regions_data: list[dict[str, Any]],
    filters: dict[str, Any],
) -> tuple[dict[str, Any], float | None]:
    """Select the best matching region from regions_data and apply explicit filter overrides."""
    lat = filters.get("latitude")
    lon = filters.get("longitude")
    state = (filters.get("state") or "").strip().lower()
    district = (filters.get("district") or "").strip().lower()
    stress_type = (filters.get("stress_type") or "").strip().lower()
    soil_type = (filters.get("soil_type") or "").strip().lower()
    season = (filters.get("season") or "").strip().lower()

    matched_region: dict[str, Any] | None = None
    distance_km: float | None = None

    candidates = regions_data or []

    if state:
        state_matches = [
            r for r in candidates
            if str(r.get("state") or "").strip().lower() == state
        ]
        if state_matches:
            candidates = state_matches

    if district:
        district_matches = [
            r for r in candidates
            if district in str(r.get("district") or r.get("name") or "").strip().lower()
        ]
        if district_matches:
            candidates = district_matches

    if lat is not None and lon is not None and candidates:
        best_dist: float | None = None
        for r in candidates:
            r_lat = r.get("latitude")
            r_lon = r.get("longitude")
            if isinstance(r_lat, (int, float)) and isinstance(r_lon, (int, float)):
                dist = _haversine_km(float(lat), float(lon), float(r_lat), float(r_lon))
                if best_dist is None or dist < best_dist:
                    best_dist = dist
                    matched_region = r
        distance_km = round(best_dist, 2) if best_dist is not None else None

    if matched_region is None and candidates:
        if stress_type:
            stress_matches = [
                r for r in candidates
                if str(r.get("primary_stress") or "").strip().lower() == stress_type
                or stress_type in normalize_str_list(r.get("secondary_stresses"))
            ]
            if stress_matches:
                candidates = stress_matches

        if state or district or stress_type:
            matched_region = max(
                candidates,
                key=lambda r: float(r.get("vulnerability_score") or r.get("vulnerability_index") or 0),
            )

    target_region: dict[str, Any] = dict(matched_region) if matched_region else {}

    if state and not target_region.get("state"):
        target_region["state"] = filters["state"]
    if district and not target_region.get("district"):
        target_region["district"] = filters["district"]
    if lat is not None and target_region.get("latitude") is None:
        target_region["latitude"] = lat
    if lon is not None and target_region.get("longitude") is None:
        target_region["longitude"] = lon
    if stress_type:
        existing_primary = (target_region.get("primary_stress") or "").strip().lower()
        if existing_primary and existing_primary != stress_type:
            existing_sec = normalize_str_list(target_region.get("secondary_stresses"))
            if existing_primary not in existing_sec:
                existing_sec.append(existing_primary)
            target_region["secondary_stresses"] = existing_sec
        target_region["primary_stress"] = stress_type
    if soil_type:
        target_region["soil_types"] = [soil_type]
    if season:
        target_region["seasons"] = [season]

    if not target_region.get("name"):
        label_parts = [p for p in (target_region.get("district"), target_region.get("state")) if p]
        target_region["name"] = ", ".join(label_parts) if label_parts else "Selected Climate Profile"

    return target_region, distance_km


def get_recommendations(
    regions_data: list[dict[str, Any]],
    varieties_data: list[dict[str, Any]],
    filters: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Rank seed varieties for a target region/stress profile, abstaining when evidence is thin."""
    active_filters = filters or {}
    limit = int(active_filters.get("limit") or 10)
    crop_type_filter = (active_filters.get("crop_type") or "").strip().lower()
    variety_class_filter = (active_filters.get("variety_class") or "").strip().lower()

    target_region, distance_km = _resolve_target_region(regions_data, active_filters)
    primary_stress = (target_region.get("primary_stress") or "").strip().lower()

    status = "ok"
    abstain_reason: str | None = None

    if not primary_stress:
        status = "insufficient_evidence"
        abstain_reason = (
            "No climate-stress profile is available for this location. Provide a state, "
            "district, coordinates, or a primary stress before requesting recommendations."
        )

    scored_items: list[dict[str, Any]] = []
    candidates: list[tuple[float, float, int, dict[str, Any]]] = []
    evaluated: list[tuple[float, float | None, str, dict[str, Any]]] = []
    if status == "ok":
        confidence_rank = {"high": 3, "medium": 2, "low": 1}
        region_profile = _region_profile(target_region)
        for variety in varieties_data:
            if (
                variety_class_filter
                and get_variety_class(variety)[0].lower() != variety_class_filter
            ):
                continue
            if crop_type_filter:
                v_crop = str(variety.get("crop_type") or "").strip().lower()
                if v_crop != crop_type_filter:
                    continue
            total, primary_tol, crop_status = score_pair_core(
                _variety_profile(variety), region_profile
            )
            evaluated.append((total, primary_tol, crop_status, variety))
            if total < MIN_RECOMMENDATION_SCORE or primary_tol is None or crop_status == "mismatch":
                continue
            rank = confidence_rank.get(get_confidence_label(variety) or "", 0)
            candidates.append((total, primary_tol or 0.0, rank, variety))

        candidates.sort(key=lambda item: item[:3], reverse=True)
        for total, _, _, variety in candidates[:limit]:
            breakdown = calculate_score_breakdown(variety, target_region)
            variety_class, classification_note = get_variety_class(variety)
            scored_items.append(
                {
                    "variety_id": variety.get("id"),
                    "name": variety.get("name", "Unknown Variety"),
                    "local_names": normalize_str_list(variety.get("local_names")),
                    "crop_type": variety.get("crop_type"),
                    "origin_state": variety.get("origin_state") or variety.get("state"),
                    "variety_class": variety_class,
                    "classification_note": classification_note,
                    "suitability_score": total,
                    "score_breakdown": breakdown,
                    "match_reasoning": generate_match_reasoning(variety, target_region, total),
                    "evidence_sources": get_evidence_sources(variety),
                    "data_gaps": identify_data_gaps(variety, target_region),
                    "data_confidence": get_confidence_label(variety),
                    "stress_tolerances": get_all_stress_tolerances(variety),
                    "suitable_soils": _extract_soils(variety),
                    "growing_seasons": _extract_seasons(variety),
                    "variety": variety,
                }
            )

    if status == "ok" and not candidates:
        status = "insufficient_evidence"
        abstain_reason = (
            "No catalogued variety clears the evidence threshold "
            f"({MIN_RECOMMENDATION_SCORE:.0f}/100) with documented stress tolerance and a crop that "
            "fits the region's cropping pattern. The engine abstains rather than guessing."
        )

    alternatives: list[dict[str, Any]] = []
    if status == "insufficient_evidence":
        # Surface the closest scored options as context only. These fail the evidence
        # bar and must never be presented as recommendations.
        near_misses = [
            item
            for item in evaluated
            if item[1] is not None
            and item[2] != "mismatch"
            and MIN_RECOMMENDATION_SCORE - 20 <= item[0] < MIN_RECOMMENDATION_SCORE
        ]
        near_misses.sort(key=lambda item: item[0], reverse=True)
        for total, primary_tol, crop_status, variety in near_misses[:3]:
            variety_class, _ = get_variety_class(variety)
            alternatives.append(
                {
                    "variety_id": variety.get("id"),
                    "name": variety.get("name", "Unknown Variety"),
                    "crop_type": variety.get("crop_type"),
                    "origin_state": variety.get("origin_state") or variety.get("state"),
                    "variety_class": variety_class,
                    "suitability_score": round(total, 2),
                    "threshold_shortfall": round(MIN_RECOMMENDATION_SCORE - total, 2),
                    "primary_stress_tolerance": primary_tol,
                    "crop_status": crop_status,
                    "data_confidence": get_confidence_label(variety),
                    "evidence_sources": get_evidence_sources(variety),
                    "top_gaps": identify_data_gaps(variety, target_region)[:2],
                }
            )

    return {
        "status": status,
        "abstain_reason": abstain_reason,
        "minimum_score": MIN_RECOMMENDATION_SCORE,
        "target_region": target_region,
        "distance_km": distance_km,
        "total_evaluated": len(varieties_data),
        "total_matched": len(candidates),
        "recommendations": scored_items,
        "alternatives": alternatives,
    }