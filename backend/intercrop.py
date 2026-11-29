"""Region-first intercrop planning from traditional-variety recommendations.

The planner ranks crop pairs by the regional suitability of their traditional
varieties plus a crop-group pairing rule, splits the entered land area by the
requested ratio, scales the C2 cost benchmark to each share, and derives field
practices from recorded traits. It does not claim field-tested intercrop
performance; that evidence is not in the catalogue.
"""

from __future__ import annotations

import math
import statistics
from collections import Counter
from typing import Any

from cultivation_costs import CROP_SOURCE_NAMES, estimate_cultivation_cost
from recommendation_engine import get_recommendations

TOP_VARIETIES = 3
RECOMMENDATION_LIMIT = 5
MAX_PLANS = 3

GROUP_BY_CROP = {
    "Rice": "cereal",
    "Wheat": "cereal",
    "Maize": "cereal",
    "Barley": "cereal",
    "Sorghum": "millet",
    "Pearl Millet": "millet",
    "Finger Millet": "millet",
    "Chickpea": "pulse",
    "Pigeonpea": "pulse",
    "Black Gram": "pulse",
    "Mungbean": "pulse",
    "Lentil": "pulse",
    "Groundnut": "oilseed",
    "Mustard": "oilseed",
    "Sesame": "oilseed",
    "Cotton": "fibre",
}

GROUP_LABELS = {
    "cereal": "cereal",
    "millet": "millet",
    "pulse": "pulse",
    "oilseed": "oilseed",
    "fibre": "fibre",
}

