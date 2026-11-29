-- Add explicit provenance so observed and modeled rows remain distinguishable.

ALTER TABLE public.crop_varieties
  ADD COLUMN IF NOT EXISTS provenance text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS modeled_basis text;

ALTER TABLE public.climate_regions
  ADD COLUMN IF NOT EXISTS provenance text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS modeled_basis text;

ALTER TABLE public.variety_region_matches
  ADD COLUMN IF NOT EXISTS provenance text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS modeled_basis text;

ALTER TABLE public.seed_banks
  ADD COLUMN IF NOT EXISTS provenance text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS modeled_basis text;

CREATE INDEX IF NOT EXISTS idx_crop_varieties_provenance
  ON public.crop_varieties (provenance);

CREATE INDEX IF NOT EXISTS idx_climate_regions_provenance
  ON public.climate_regions (provenance);

CREATE INDEX IF NOT EXISTS idx_variety_region_matches_provenance
  ON public.variety_region_matches (provenance);

CREATE INDEX IF NOT EXISTS idx_seed_banks_provenance
  ON public.seed_banks (provenance);

COMMENT ON COLUMN public.crop_varieties.provenance IS
  'observed, observed_institution, modeled, or legacy';
COMMENT ON COLUMN public.climate_regions.provenance IS
  'observed, modeled, or legacy';
COMMENT ON COLUMN public.variety_region_matches.provenance IS
  'modeled or observed_variety+modeled_region';
COMMENT ON COLUMN public.seed_banks.provenance IS
  'observed_institution, modeled, or legacy';