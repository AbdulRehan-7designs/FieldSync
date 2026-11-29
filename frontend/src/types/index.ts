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
  provenance?: string | null;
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

export interface NearMissVariety {
  variety_id?: string | number | null;
  name: string;
  crop_type?: string | null;
  origin_state?: string | null;
  variety_class?: string | null;
  suitability_score: number;
  threshold_shortfall: number;
  primary_stress_tolerance?: number | null;
  crop_status?: string | null;
  data_confidence?: string | null;
  evidence_sources?: string[];
  top_gaps?: string[];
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
  alternatives?: NearMissVariety[];
  climate_profile?: ClimateProfile | null;
}

export interface CultivationCostResponse {
  available: boolean;
  state: string;
  crop_type: string;
  area_hectares: number;
  cost_basis: string;
  cost_basis_definition: string;
  source_name: string;
  source_url: string;
  data_year?: string | null;
  cost_per_hectare_inr?: number | null;
  estimated_cost_inr?: number | null;
  unavailable_reason?: string | null;
}

/* Matches backend /api/intercrop/plan */

export interface IntercropLand {
  total_hectares: number;
  main_share_pct: number;
  companion_share_pct: number;
  main_hectares: number;
  companion_hectares: number;
}

export interface IntercropVariety {
  variety_id?: string | number | null;
  name: string;
  crop_type?: string | null;
  variety_class?: "Traditional" | "Released" | "Unclassified" | null;
  classification_note?: string | null;
  suitability_score: number;
  data_confidence?: string | null;
  match_reasoning?: string | null;
  evidence_sources?: string[];
  data_gaps?: string[];
  stress_tolerances?: Record<string, number>;
}

export interface IntercropCrop {
  crop: string;
  role: "main" | "companion";
  group: string;
  share_pct: number;
  area_hectares: number;
  fit_score: number;
  water_requirement?: string | null;
  maturity_days?: number | null;
  seasons?: string[];
  varieties: IntercropVariety[];
  cost: CultivationCostResponse;
}

export interface IntercropCompatibility {
  pair_class: string;
  label: string;
  rationale: string;
  score_adjustment: number;
}

export interface IntercropRowLayout {
  ratio_label: string;
  main_rows: number;
  companion_rows: number;
  cycle_rows: number;
  exact: boolean;
  description: string;
}

export interface IntercropPractice {
  title: string;
  detail: string;
  basis: string;
  category?: string;
  applies_to?: string | null;
  steps?: string[];
}

export interface IntercropPlanOption {
  main_crop: string;
  companion_crop: string;
  main_share_pct: number;
  companion_share_pct: number;
  plan_score: number;
  main_fit_score: number;
  companion_fit_score: number;
  crops: IntercropCrop[];
  total_estimated_cost_inr?: number | null;
  blended_cost_per_hectare_inr?: number | null;
  cost_complete: boolean;
  row_layout?: IntercropRowLayout | null;
  compatibility: IntercropCompatibility;
  practices: IntercropPractice[];
  gaps: string[];
}

export interface IntercropPlanResponse {
  status: "ok" | "insufficient_evidence";
  abstain_reason?: string | null;
  region: Record<string, unknown>;
  land: IntercropLand;
  recommended?: IntercropPlanOption | null;
  alternatives: IntercropPlanOption[];
  notes: string[];
}

/* Matches backend VarietySuitabilityResponse */
export interface SuitabilityRegion {
  region_id: string | number;
  name?: string | null;
  state?: string | null;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  primary_stress?: string | null;
  secondary_stresses?: string[];
  vulnerability_score?: number | null;
  avg_rainfall_mm?: number | null;
  suitability_score: number;
  documented: boolean;
  eligible: boolean;
  crop_status?: string | null;
  primary_stress_tolerance?: number | null;
}

export interface VarietySuitabilityResponse {
  variety_id: string | number;
  variety_name: string;
  crop_type?: string | null;
  origin_state?: string | null;
  data_confidence?: string | null;
  evidence_sources: string[];
  stress_tolerances: Record<string, number>;
  minimum_score: number;
  total_regions: number;
  eligible_regions: number;
  documented_regions: number;
  regions: SuitabilityRegion[];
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

/* Matches backend /api/conservation/priority */
export type ConservationAction = "conserve" | "multiply" | "prioritize";

export interface ConservationSummary {
  total_seed_banks: number;
  states_with_seed_bank: number;
  total_varieties: number;
  states_with_varieties: number;
  conserve: number;
  multiply: number;
  prioritize: number;
  unsupported: number;
  strong_tolerance_threshold: number;
}

export interface ConservationStateCoverage {
  state: string;
  seed_banks: number;
  bank_names: string[];
  catalogue_varieties: number;
  strong_tolerance_varieties: number;
  coverage_gap: boolean;
}

export interface ConservationPriorityItem {
  variety_id: string | number;
  name: string;
  crop_type?: string | null;
  origin_state?: string | null;
  origin_district?: string | null;
  variety_class: string;
  data_confidence?: string | null;
  action: ConservationAction;
  priority_score: number;
  max_tolerance?: number | null;
  max_tolerance_stress?: string | null;
  tolerance_profile: Record<string, number>;
  banks_in_state: number;
  bank_names: string[];
  reasons: string[];
  source_reference?: string | null;
}

export interface ConservationCropActions {
  crop: string;
  conserve: number;
  multiply: number;
  prioritize: number;
}

export interface ConservationScoreBand {
  band: string;
  conserve: number;
  multiply: number;
  prioritize: number;
}

export interface ConservationStressCount {
  stress: string;
  varieties: number;
}

export interface ConservationInsights {
  action_by_crop: ConservationCropActions[];
  score_bands: ConservationScoreBand[];
  strongest_stress: ConservationStressCount[];
  confidence_mix: Record<string, number>;
  coverage_gap_states: number;
  coverage_gap_varieties: number;
}

export interface ConservationPriorityResponse {
  summary: ConservationSummary;
  insights: ConservationInsights;
  state_coverage: ConservationStateCoverage[];
  priorities: ConservationPriorityItem[];
  total_priorities: number;
  notes: string[];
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
  variety_class?: "traditional" | "released" | "unclassified";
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

/* ------------------------------------------------------------------ */
/*  Catalogue assistant (RAG)                                          */
/* ------------------------------------------------------------------ */

export type AssistantDocKind = "variety" | "region" | "seed_bank" | "aggregate";

export interface AssistantDoc {
  id: string;
  kind: AssistantDocKind;
  title: string;
  href: string | null;
}

export interface AssistantCitation {
  id: string;
  label: string;
  type: AssistantDocKind;
  href: string | null;
}

export interface AssistantAnswer {
  markdown: string;
  citations: AssistantCitation[];
  fallback: boolean;
}

export interface AssistantStatus {
  configured: boolean;
  provider: string;
  model: string;
  models: string[];
  retriever: string;
  max_message_chars: number;
  corpus: { varieties: number; regions: number; seed_banks: number } | null;
  detail: string | null;
}

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export type AssistantStreamEvent =
  | {
      type: "meta";
      provider: string;
      model: string;
      retriever: string;
      query?: string;
      documents: AssistantDoc[];
    }
  | { type: "answer"; answer: AssistantAnswer }
  | { type: "done" }
  | { type: "error"; detail: string };