# Crop-specific cultivation method profiles used to generate actionable,
# crop-tailored steps when expanding each best-practice method.
CROP_METHOD_PROFILES: dict[str, dict[str, str]] = {
    "Rice": {
        "land_prep": "Level the main-crop strips cleanly and form low bunds so water depth stays uniform without spilling into companion strips.",
        "seed_prep": "Select dense seed (using a 15–20% brine float if salinity is a risk, then rinse) and treat seed before nursery or direct seeding.",
        "sowing": "Transplant 20–25 day seedlings at 20 × 15 cm (or 25 × 25 cm under SRI) in lines, or direct-seed in 20 cm rows for rainfed upland strips.",
        "nutrients": "Incorporate FYM/compost before puddling or sowing, apply basal P and K, and split nitrogen across basal, active tillering (25–30 DAT), and panicle initiation.",
        "irrigation": "Maintain thin moisture (2–3 cm) during vegetative growth, drain briefly at maximum tillering if lodging is a risk, and protect moisture at panicle initiation and flowering.",
        "harvest": "Drain the strip 10 days before harvest and cut when 80–85% of panicle spikelets turn straw-coloured.",
    },
    "Wheat": {
        "land_prep": "Prepare a fine, firm seedbed (or use zero-till drill into residual moisture) to ensure good seed-to-soil contact.",
        "seed_prep": "Clean and grade seed; treat with bio-fungicide/Trichoderma before sowing.",
        "sowing": "Line-sow at 20–22.5 cm row spacing and 4–5 cm depth along the main strips.",
        "nutrients": "Place basal P, K, and half N in the furrow at sowing; top-dress remaining N just after the first crown-root initiation (CRI) irrigation.",
        "irrigation": "Prioritise irrigation at Crown Root Initiation (20–25 DAS), late tillering, flowering, and milking stage.",
        "harvest": "Harvest when grain moisture drops below 18–20% and straw turns golden brittle.",
    },
    "Maize": {
        "land_prep": "Form ridges and furrows (or raised beds) so excess monsoon water drains away from maize roots and companion strips.",
        "seed_prep": "Grade uniform seed and treat against soil-borne damping-off before dibbling.",
        "sowing": "Dibble on the side of ridges at 60 × 20 cm spacing; keep companion rows in the inter-ridge or alternate strip.",
        "nutrients": "Apply basal FYM, P, K, and 1/3 N at sowing; side-dress N at knee-high (25–30 DAS) and pre-tasseling, followed by light earthing-up.",
        "irrigation": "Avoid waterlogging at seedling stage; protect soil moisture during knee-high, tasseling, silking, and grain-filling stages.",
        "harvest": "Harvest when husks dry and turn pale brown and kernels show a black layer at the base.",
    },
    "Barley": {
        "land_prep": "Give 1–2 shallow ploughings and plank to conserve residual moisture, especially on light or saline soils.",
        "seed_prep": "Treat seed against covered smut before line sowing.",
        "sowing": "Drill in lines 22.5 cm apart at 4–5 cm depth.",
        "nutrients": "Apply full basal P and K with half N at sowing; top-dress the remaining N after first irrigation.",
        "irrigation": "Provide 1–2 supplemental irrigations at active tillering (30–35 DAS) and grain filling.",
        "harvest": "Harvest promptly at physiological maturity to avoid shattering and lodging.",
    },
    "Sorghum": {
        "land_prep": "Prepare a weed-free seedbed with compartmental bunding or tied ridges to trap early rains.",
        "seed_prep": "Treat seed against grain smut and shoot-fly risk before sowing.",
        "sowing": "Sow in 45 cm rows and thin to 12–15 cm plant-to-plant at 15 DAS to maintain an even stand.",
        "nutrients": "Apply FYM and basal P/K at sowing; split N between sowing and 30–35 DAS (knee-high) when soil moisture is present.",
        "irrigation": "Irrigate at primordial initiation (30–35 DAS), flowering, and grain filling if monsoon breaks occur.",
        "harvest": "Cut earheads when grains turn hard and dry (around 20% moisture) and cure stover separately.",
    },
    "Pearl Millet": {
        "land_prep": "Open shallow ridge-and-furrow or broad-bed furrows to harvest scarce rainfall and prevent crusting.",
        "seed_prep": "Use brine-floated/graded seed and treat against downy mildew before sowing.",
        "sowing": "Sow shallow (2–3 cm) in 45 cm rows; thin and gap-fill at 12–15 DAS to keep 12–15 cm plant spacing.",
        "nutrients": "Incorporate compost/FYM in the furrow; apply basal N and P, then top-dress remaining N at 25–30 DAS after a rain or irrigation.",
        "irrigation": "Life-saving irrigation at tillering and earhead emergence/flowering prevents severe yield drop during dry spells.",
        "harvest": "Harvest earheads when grains are hard and dry; leave stalks briefly if companion crop is still maturing.",
    },
    "Finger Millet": {
        "land_prep": "Plough thoroughly to a fine tilth and incorporate well-decomposed FYM or compost.",
        "seed_prep": "Treat seed with Azospirillum/Pseudomonas biofertilizer before nursery or line sowing.",
        "sowing": "Sow in 22.5–25 cm lines (or transplant 21-day seedlings at 22.5 × 10 cm, or 25 × 25 cm Guli Ragi) and pass a cycle hoe at 20 & 35 DAS.",
        "nutrients": "Rely on FYM + biofertilizer basal enrichment with a modest split N dose at tillering (25–30 DAS).",
        "irrigation": "Irrigate lightly at establishment, tillering, and flowering if dry spells exceed 10–12 days.",
        "harvest": "Harvest earheads in 1–2 pickings as they turn brown and thresh after sun-drying.",
    },
    "Chickpea": {
        "land_prep": "Prepare a cloddy-to-medium tilth (avoid overly fine pulverisation) or zero-till sow into conserved post-monsoon moisture.",
        "seed_prep": "Inoculate seed with crop-specific Rhizobium + PSB (phosphate-solubilising bacteria) and Trichoderma just before sowing.",
        "sowing": "Sow in 30 × 10 cm lines at 6–8 cm depth; nip terminal buds at 30–35 DAS to encourage lateral branching and pod set.",
        "nutrients": "Apply only a starter N + full basal P and sulphur (no heavy N top-dressing, which suppresses nodulation).",
        "irrigation": "Keep irrigation minimal: at most one light irrigation at pre-flowering (45 DAS) or pod-development if soil cracks; never pond.",
        "harvest": "Harvest when 80% of pods turn straw-brown and leaves senesce.",
    },
    "Pigeonpea": {
        "land_prep": "Form raised beds or ridges to prevent waterlogging and Phytophthora blight during heavy rains.",
        "seed_prep": "Treat seed with Trichoderma followed by Rhizobium + PSB culture and shade-dry before sowing.",
        "sowing": "Plant in wide 90–120 cm rows (20–30 cm plant spacing) so short-duration companion strips fit cleanly between rows.",
        "nutrients": "Apply FYM plus starter N, full P, and sulphur at sowing; rely on root nodulation thereafter.",
        "irrigation": "Protect moisture only at flower-bud initiation and pod-filling if severe drought occurs; keep drainage channels open.",
        "harvest": "Pick or cut when 75–80% of pods turn brown; leave root stubble to enrich soil organic matter.",
    },
    "Black Gram": {
        "land_prep": "Prepare a well-drained, level bed with shallow furrows so companion strips do not waterlog.",
        "seed_prep": "Inoculate seed with Rhizobium + PSB and Trichoderma right before sowing.",
        "sowing": "Line-sow at 30 × 10 cm spacing in the companion strips; weed once at 20–25 DAS before canopy closes.",
        "nutrients": "Use a starter dose of N + full basal P and S; consider a 2% DAP/urea foliar spray at flowering if foliage looks pale.",
        "irrigation": "Provide light moisture at flowering and pod-filling only if dry; avoid excess water that triggers vegetative overgrowth.",
        "harvest": "Harvest when 75–80% of pods turn black; incorporate leftover haulms into the soil after threshing.",
    },
    "Mungbean": {
        "land_prep": "Prepare a clean, well-drained seedbed with light planking to conserve surface moisture.",
        "seed_prep": "Inoculate seed with Rhizobium + PSB culture before sowing.",
        "sowing": "Sow in 30 × 10 cm rows; complete one shallow hoeing at 18–22 DAS before the fast-growing canopy shades weeds.",
        "nutrients": "Apply starter N + basal P at sowing; avoid late nitrogen so podding stays synchronous.",
        "irrigation": "One light irrigation at pre-flowering (25–30 DAS) and pod-filling if rain fails; drain any standing water immediately.",
        "harvest": "Pick mature black/brown pods in 1–2 rounds around 60–70 DAS and plough green haulms back as residue.",
    },
    "Lentil": {
        "land_prep": "Prepare a fine-to-medium seedbed (or zero-till relay sow) to retain residual winter moisture.",
        "seed_prep": "Treat seed with Trichoderma and inoculate with Rhizobium + PSB before sowing.",
        "sowing": "Drill in 22.5–25 cm rows at 3–4 cm depth.",
        "nutrients": "Apply starter N, basal P, and sulphur at sowing; no top-dressing is needed.",
        "irrigation": "Give a single light irrigation at branching (40–45 DAS) or pod-fill only if winter rains fail.",
        "harvest": "Harvest when 80% of pods turn yellow-brown (early morning) to minimise pod shattering.",
    },
    "Groundnut": {
        "land_prep": "Form broad-bed and furrow (BBF) strips so pegs penetrate friable soil easily and excess rain drains.",
        "seed_prep": "Hand-shell pods shortly before sowing and treat kernels with Trichoderma and Rhizobium.",
        "sowing": "Sow in 30 × 10 cm lines; perform shallow inter-cultivation at 20 and 35 DAS, then stop disturbing soil once pegging starts.",
        "nutrients": "Apply basal FYM, P, K, and top-dress Gypsum (calcium + sulphur) along rows at flowering/pegging (35–40 DAS) followed by light earthing-up.",
        "irrigation": "Keep moisture steady during flowering, pegging, and pod-filling; withhold irrigation 10–15 days before digging.",
        "harvest": "Lift plants when 75–80% of pods show dark inner-shell reticulation and cure in small windrows.",
    },
    "Mustard": {
        "land_prep": "Prepare a fine, moist, weed-free seedbed by planking after ploughing.",
        "seed_prep": "Treat seed against Alternaria/white rust before sowing.",
        "sowing": "Sow shallow (2–3 cm) in 30–45 cm rows and thin to 10–15 cm plant spacing at 15–20 DAS.",
        "nutrients": "Apply basal N, P, K, and Sulphur (critical for oilseed crops); top-dress remaining N at first irrigation (30–35 DAS).",
        "irrigation": "Irrigate at rosette/branching (30–35 DAS) and siliquae-filling (60–65 DAS) if winter rainfall is low.",
        "harvest": "Harvest when 75–80% of siliquae turn yellow to prevent shattering.",
    },
    "Sesame": {
        "land_prep": "Prepare a very fine, level seedbed with perimeter drainage channels—sesame is highly sensitive to waterlogging.",
        "seed_prep": "Mix small seed with dry sand or wood ash (1:4) for uniform distribution after bio-fungicide treatment.",
        "sowing": "Line-sow shallow (2 cm) at 30 × 10 cm; thin crowded seedlings at 15 DAS and weed at 20 DAS.",
        "nutrients": "Apply FYM plus modest basal N, P, and S; avoid heavy nitrogen.",
        "irrigation": "Irrigate lightly only during prolonged dry spells at branching and capsule filling; drain immediately after heavy rain.",
        "harvest": "Cut plants when lower leaves shed and bottom capsules turn yellow-green; stack upright to dry.",
    },
    "Cotton": {
        "land_prep": "Deep-plough in summer and form ridges/furrows or broad beds to support deep taproot growth and drainage.",
        "seed_prep": "Delint/treat seed with Trichoderma/Pseudomonas before dibbling.",
        "sowing": "Dibble in wide 90–120 × 45–60 cm rows so short-duration pulse strips grow cleanly in the inter-row space.",
        "nutrients": "Apply FYM and basal P/K at sowing; split N across squaring (30 DAS) and flowering (60 DAS), plus foliar Mg/K if needed.",
        "irrigation": "Protect moisture at squaring, peak flowering, and boll development; avoid late irrigation after bolls start opening.",
        "harvest": "Pick clean, dry open bolls in 2–3 pickings once dew has dried.",
    },
}

