-- Canonical agricultural import schema, draft only.
-- Do not apply to the live project until source mappings, provenance, units,
-- and the PostGIS/CRS requirements have been reviewed.

CREATE TABLE IF NOT EXISTS public.sources (
  source_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  publisher text,
  url text,
  dataset_name text,
  publication_year integer,
  access_date date,
  license text,
  description text
);

CREATE TABLE IF NOT EXISTS public.locations (
  location_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_state text NOT NULL,
  raw_district text,
  state text,
  state_code text,
  district text,
  district_code text,
  latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_locations_state_district
  ON public.locations (state, district);

CREATE INDEX IF NOT EXISTS idx_locations_state_code_district_code
  ON public.locations (state_code, district_code);

CREATE TABLE IF NOT EXISTS public.crops (
  crop_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_name text NOT NULL UNIQUE,
  scientific_name text,
  crop_group text,
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE TABLE IF NOT EXISTS public.crop_aliases (
  alias_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_name text NOT NULL,
  crop_id uuid NOT NULL REFERENCES public.crops(crop_id),
  mapping_confidence text CHECK (mapping_confidence IN ('High', 'Medium', 'Low', 'Unresolved')),
  source_id uuid NOT NULL REFERENCES public.sources(source_id),
  notes text
);

CREATE INDEX IF NOT EXISTS idx_crop_aliases_raw_name
  ON public.crop_aliases (lower(raw_name));

CREATE TABLE IF NOT EXISTS public.climate (
  climate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(location_id),
  year integer,
  month smallint CHECK (month BETWEEN 1 AND 12),
  observed_on date,
  rainfall_mm numeric,
  temperature_c numeric,
  humidity_pct numeric CHECK (humidity_pct BETWEEN 0 AND 100),
  source_id uuid NOT NULL REFERENCES public.sources(source_id),
  CHECK (year IS NOT NULL OR observed_on IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_climate_location_year_month
  ON public.climate (location_id, year, month);

CREATE TABLE IF NOT EXISTS public.rainfall_normals (
  rainfall_normal_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(location_id),
  month smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  normal_rainfall_mm numeric NOT NULL CHECK (normal_rainfall_mm >= 0),
  source_id uuid NOT NULL REFERENCES public.sources(source_id),
  UNIQUE (location_id, month, source_id)
);

CREATE TABLE IF NOT EXISTS public.soil_observations (
  soil_observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(location_id),
  observed_on date,
  parameter text NOT NULL,
  value_numeric numeric NOT NULL,
  unit text NOT NULL,
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_soil_observations_location_date
  ON public.soil_observations (location_id, observed_on);

CREATE TABLE IF NOT EXISTS public.crop_yield (
  crop_yield_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES public.locations(location_id),
  crop_id uuid NOT NULL REFERENCES public.crops(crop_id),
  year integer NOT NULL,
  area_hectare numeric CHECK (area_hectare >= 0),
  production_tonnes numeric CHECK (production_tonnes >= 0),
  yield_tonnes_per_hectare numeric CHECK (yield_tonnes_per_hectare >= 0),
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_crop_yield_location_crop_year
  ON public.crop_yield (location_id, crop_id, year);

CREATE TABLE IF NOT EXISTS public.crop_recommendation_observations (
  observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nitrogen numeric,
  phosphorus numeric,
  potassium numeric,
  temperature_c numeric,
  humidity_pct numeric CHECK (humidity_pct BETWEEN 0 AND 100),
  ph numeric CHECK (ph BETWEEN 0 AND 14),
  rainfall_mm numeric CHECK (rainfall_mm >= 0),
  raw_label text NOT NULL,
  crop_id uuid REFERENCES public.crops(crop_id),
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_crop_recommendation_observations_crop
  ON public.crop_recommendation_observations (crop_id);

CREATE TABLE IF NOT EXISTS public.varieties (
  variety_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_id uuid REFERENCES public.crops(crop_id),
  raw_crop_name text NOT NULL,
  name text NOT NULL,
  local_names text[] NOT NULL DEFAULT '{}',
  category text,
  origin_location_id uuid REFERENCES public.locations(location_id),
  description text,
  yield_potential text,
  maturity_days integer CHECK (maturity_days > 0),
  water_requirement text,
  soil_type_preference text[] NOT NULL DEFAULT '{}',
  season text,
  nutritional_highlights text,
  source_reference_raw text,
  data_confidence text,
  image_url text,
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_varieties_crop_id
  ON public.varieties (crop_id);

CREATE INDEX IF NOT EXISTS idx_varieties_origin_location
  ON public.varieties (origin_location_id);

CREATE TABLE IF NOT EXISTS public.traits (
  trait_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variety_id uuid NOT NULL REFERENCES public.varieties(variety_id) ON DELETE CASCADE,
  trait_name text NOT NULL,
  value_numeric numeric,
  value_text text,
  unit text,
  raw_value text,
  source_id uuid NOT NULL REFERENCES public.sources(source_id),
  CHECK (value_numeric IS NOT NULL OR value_text IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_traits_variety_name
  ON public.traits (variety_id, trait_name);

CREATE TABLE IF NOT EXISTS public.variety_region_matches (
  match_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variety_id uuid NOT NULL REFERENCES public.varieties(variety_id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(location_id) ON DELETE CASCADE,
  suitability_score numeric(5, 2) NOT NULL CHECK (suitability_score BETWEEN 0 AND 100),
  match_reasoning text,
  evidence_sources text[] NOT NULL DEFAULT '{}',
  data_gaps text[] NOT NULL DEFAULT '{}',
  recommended_by text,
  source_id uuid NOT NULL REFERENCES public.sources(source_id),
  UNIQUE (variety_id, location_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_variety_region_matches_location_score
  ON public.variety_region_matches (location_id, suitability_score DESC);

CREATE TABLE IF NOT EXISTS public.seed_banks (
  seed_bank_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  organization text,
  location_id uuid REFERENCES public.locations(location_id),
  varieties_count integer CHECK (varieties_count >= 0),
  contact_info text,
  website text,
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_seed_banks_location
  ON public.seed_banks (location_id);

CREATE TABLE IF NOT EXISTS public.conservation_records (
  conservation_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seed_bank_id uuid NOT NULL REFERENCES public.seed_banks(seed_bank_id),
  variety_id uuid NOT NULL REFERENCES public.varieties(variety_id),
  accession_id text,
  conservation_status text,
  recorded_on date,
  source_id uuid NOT NULL REFERENCES public.sources(source_id)
);

CREATE INDEX IF NOT EXISTS idx_conservation_records_variety
  ON public.conservation_records (variety_id);

-- A geometry column is intentionally deferred: no boundary files or source CRS
-- were found, and PostGIS availability has not been verified.
