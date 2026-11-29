-- ============================================================================
-- AgroSeed Platform — Supabase PostgreSQL Schema
-- Maps India's traditional & indigenous seed varieties to climate-stressed regions
-- ============================================================================

-- 1. Traditional / indigenous crop varieties
CREATE TABLE IF NOT EXISTS public.crop_varieties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  local_names text[] NOT NULL DEFAULT '{}',
  crop_type text NOT NULL,
  category text CHECK (category IN ('Landrace', 'Farmer Variety', 'Wild Relative', 'Released Cultivar', 'Improved Variety', 'Unclassified')),
  origin_state text,
  origin_district text,
  description text,
  drought_tolerance integer CHECK (drought_tolerance BETWEEN 1 AND 5),
  flood_tolerance integer CHECK (flood_tolerance BETWEEN 1 AND 5),
  salinity_tolerance integer CHECK (salinity_tolerance BETWEEN 1 AND 5),
  heat_tolerance integer CHECK (heat_tolerance BETWEEN 1 AND 5),
  cold_tolerance integer CHECK (cold_tolerance BETWEEN 1 AND 5),
  pest_resistance integer CHECK (pest_resistance BETWEEN 1 AND 5),
  yield_potential text CHECK (yield_potential IN ('Low', 'Medium', 'High')),
  maturity_days integer CHECK (maturity_days > 0),
  water_requirement text CHECK (water_requirement IN ('Low', 'Medium', 'High')),
  soil_type_preference text[] NOT NULL DEFAULT '{}',
  altitude_range text,
  season text CHECK (season IN ('Kharif', 'Rabi', 'Zaid')),
  nutritional_highlights text,
  source_reference text,
  data_confidence text CHECK (data_confidence IN ('High', 'Medium', 'Low', 'Inferred')),
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.crop_varieties IS 'Catalog of traditional, indigenous, and farmer-conserved Indian crop varieties with stress tolerance profiles.';

-- 2. Climate-stressed regions across India
CREATE TABLE IF NOT EXISTS public.climate_regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  state text NOT NULL,
  district text,
  latitude numeric(9, 6) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9, 6) CHECK (longitude BETWEEN -180 AND 180),
  climate_zone text CHECK (climate_zone IN ('Arid', 'Semi-Arid', 'Sub-Humid', 'Humid', 'Coastal')),
  primary_stress text CHECK (primary_stress IN ('Drought', 'Flood', 'Salinity', 'Heat', 'Cold')),
  secondary_stresses text[] NOT NULL DEFAULT '{}',
  avg_rainfall_mm integer CHECK (avg_rainfall_mm >= 0),
  avg_temperature_c numeric(5, 2),
  soil_types text[] NOT NULL DEFAULT '{}',
  current_crops text[] NOT NULL DEFAULT '{}',
  vulnerability_score numeric(4, 2) CHECK (vulnerability_score BETWEEN 1 AND 10),
  population_affected integer CHECK (population_affected >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.climate_regions IS 'Climate-stressed agricultural regions in India with baseline meteorological, edaphic, and vulnerability indicators.';

-- 3. Many-to-many suitability mapping between crop varieties and climate regions
CREATE TABLE IF NOT EXISTS public.variety_region_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variety_id uuid NOT NULL REFERENCES public.crop_varieties(id) ON DELETE CASCADE,
  region_id uuid NOT NULL REFERENCES public.climate_regions(id) ON DELETE CASCADE,
  suitability_score numeric(5, 2) NOT NULL CHECK (suitability_score BETWEEN 0 AND 100),
  match_reasoning text,
  evidence_sources text[] NOT NULL DEFAULT '{}',
  data_gaps text[] NOT NULL DEFAULT '{}',
  recommended_by text CHECK (recommended_by IN ('System', 'Expert', 'Historical')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT variety_region_matches_unique_pair UNIQUE (variety_id, region_id)
);

COMMENT ON TABLE public.variety_region_matches IS 'Evidence-backed suitability mappings between traditional crop varieties and climate-stressed Indian regions.';

-- 4. Seed banks and ex-situ / community conservation centers
CREATE TABLE IF NOT EXISTS public.seed_banks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  organization text,
  state text,
  district text,
  latitude numeric(9, 6) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9, 6) CHECK (longitude BETWEEN -180 AND 180),
  varieties_count integer CHECK (varieties_count >= 0),
  contact_info text,
  website text
);

COMMENT ON TABLE public.seed_banks IS 'National, institutional, and community seed banks conserving Indian agrobiodiversity.';

-- ============================================================================
-- Indexes
-- ============================================================================

-- Requested filter & lookup indexes
CREATE INDEX IF NOT EXISTS idx_crop_varieties_crop_type
  ON public.crop_varieties (crop_type);

CREATE INDEX IF NOT EXISTS idx_crop_varieties_origin_state
  ON public.crop_varieties (origin_state);

CREATE INDEX IF NOT EXISTS idx_climate_regions_primary_stress
  ON public.climate_regions (primary_stress);

CREATE INDEX IF NOT EXISTS idx_climate_regions_climate_zone
  ON public.climate_regions (climate_zone);

-- Foreign key and supporting query indexes
CREATE INDEX IF NOT EXISTS idx_variety_region_matches_variety_id
  ON public.variety_region_matches (variety_id);

CREATE INDEX IF NOT EXISTS idx_variety_region_matches_region_id
  ON public.variety_region_matches (region_id);

CREATE INDEX IF NOT EXISTS idx_variety_region_matches_suitability_score
  ON public.variety_region_matches (suitability_score DESC);

CREATE INDEX IF NOT EXISTS idx_climate_regions_state
  ON public.climate_regions (state);

CREATE INDEX IF NOT EXISTS idx_seed_banks_state
  ON public.seed_banks (state);

-- ============================================================================
-- Row Level Security (RLS) & Data API Access
-- Public read-only access for research platform via anon & authenticated roles
-- ============================================================================

ALTER TABLE public.crop_varieties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.climate_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variety_region_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seed_banks ENABLE ROW LEVEL SECURITY;

-- Explicitly expose read-only SELECT access to Supabase Data API roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.crop_varieties TO anon, authenticated;
GRANT SELECT ON public.climate_regions TO anon, authenticated;
GRANT SELECT ON public.variety_region_matches TO anon, authenticated;
GRANT SELECT ON public.seed_banks TO anon, authenticated;

-- Public read-only RLS policies
DROP POLICY IF EXISTS "Allow public read access on crop_varieties" ON public.crop_varieties;
CREATE POLICY "Allow public read access on crop_varieties"
  ON public.crop_varieties
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on climate_regions" ON public.climate_regions;
CREATE POLICY "Allow public read access on climate_regions"
  ON public.climate_regions
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on variety_region_matches" ON public.variety_region_matches;
CREATE POLICY "Allow public read access on variety_region_matches"
  ON public.variety_region_matches
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow public read access on seed_banks" ON public.seed_banks;
CREATE POLICY "Allow public read access on seed_banks"
  ON public.seed_banks
  FOR SELECT
  TO anon, authenticated
  USING (true);