# Pairing rules describe canopy and nitrogen complementarity between crop
# groups. They are planning rules, not trial results.
PAIR_RULES: dict[frozenset[str], tuple[float, str, str]] = {
    frozenset({"cereal", "pulse"}): (
        12.0,
        "Complementary cereal + pulse",
        "The pulse can add biologically fixed nitrogen and occupies the lower "
        "canopy while the cereal keeps the main row structure.",
    ),
    frozenset({"millet", "pulse"}): (
        12.0,
        "Complementary millet + pulse",
        "The pulse can add nitrogen and cover the lower canopy while the "
        "millet keeps the main rows.",
    ),
    frozenset({"oilseed", "pulse"}): (
        8.0,
        "Compatible oilseed + pulse",
        "The pulse adds nitrogen and the two crops usually differ in canopy "
        "height and rooting depth.",
    ),
    frozenset({"fibre", "pulse"}): (
        8.0,
        "Compatible fibre + pulse",
        "The pulse can add nitrogen below a taller fibre crop and uses a "
        "different canopy layer.",
    ),
    frozenset({"cereal", "oilseed"}): (
        2.0,
        "Limited cereal + oilseed",
        "Both crops draw on the same nutrient and water budget, so the row "
        "ratio and fertilizer split matter more than in a cereal–legume mix.",
    ),
    frozenset({"millet", "oilseed"}): (
        2.0,
        "Limited millet + oilseed",
        "Both crops compete for the same moisture and nutrients; keep the "
        "companion strip narrow and monitor water stress.",
    ),
    frozenset({"cereal"}): (
        -25.0,
        "Not recommended: two cereals",
        "Two cereals compete for the same nutrients, water and canopy space.",
    ),
    frozenset({"millet"}): (
        -25.0,
        "Not recommended: two millets",
        "Two millets compete for the same moisture, nutrients and canopy space.",
    ),
    frozenset({"pulse"}): (
        -6.0,
        "Limited: two pulses",
        "Two pulses share the same canopy niche and add no nitrogen-diversity "
        "benefit to the block.",
    ),
    frozenset({"oilseed"}): (
        -10.0,
        "Limited: two oilseeds",
        "Two oilseeds compete for the same moisture and nutrient budget.",
    ),
    frozenset({"fibre"}): (
        -20.0,
        "Not recommended: two fibre crops",
        "Two fibre crops compete for the same canopy and nutrient budget.",
    ),
}


