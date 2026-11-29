/* ------------------------------------------------------------------ */
/*  Types aligned to the FastAPI backend response models               */
/* ------------------------------------------------------------------ */

/** Matches backend VarietyRecord (extra="allow") */
export interface CropVariety {
  id: string | number;
  name: string;
  local_names?: string[] | string | null;
  crop_type?: string | null;
  origin_state?: string | null;
  state?: string | null;
  origin_district?: string | null;
  description?: string | null;
  maturity_days?: number | null;
  yield_potential?: string | null;
  water_requirement?: string | null;
  soil_type_preference?: string[] | null;
  growing_seasons?: string[] | string | null;
  season?: string | null;
  nutritional_highlights?: string | null;
  drought_tolerance?: number | null;
  flood_tolerance?: number | null;
  salinity_tolerance?: number | null;
  heat_tolerance?: number | null;
  cold_tolerance?: number | null;
  pest_resistance?: number | null;
  data_confidence?: string | null;         // "High" | "Medium" | "Low" | "Inferred"
  category?: string | null;
  variety_class?: "Traditional" | "Released" | "Unclassified" | null;
  classification_note?: string | null;
  source_reference?: string | null;
  image_url?: string | null;
  created_at?: string | null;
  // extra fields allowed by backend
  [key: string]: unknown;
}

/** Matches backend RegionRecord */
export interface ClimateRegion {
  id: string | number;
  name?: string | null;
  state?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  climate_zone?: string | null;
  primary_stress?: string | null;
  secondary_stresses?: string[] | string | null;
  vulnerability_score?: number | null;
  avg_rainfall_mm?: number | null;
  avg_temperature_c?: number | null;
  soil_types?: string[] | null;
  population_affected?: number | null;
  description?: string | null;
  matched_variety_count?: number | null;
  catalogued_varieties_in_state?: number | null;
  research_priority?: boolean | null;
  [key: string]: unknown;
}

/** Matches backend MatchedVarietySummary */
export interface MatchedVarietySummary {
  variety_id?: string | number | null;
  name: string;
  local_names?: string[];
  crop_type?: string | null;
  origin_state?: string | null;
  variety_class?: "Traditional" | "Released" | "Unclassified" | null;
  classification_note?: string | null;
  suitability_score: number;
  score_breakdown?: Record<string, unknown>;
  match_reasoning: string;
  evidence_sources?: string[];
  data_gaps?: string[];
  data_confidence?: string | null;
  stress_tolerances?: Record<string, number>;
  evidence_status?: EvidenceStatus | null;
  evidence_status_label?: string | null;
  evidence_card?: EvidenceCard | null;
}

/** Matches backend SeedBankRecord */
export interface SeedBank {
  id: string | number;
  name: string;
  organization?: string | null;
  state?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  varieties_count?: number | null;
  contact_info?: string | null;
  website?: string | null;
  [key: string]: unknown;
}

/* ------------------------------------------------------------------ */
/*  Paginated / aggregated response shapes                             */
/* ------------------------------------------------------------------ */

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface RegionListResponse {
  items: ClimateRegion[];
  total: number;
}

export interface VarietyDetailResponse {
  variety: CropVariety;
  stress_tolerances: Record<string, number>;
  evidence_sources: string[];
  data_confidence?: string | null;
  evidence_cards?: EvidenceCard[];
}

export interface RecommendationResponse {
  status: "ok" | "insufficient_evidence";
  abstain_reason?: string | null;
  minimum_score: number;
  target_region: Record<string, unknown>;
  distance_km?: number | null;
  total_evaluated: number;
  total_matched?: number;
  recommendations: MatchedVarietySummary[];
  climate_profile?: ClimateProfile | null;
}

export interface TopVarietyStat {
  id?: string | number | null;
  name: string;
  crop_type?: string | null;
  origin_state?: string | null;
  average_tolerance: number;
  max_tolerance: number;
  stress_tolerances: Record<string, number>;
}

export interface DataQualityMetrics {
  high_confidence_count: number;
  medium_confidence_count: number;
  low_confidence_count: number;
  unspecified_count: number;
  high_confidence_pct: number;
  medium_confidence_pct: number;
  low_confidence_pct: number;
  unspecified_pct: number;
}

export interface StatsData {
  total_varieties: number;
  total_regions: number;
  total_matches: number;
  varieties_by_crop_type: Record<string, number>;
  variety_classes?: Record<string, number>;
  evidence_coverage_pct?: number;
  regions_by_primary_stress: Record<string, number>;
  top_stress_tolerant_varieties: TopVarietyStat[];
  data_quality_metrics: DataQualityMetrics;
}

export interface SeedBankListResponse {
  items: SeedBank[];
  total: number;
}

/* ------------------------------------------------------------------ */
/*  GeoJSON shapes returned by /api/map-data                           */
/* ------------------------------------------------------------------ */

export interface GeoJSONGeometry {
  type: "Point";
  coordinates: [number, number];   // [lon, lat]
}

export interface GeoJSONFeature {
  type: "Feature";
  geometry: GeoJSONGeometry;
  properties: Record<string, unknown>;
}

export interface GeoJSONFeatureCollection {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
}

