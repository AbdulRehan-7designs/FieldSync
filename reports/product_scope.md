# FIELDSYNC Product Scope

## Confirmed direction

- **Goal:** evidence-backed support for selecting crop varieties in climate-stressed Indian districts.
- **Scale:** design for all of India, but enable coverage in phases; do not claim national coverage where evidence is incomplete.
- **Primary user:** agricultural researchers and planners.
- **Variety scope:** traditional varieties and released cultivars may both be included, but must be classified and reported separately.
- **Traditional classification:** use an official classification or documented, field-verified community use; retain the evidence type and citation.
- **Stressors:** multiple climate stressors, introduced in phases where reliable evidence exists.
- **Stress classification:** use documented crop/stage-specific thresholds where available; otherwise a clearly labeled historical risk indicator may be shown, but it is not evidence that a variety is suitable.
- **Evidence:** official agronomy sources, peer-reviewed research, and documented, field-verified local knowledge.
- **Fallback:** abstain and report insufficient evidence rather than guess.
- **Time horizon:** validate historical research/planning first; add upcoming-season planning only when validated forecasts and a defined forecast horizon are available.

## Safety and data rules

- A crop label is not a variety identifier. Do not make variety-level claims without variety-level evidence.
- Keep each source's original label, provenance, time period, geographic grain, boundary vintage, and units.
- Do not accept fuzzy geography matches, crop aliases, or undocumented unit conversions without review.
- Do not distribute meteorological-subdivision measurements to districts without a documented method.
- Keep the crop-recommendation dataset as an unvalidated reference, not ground truth.
- Do not import this ETL's outputs into Supabase until validation and explicit approval.

## Current evidence gaps

- No supplied source currently establishes a variety catalog with district/season-specific climate-stress tolerance.
- The GIS `output.shp` component is missing.
- Units or definitions for 57 numeric fields remain unknown.
- Only 58.30% of district-grain records currently match the provisional geography reference by exact or normalized names; fuzzy suggestions remain unaccepted.
- The yield file has 2,244 excess repeated candidate-key rows with differing values; none were removed.

## Decisions still needed before the pilot is defined

1. Which state/UT should be the first pilot? Select it after the variety-evidence inventory identifies where a defensible pilot is possible.
2. Which forecast provider and horizon may be used for future-season planning? This is not needed for the historical-first phase.