def _pair_rule(main_group: str, companion_group: str) -> tuple[float, str, str]:
    key = frozenset({main_group, companion_group})
    if key in PAIR_RULES:
        return PAIR_RULES[key]
    return (
        0.0,
        f"Limited {GROUP_LABELS.get(main_group, main_group)} + "
        f"{GROUP_LABELS.get(companion_group, companion_group)}",
        "No specific crop-group complementarity rule is available; the pair is "
        "judged on regional crop fit alone.",
    )


def _top_mean(values: list[float], count: int = TOP_VARIETIES) -> float:
    ordered = sorted((value for value in values if math.isfinite(value)), reverse=True)
    if not ordered:
        return 0.0
    return sum(ordered[:count]) / len(ordered[:count])


def _median_maturity(varieties: list[dict[str, Any]]) -> float | None:
    values = []
    for rec in varieties:
        raw = rec.get("variety") or {}
        value = raw.get("maturity_days")
        if isinstance(value, (int, float)) and math.isfinite(value) and value > 0:
            values.append(float(value))
    return round(statistics.median(values), 1) if values else None


def _mode_text(values: list[str]) -> str | None:
    cleaned = [value.strip() for value in values if value and value.strip()]
    return Counter(cleaned).most_common(1)[0][0] if cleaned else None


def _recorded_seasons(varieties: list[dict[str, Any]]) -> list[str]:
    seasons: set[str] = set()
    for rec in varieties:
        for season in rec.get("growing_seasons") or []:
            if season:
                seasons.add(str(season))
    return sorted(seasons)


def _variety_summary(rec: dict[str, Any]) -> dict[str, Any]:
    return {
        "variety_id": rec.get("variety_id"),
        "name": rec.get("name", "Unknown variety"),
        "crop_type": rec.get("crop_type"),
        "variety_class": rec.get("variety_class"),
        "classification_note": rec.get("classification_note"),
        "suitability_score": round(float(rec.get("suitability_score") or 0.0), 1),
        "data_confidence": rec.get("data_confidence"),
        "match_reasoning": rec.get("match_reasoning"),
        "evidence_sources": list(rec.get("evidence_sources") or []),
        "data_gaps": list(rec.get("data_gaps") or []),
        "stress_tolerances": dict(rec.get("stress_tolerances") or {}),
    }


def _crop_candidate(crop: str, response: dict[str, Any]) -> dict[str, Any] | None:
    if response.get("status") != "ok":
        return None
    recommendations = list(response.get("recommendations") or [])
    if not recommendations:
        return None
    fit_score = _top_mean(
        [float(rec.get("suitability_score") or 0.0) for rec in recommendations]
    )
    raw_rows = [rec.get("variety") or {} for rec in recommendations]
    return {
        "crop": crop,
        "group": GROUP_BY_CROP.get(crop, "other"),
        "fit_score": round(fit_score, 1),
        "varieties": recommendations[:TOP_VARIETIES],
        "maturity_days": _median_maturity(recommendations),
        "water_requirement": _mode_text(
            [str(raw.get("water_requirement") or "") for raw in raw_rows]
        ),
        "seasons": _recorded_seasons(recommendations),
    }


def _crop_block(
    candidate: dict[str, Any],
    *,
    role: str,
    share_pct: float,
    area_hectares: float,
    state: str,
) -> dict[str, Any]:
    crop = candidate["crop"]
    return {
        "crop": crop,
        "role": role,
        "group": candidate["group"],
        "share_pct": round(share_pct, 1),
        "area_hectares": round(area_hectares, 4),
        "fit_score": candidate["fit_score"],
        "water_requirement": candidate["water_requirement"],
        "maturity_days": candidate["maturity_days"],
        "seasons": candidate["seasons"],
        "varieties": [_variety_summary(rec) for rec in candidate["varieties"]],
        "cost": estimate_cultivation_cost(state, crop, area_hectares),
    }