export interface MapDataResponse {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
  regions: GeoJSONFeatureCollection;
  seed_banks: GeoJSONFeatureCollection;
  summary: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/*  Filter / params helpers used by UI forms                           */
/* ------------------------------------------------------------------ */

export interface VarietyFilters {
  search?: string;
  crop_type?: string[];
  stress_type?: string;         // single stress filter
  min_tolerance?: number;       // 1–5
  season?: string;
  soil_type?: string;
  state?: string;
  variety_class?: "traditional" | "released" | "unclassified" | "";
  page?: number;
  per_page?: number;
}

export interface RecommendationParams {
  state?: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  stress_type?: string;
  soil_type?: string;
  season?: string;
  crop_type?: string;
}

/* ------------------------------------------------------------------ */
/*  Evidence grading                                                   */
/* ------------------------------------------------------------------ */

export type EvidenceStatus = "verified" | "reported" | "inferred" | "unknown";

export interface EvidenceCard {
  variety_id?: string | number | null;
  variety_name: string;
  trait: string;
  trait_key: string;
  status: EvidenceStatus;
  status_label: string;
  status_definition: string;
  status_reason: string;
  tolerance_score?: number | null;
  tolerance_scale?: string | null;
  source: string[];
  source_count: number;
  evaluation_location?: string | null;
  evaluation_year?: number | null;
  confidence?: string | null;
  limitations: string[];
}

/* ------------------------------------------------------------------ */
/*  Regional climate intelligence                                      */
/* ------------------------------------------------------------------ */

export interface MonthlyRainfall {
  month: string;
  mm: number;
}

export interface SeasonalRainfall {
  label: string;
  mm: number;
  share_pct: number;
}

export interface RainfallProfile {
  status: "available" | "unavailable";
  annual_mm?: number | null;
  monthly?: MonthlyRainfall[];
  seasonal?: SeasonalRainfall[];
  monsoon_share_pct?: number | null;
  wettest_month?: MonthlyRainfall | null;
  driest_month?: MonthlyRainfall | null;
  matched_district?: string;
  matched_state?: string;
  source: string;
  note?: string;
  reason?: string;
}

export interface DriestYear {
  year: number;
  annual_mm: number;
  standardized_anomaly: number;
  category: string;
}

export interface DroughtProfile {
  status: "available" | "unavailable";
  indicator?: string;
  subdivision?: string;
  available_years?: string;
  year_count?: number;
  long_term_mean_mm?: number | null;
  variability_cv_pct?: number | null;
  trend_per_decade_mm?: number | null;
  recent_30y_mean_mm?: number | null;
  latest_year?: number;
  latest_annual_mm?: number;
  latest_anomaly_pct?: number | null;
  latest_standardized_anomaly?: number;
  latest_category?: string;
  driest_years?: DriestYear[];
  source: string;
  note?: string;
  reason?: string;
}

export interface TemperatureProfile {
  status: "available" | "unavailable";
  mean_annual_c?: number | null;
  source: string;
  note?: string;
  reason?: string;
}

export interface SoilProfile {
  status: "available" | "unavailable";
  types?: string[];
  source: string;
  note?: string;
  reason?: string;
}

export interface ClimateConcern {
  label: string;
  basis: string;
  source: string;
}

export interface ClimateProfile {
  region_name?: string | null;
  state?: string | null;
  district?: string | null;
  climate_zone?: string | null;
  primary_stress?: string | null;
  secondary_stresses?: string[] | string | null;
  vulnerability_score?: number | null;
  rainfall: RainfallProfile;
  drought: DroughtProfile;
  temperature: TemperatureProfile;
  soil: SoilProfile;
  concerns: ClimateConcern[];
  data_notes: string[];
  sources: string[];
}

/* ------------------------------------------------------------------ */
/*  Biodiversity gap radar                                             */
/* ------------------------------------------------------------------ */

export interface GapVarietyRef {
  id?: string | number | null;
  name: string;
  crop_type?: string | null;
  origin_state?: string | null;
  origin_district?: string | null;
  variety_class?: string | null;
  data_confidence?: string | null;
}

export interface GapCropRef {
  crop: string;
  count: number;
}

export interface GapRegionRef {
  id?: string | number | null;
  name?: string | null;
  state?: string | null;
  district?: string | null;
  primary_stress?: string | null;
  variety_count: number;
}

export interface GapItem {
  id: string;
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  count: number;
  total: number;
  basis: string;
  action: string;
  varieties: GapVarietyRef[];
  crops: GapCropRef[];
  regions: GapRegionRef[];
}

export interface GapAnalysis {
  scope: {
    region_id?: string | number | null;
    region_name?: string | null;
    state?: string | null;
    district?: string | null;
    crop?: string | null;
    primary_stress?: string | null;
    varieties_considered: number;
    traditional_considered: number;
    associated_traditional: number;
  };
  gaps: GapItem[];
  narrative: string;
  data_notes: string[];
}

/* ------------------------------------------------------------------ */
/*  Actionable report                                                  */
/* ------------------------------------------------------------------ */

export interface ReportEvidenceSummary {
  recommendations: number;
  verified: number;
  reported: number;
  inferred: number;
  unknown: number;
  verified_pct: number;
}

export interface ReportResponse {
  generated_at: string;
  scope: GapAnalysis["scope"];
  region: RegionRecordLike;
  crop?: string | null;
  status: "ok" | "insufficient_evidence";
  abstain_reason?: string | null;
  minimum_score: number;
  total_evaluated: number;
  total_matched: number;
  recommendations: MatchedVarietySummary[];
  climate_profile?: ClimateProfile | null;
  evidence_summary: ReportEvidenceSummary;
  gaps: GapAnalysis;
  next_steps: string[];
  data_notes: string[];
}

export interface RegionRecordLike {
  id?: string | number;
  name?: string | null;
  state?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  climate_zone?: string | null;
  primary_stress?: string | null;
  secondary_stresses?: string[] | string | null;
  vulnerability_score?: number | null;
  [key: string]: unknown;
}
