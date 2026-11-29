# Existing Supabase Data Dictionary (Observed Schema)

This describes the operational schema in `supabase/schema.sql`; it does not assert independent scientific validation.

## `crop_varieties` - 33 rows, 25 columns

Traditional crop variety records: name/local names, crop/category, origin, description, tolerance ratings, yield potential, maturity, water/soil preference, season, nutrition, source_reference, confidence, image, created_at.

Fields: `altitude_range`, `category`, `cold_tolerance`, `created_at`, `crop_type`, `data_confidence`, `description`, `drought_tolerance`, `flood_tolerance`, `heat_tolerance`, `id`, `image_url`, `local_names`, `maturity_days`, `name`, `nutritional_highlights`, `origin_district`, `origin_state`, `pest_resistance`, `salinity_tolerance`, `season`, `soil_type_preference`, `source_reference`, `water_requirement`, `yield_potential`.

## `climate_regions` - 22 rows, 16 columns

Regional profile: name/state/district, point coordinates, climate zone, primary/secondary stress, average rainfall/temperature, soil/current crop arrays, vulnerability, affected population, created_at.

Fields: `avg_rainfall_mm`, `avg_temperature_c`, `climate_zone`, `created_at`, `current_crops`, `district`, `id`, `latitude`, `longitude`, `name`, `population_affected`, `primary_stress`, `secondary_stresses`, `soil_types`, `state`, `vulnerability_score`.

## `variety_region_matches` - 56 rows, 9 columns

Variety and region foreign keys, suitability score, reasoning, evidence sources, data gaps, recommended_by, created_at.

Fields: `created_at`, `data_gaps`, `evidence_sources`, `id`, `match_reasoning`, `recommended_by`, `region_id`, `suitability_score`, `variety_id`.

## `seed_banks` - 12 rows, 10 columns

Seed bank name/organization, state/district, point coordinates, varieties_count, contact_info, website.

Fields: `contact_info`, `district`, `id`, `latitude`, `longitude`, `name`, `organization`, `state`, `varieties_count`, `website`.

Ambiguities: source-reference strings lack normalized bibliographic fields; regional averages lack time-period definitions; state/district text has no authoritative code mapping.

The proposed canonical import tables and target column types are in `database/schema.sql`. That draft is not part of the observed live schema and has not been applied.