def _row_layout(
    main_share_pct: float,
    companion_share_pct: float,
    main_crop: str,
    companion_crop: str,
) -> dict[str, Any]:
    main_parts = max(1, round(main_share_pct))
    companion_parts = max(1, round(companion_share_pct))
    divisor = math.gcd(main_parts, companion_parts)
    main_rows, companion_rows = main_parts // divisor, companion_parts // divisor
    if main_rows + companion_rows <= 12:
        description = (
            f"for every {main_rows + companion_rows} rows, plant {main_rows} rows "
            f"of {main_crop} and {companion_rows} of {companion_crop}"
        )
        return {
            "ratio_label": f"{main_rows}:{companion_rows}",
            "main_rows": main_rows,
            "companion_rows": companion_rows,
            "cycle_rows": main_rows + companion_rows,
            "exact": True,
            "description": description,
        }
    approx_main = max(1, min(9, round(main_share_pct / 10)))
    approx_companion = 10 - approx_main
    description = (
        f"use a strip pattern close to {main_parts}:{companion_parts}, for example "
        f"{approx_main} rows of {main_crop} to {approx_companion} of {companion_crop} "
        "in every 10 rows"
    )
    return {
        "ratio_label": f"{approx_main}:{approx_companion}",
        "main_rows": approx_main,
        "companion_rows": approx_companion,
        "cycle_rows": 10,
        "exact": False,
        "description": description,
    }


def _row_pattern(
    main_share_pct: float,
    companion_share_pct: float,
    main_crop: str,
    companion_crop: str,
) -> str:
    return _row_layout(
        main_share_pct, companion_share_pct, main_crop, companion_crop
    )["description"]


def _practices(
    *,
    main: dict[str, Any],
    companion: dict[str, Any],
    main_share_pct: float,
    region_label: str,
    season: str | None,
    primary_stress: str | None = None,
    soil_type: str | None = None,
) -> list[dict[str, Any]]:
    main_crop = main["crop"]
    companion_crop = companion["crop"]
    main_prof = CROP_METHOD_PROFILES.get(main_crop, {})
    comp_prof = CROP_METHOD_PROFILES.get(companion_crop, {})
    layout = _row_layout(
        main_share_pct,
        companion["share_pct"],
        main_crop,
        companion_crop,
    )
    soil_note = (
        f" Prepare seedbeds suited to {soil_type} soil before marking rows."
        if soil_type
        else ""
    )
    stress_prep = {
        "salinity": "Use raised beds or flush salts with pre-sowing irrigation and avoid water stagnation in companion strips.",
        "drought": "Open compartmental bunds or ridge-and-furrow micro-catchments to conserve every early shower.",
        "flood": "Shape broad-bed and furrow (BBF) strips with perimeter drainage outlets so companion roots stay aerated.",
        "heat": "Preserve surface crop residue or light mulch between rows to lower topsoil temperature during emergence.",
        "cold": "Sow on the sunny side of ridges or time planting to avoid frost during early seedling establishment.",
    }.get((primary_stress or "").lower(), "")

    layout_steps = [
        f"Mark repeating {layout['cycle_rows']}-row cycles across the {region_label} block: {layout['main_rows']} rows of {main_crop} followed by {layout['companion_rows']} rows of {companion_crop} ({main['share_pct']:.0f}:{companion['share_pct']:.0f} split).",
        main_prof.get("land_prep", f"Prepare a level, weed-free seedbed for {main_crop} strips."),
        comp_prof.get("land_prep", f"Prepare well-drained companion strips for {companion_crop}."),
    ]
    if stress_prep:
        layout_steps.append(stress_prep)

    sowing_steps = [
        f"Target the {season.lower() if season else 'regional'} sowing window so both crops establish on shared moisture.",
        f"{main_crop} seed prep: {main_prof.get('seed_prep', 'Use clean, graded traditional seed.')}",
        f"{companion_crop} seed prep: {comp_prof.get('seed_prep', 'Use clean, graded traditional seed.')}",
        f"{main_crop} establishment: {main_prof.get('sowing', 'Sow in uniform lines along the main strips.')}",
        f"{companion_crop} establishment: {comp_prof.get('sowing', 'Sow in uniform lines along the companion strips.')}",
    ]

    practices: list[dict[str, Any]] = [
        {
            "title": f"Strip-Intercrop Layout & Bed Preparation ({layout['ratio_label']})",
            "detail": (
                f"Split the field {main['share_pct']:.0f}:{companion['share_pct']:.0f} "
                f"between {main_crop} and {companion_crop}; {layout['description']}. "
                f"Repeat the pattern across the whole {region_label} block.{soil_note}"
            ),
            "basis": "land-ratio allocation",
            "category": "layout",
            "applies_to": f"{main_crop} + {companion_crop}",
            "steps": layout_steps,
        },
        {
            "title": f"Seed Treatment, Spacing & Establishment ({main_crop} + {companion_crop})",
            "detail": (
                f"Sow both crops in the {season.lower() if season else 'same'} "
                f"season window using crop-specific seed preparation and row spacing "
                f"for {main_crop} and {companion_crop}."
            ),
            "basis": "season input",
            "category": "sowing",
            "applies_to": f"{main_crop} + {companion_crop}",
            "steps": sowing_steps,
        },
    ]

    main_maturity = main.get("maturity_days")
    companion_maturity = companion.get("maturity_days")
    if main_maturity and companion_maturity:
        if abs(main_maturity - companion_maturity) >= 15:
            earlier = main if main_maturity < companion_maturity else companion
            later = companion if earlier is main else main
            earlier_prof = CROP_METHOD_PROFILES.get(earlier["crop"], {})
            later_prof = CROP_METHOD_PROFILES.get(later["crop"], {})
            practices.append(
                {
                    "title": f"Plan harvest order around {earlier['crop']}",
                    "detail": (
                        f"The selected {earlier['crop']} varieties record a median "
                        f"maturity of about {earlier['maturity_days']:.0f} days, "
                        f"against {later['maturity_days']:.0f} days for "
                        f"{later['crop']}. Harvest the earlier crop first so its rows "
                        "are clear before the later crop is combined or threshed."
                    ),
                    "basis": "recorded maturity",
                    "category": "harvest",
                    "applies_to": f"{earlier['crop']} first, then {later['crop']}",
                    "steps": [
                        f"First harvest ({earlier['crop']}, ~{earlier['maturity_days']:.0f} days): {earlier_prof.get('harvest', 'Harvest when pods/panicles reach physiological maturity.')}",
                        f"Clear {earlier['crop']} stalks or incorporate legume haulms into the inter-row mulch without disturbing {later['crop']} roots.",
                        f"Second harvest ({later['crop']}, ~{later['maturity_days']:.0f} days): {later_prof.get('harvest', 'Harvest at full grain maturity and thresh separately.')}",
                    ],
                }
            )
        else:
            practices.append(
                {
                    "title": "Coordinate harvest within one window",
                    "detail": (
                        f"Recorded median maturity is {main_maturity:.0f} days for "
                        f"{main_crop} and {companion_maturity:.0f} days for "
                        f"{companion_crop}. Harvest the strips in sequence within "
                        "the same week and keep grain lots separate."
                    ),
                    "basis": "recorded maturity",
                    "category": "harvest",
                    "applies_to": f"{main_crop} + {companion_crop}",
                    "steps": [
                        f"{main_crop} (~{main_maturity:.0f} days): {main_prof.get('harvest', 'Harvest at physiological maturity.')}",
                        f"{companion_crop} (~{companion_maturity:.0f} days): {comp_prof.get('harvest', 'Harvest at physiological maturity.')}",
                        "Thresh and store each crop separately to preserve pure traditional seed stock for the next season.",
                    ],
                }
            )

    water_main = main.get("water_requirement")
    water_companion = companion.get("water_requirement")
    stress_clause = (
        f" Because {region_label} faces {primary_stress} stress, avoid over-watering "
        "and schedule irrigation around critical flowering stages."
        if primary_stress
        else ""
    )
    if water_main or water_companion:
        practices.append(
            {
                "title": "Critical-Stage Water & Stress Management",
                "detail": (
                    f"Recorded water demand is {water_main or 'not recorded'} for "
                    f"{main_crop} and {water_companion or 'not recorded'} for "
                    f"{companion_crop}. Irrigate across the whole block and "
                    "avoid ponding in the companion rows; check the companion "
                    f"strip first when water is short.{stress_clause}"
                ),
                "basis": "recorded water requirement",
                "category": "irrigation",
                "applies_to": f"{main_crop} + {companion_crop}",
                "steps": [
                    f"{main_crop} water schedule ({water_main or 'unrecorded'} demand): {main_prof.get('irrigation', 'Schedule irrigation at critical flowering and grain-filling stages.')}",
                    f"{companion_crop} water schedule ({water_companion or 'unrecorded'} demand): {comp_prof.get('irrigation', 'Provide light moisture at flowering/pod-fill and prevent standing water.')}",
                    "Keep cross-drains open between main and companion strips so neither crop suffers from uneven ponding.",
                ],
            }
        )

    groups = {main["group"], companion["group"]}
    if "pulse" in groups:
        legume = main if main["group"] == "pulse" else companion
        cereal = companion if legume is main else main
        cereal_prof = CROP_METHOD_PROFILES.get(cereal["crop"], {})
        legume_prof = CROP_METHOD_PROFILES.get(legume["crop"], {})
        practices.append(
            {
                "title": f"Biological N-Fixation & Split Nutrient Method ({cereal['crop']} + {legume['crop']})",
                "detail": (
                    f"Apply the full basal fertilizer for {cereal['crop']} to its "
                    f"rows and keep {legume['crop']} on a starter dose; the pulse "
                    "rows can contribute biologically fixed nitrogen. Confirm the "
                    "rates with a soil test and local extension guidance."
                ),
                "basis": "crop-group planning rule",
                "category": "nutrients",
                "applies_to": f"{cereal['crop']} & {legume['crop']}",
                "steps": [
                    f"{cereal['crop']} nutrition: {cereal_prof.get('nutrients', 'Apply basal FYM, P, K and split N along the main rows.')}",
                    f"{legume['crop']} starter nutrition: {legume_prof.get('nutrients', 'Keep pulse rows on a starter N + basal P/S dose to support Rhizobium nodulation.')}",
                    "Confirm exact NPK/micronutrient quantities with a local soil health card before top-dressing.",
                ],
            }
        )
    else:
        practices.append(
            {
                "title": f"Proportional Nutrient Split ({main_crop} + {companion_crop})",
                "detail": (
                    "Both crops draw on one nutrient budget. Apply fertilizer in "
                    "proportion to the land ratio and confirm the rates with a "
                    "soil test before sowing."
                ),
                "basis": "crop-group planning rule",
                "category": "nutrients",
                "applies_to": f"{main_crop} + {companion_crop}",
                "steps": [
                    f"{main_crop} ({main['share_pct']:.0f}% share): {main_prof.get('nutrients', 'Apply basal nutrients and split N along the main rows.')}",
                    f"{companion_crop} ({companion['share_pct']:.0f}% share): {comp_prof.get('nutrients', 'Apply proportional basal nutrients along companion rows.')}",
                    "Confirm rates with a local soil test before sowing.",
                ],
            }
        )

    practices.append(
        {
            "title": "Separate-Strip Pest, Disease & Weed Scouting",
            "detail": (
                "Walk the main and companion rows separately for pests, disease "
                "and lodging. FieldSync does not hold recorded pest or disease "
                "compatibility for this pair, so confirm shared-host risks with "
                "local extension before choosing a spray schedule."
            ),
            "basis": "data gap",
            "category": "protection",
            "applies_to": f"{main_crop} + {companion_crop}",
            "steps": [
                f"Complete early mechanical/hand weeding at 18–25 DAS before {companion_crop} canopy closes.",
                f"Scout {main_crop} and {companion_crop} strips independently at vegetative, flowering, and pod/panicle stages.",
                "Use targeted spot treatments or botanicals rather than blanket sprays so beneficial predators in the companion strip survive.",
            ],
        }
    )
    return practices


def _orientation(
    main: dict[str, Any],
    companion: dict[str, Any],
    *,
    main_share_pct: float,
    companion_share_pct: float,
    adjustment: float,
    total_hectares: float,
    state: str,
    region_label: str,
    season: str | None,
    primary_stress: str | None = None,
    soil_type: str | None = None,
) -> dict[str, Any]:
    weighted_fit = (
        main["fit_score"] * main_share_pct
        + companion["fit_score"] * companion_share_pct
    ) / 100.0
    main_block = _crop_block(
        main,
        role="main",
        share_pct=main_share_pct,
        area_hectares=total_hectares * main_share_pct / 100.0,
        state=state,
    )
    companion_block = _crop_block(
        companion,
        role="companion",
        share_pct=companion_share_pct,
        area_hectares=total_hectares * companion_share_pct / 100.0,
        state=state,
    )
    cost_values = [
        block["cost"].get("estimated_cost_inr")
        for block in (main_block, companion_block)
    ]
    available_costs = [
        float(value) for value in cost_values if isinstance(value, (int, float))
    ]
    cost_complete = len(available_costs) == 2
    total_cost = round(sum(available_costs), 2) if available_costs else None
    blended_cost_per_ha = (
        round(total_cost / total_hectares, 2)
        if cost_complete and total_cost is not None and total_hectares > 0
        else None
    )
    cost_bonus = 3.0 if cost_complete else 0.0
    plan_score = round(weighted_fit + adjustment + cost_bonus, 1)

    gaps: list[str] = []
    if not cost_complete:
        missing = [
            block["crop"]
            for block in (main_block, companion_block)
            if not isinstance(block["cost"].get("estimated_cost_inr"), (int, float))
        ]
        gaps.append(
            "No 2021-22 C2 cost record covers "
            + ", ".join(missing)
            + f" in {state}; the combined cost is incomplete."
        )
    if main["maturity_days"] is None or companion["maturity_days"] is None:
        gaps.append(
            "Maturity is not recorded for every selected variety, so harvest "
            "order is not estimated."
        )
    gaps.append(
        "FieldSync has no field-tested intercrop yield, competition or "
        "pest-compatibility trial for this pair."
    )

    return {
        "main_crop": main["crop"],
        "companion_crop": companion["crop"],
        "main_share_pct": round(main_share_pct, 1),
        "companion_share_pct": round(companion_share_pct, 1),
        "plan_score": plan_score,
        "main_fit_score": main["fit_score"],
        "companion_fit_score": companion["fit_score"],
        "crops": [main_block, companion_block],
        "total_estimated_cost_inr": total_cost,
        "blended_cost_per_hectare_inr": blended_cost_per_ha,
        "cost_complete": cost_complete,
        "row_layout": _row_layout(
            main_share_pct,
            companion_share_pct,
            main["crop"],
            companion["crop"],
        ),
        "compatibility": {
            "pair_class": f"{main['group']}+{companion['group']}",
            "label": _pair_rule(main["group"], companion["group"])[1],
            "rationale": _pair_rule(main["group"], companion["group"])[2],
            "score_adjustment": adjustment,
        },
        "practices": _practices(
            main=main_block,
            companion=companion_block,
            main_share_pct=main_share_pct,
            region_label=region_label,
            season=season,
            primary_stress=primary_stress,
            soil_type=soil_type,
        ),
        "gaps": gaps,
    }


def build_intercrop_plan(
    regions_data: list[dict[str, Any]],
    varieties_data: list[dict[str, Any]],
    *,
    state: str,
    district: str | None,
    season: str | None,
    soil_type: str | None,
    total_area_hectares: float,
    main_share_pct: float,
    stress_type: str | None = None,
) -> dict[str, Any]:
    """Rank traditional crop mixes for a region and the requested land ratio."""
    base_filters = {
        "state": state,
        "district": district,
        "stress_type": stress_type,
        "soil_type": soil_type,
        "season": season,
        "variety_class": "traditional",
        "limit": RECOMMENDATION_LIMIT,
    }
    base = get_recommendations(regions_data, varieties_data, base_filters)
    region = dict(base.get("target_region") or {})
    region_label = (
        str(region.get("district") or "").strip()
        or str(region.get("name") or "").strip()
        or state
    )
    cost_state = str(region.get("state") or state).strip() or state
    land = {
        "total_hectares": round(total_area_hectares, 4),
        "main_share_pct": round(main_share_pct, 1),
        "companion_share_pct": round(100.0 - main_share_pct, 1),
        "main_hectares": round(total_area_hectares * main_share_pct / 100.0, 4),
        "companion_hectares": round(
            total_area_hectares * (100.0 - main_share_pct) / 100.0, 4
        ),
    }
    notes = [
        "Pairs are ranked from each crop's FieldSync regional suitability score "
        "(traditional varieties only) plus a crop-group pairing rule.",
        "Land shares follow your ratio and assume equal row widths; actual "
        "planted area per crop will differ with row spacing.",
        "Cost figures use 2021-22 C2 benchmarks scaled to each crop's share. "
        "They are not inflation-adjusted and are not a current local quote.",
        "FieldSync does not hold field-tested intercrop yields, competition "
        "results or pest compatibility for these pairs.",
    ]

    if base.get("status") != "ok":
        return {
            "status": "insufficient_evidence",
            "abstain_reason": base.get("abstain_reason")
            or "No regional stress profile is available for this location.",
            "region": region,
            "land": land,
            "recommended": None,
            "alternatives": [],
            "notes": notes,
        }

    traditional_crops = {
        str(row.get("crop_type") or "").strip()
        for row in varieties_data
        if str(row.get("category") or "").strip().lower()
        in {"landrace", "land race", "farmer variety", "wild relative", "traditional"}
    }
    crops = sorted(
        crop
        for crop in CROP_SOURCE_NAMES
        if crop in traditional_crops and crop in GROUP_BY_CROP
    )
    candidates: dict[str, dict[str, Any]] = {}
    for crop in crops:
        response = get_recommendations(
            regions_data,
            varieties_data,
            {**base_filters, "crop_type": crop},
        )
        candidate = _crop_candidate(crop, response)
        if candidate:
            candidates[crop] = candidate

    if len(candidates) < 2:
        return {
            "status": "insufficient_evidence",
            "abstain_reason": (
                "Fewer than two traditional crops clear the regional evidence "
                "threshold, so no intercrop mix can be planned without guessing."
            ),
            "region": region,
            "land": land,
            "recommended": None,
            "alternatives": [],
            "notes": notes,
        }

    main_share = max(50.0, min(90.0, float(main_share_pct)))
    companion_share = 100.0 - main_share
    plans: list[dict[str, Any]] = []
    crop_names = sorted(candidates)
    primary_stress = str(stress_type or region.get("primary_stress") or "").strip() or None
    for index, first in enumerate(crop_names):
        for second in crop_names[index + 1 :]:
            left = candidates[first]
            right = candidates[second]
            adjustment, _, _ = _pair_rule(left["group"], right["group"])
            if adjustment < 0:
                continue
            forward = _orientation(
                left,
                right,
                main_share_pct=main_share,
                companion_share_pct=companion_share,
                adjustment=adjustment,
                total_hectares=total_area_hectares,
                state=cost_state,
                region_label=region_label,
                season=season,
                primary_stress=primary_stress,
                soil_type=soil_type,
            )
            reverse = _orientation(
                right,
                left,
                main_share_pct=main_share,
                companion_share_pct=companion_share,
                adjustment=adjustment,
                total_hectares=total_area_hectares,
                state=cost_state,
                region_label=region_label,
                season=season,
                primary_stress=primary_stress,
                soil_type=soil_type,
            )
            plans.append(forward if forward["plan_score"] >= reverse["plan_score"] else reverse)

    if not plans:
        return {
            "status": "insufficient_evidence",
            "abstain_reason": (
                "The crops that clear the regional threshold do not form a "
                "supported intercrop pair under the available pairing rules."
            ),
            "region": region,
            "land": land,
            "recommended": None,
            "alternatives": [],
            "notes": notes,
        }

    plans.sort(
        key=lambda plan: (
            plan["plan_score"],
            plan["main_fit_score"] + plan["companion_fit_score"],
        ),
        reverse=True,
    )
    return {
        "status": "ok",
        "abstain_reason": None,
        "region": region,
        "land": land,
        "recommended": plans[0],
        "alternatives": plans[1:MAX_PLANS],
        "notes": notes,
    }