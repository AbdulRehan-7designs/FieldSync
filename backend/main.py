"""FastAPI backend for the AgroSeed Platform."""

from __future__ import annotations

import logging
import math
import os
import threading
import time
from collections import Counter
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any, Literal
from urllib.parse import urlparse

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from postgrest.exceptions import APIError
from pydantic import BaseModel, ConfigDict, Field
from supabase import Client, create_client

from answer import build_citation_lookup, generate_answer
from assistant import (
    DEFAULT_TOP_K,
    MAX_HISTORY_TURNS,
    MAX_MESSAGE_CHARS,
    RETRIEVERS,
    CatalogueIndex,
    build_contents,
    build_context,
    build_index,
    build_system_instruction,
    get_retriever,
    rewrite_query,
    sse_event,
)
from climate_intelligence import build_climate_profile, districts_for_state
from conservation import build_conservation_report
from cultivation_costs import estimate_cultivation_cost
from evidence import build_evidence_card, build_evidence_cards
from gap_analysis import build_gap_analysis
from gemini import DEFAULT_MODEL, stream_content as gemini_stream_content
from intercrop import build_intercrop_plan
from model_errors import ModelProviderError
from openrouter import DEFAULT_MODELS as DEFAULT_OPENROUTER_MODELS
from openrouter import stream_content as openrouter_stream_content
from recommendation_engine import (
    MIN_RECOMMENDATION_SCORE,
    STRESS_TYPES,
    _resolve_target_region,
    build_region_profile,
    build_variety_profile,
    calculate_score_breakdown,
    count_qualifying_matches_fast,
    generate_match_reasoning,
    get_all_stress_tolerances,
    get_confidence_label,
    get_evidence_sources,
    get_recommendations,
    get_stress_tolerance,
    get_variety_class,
    identify_data_gaps,
    normalize_str_list,
    score_pair_core,
    variety_profiles_for,
)

load_dotenv()


def _sanitize_no_proxy() -> None:
    """httpx rejects bracketed IPv6 NO_PROXY entries (e.g. '[::1]') when building proxy mounts."""
    for key in ("NO_PROXY", "no_proxy"):
        raw = os.environ.get(key)
        if raw and "[" in raw:
            os.environ[key] = ",".join(
                part.strip().strip("[]") if part.strip().startswith("[") else part
                for part in raw.split(",")
            )


_sanitize_no_proxy()


def _bypass_proxy_for_supabase() -> None:
    """Send Supabase traffic direct: the ambient HTTP proxy is slow and intermittently
    drops connections, and the database host does not require it."""
    host = urlparse(os.getenv("SUPABASE_URL", "").strip()).hostname
    if not host:
        return
    for key in ("NO_PROXY", "no_proxy"):
        parts = [part.strip() for part in os.environ.get(key, "").split(",") if part.strip()]
        if host not in parts:
            os.environ[key] = ",".join(parts + [host])


_bypass_proxy_for_supabase()

logger = logging.getLogger("agroseed.api")
logging.basicConfig(level=logging.INFO)

StressType = Literal["drought", "flood", "salinity", "heat", "cold"]


# ---------------------------------------------------------------------------
# Pydantic Response Models
# ---------------------------------------------------------------------------


class VarietyRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str | int
    name: str
    local_names: list[str] | str | None = None
    crop_type: str | None = None
    origin_state: str | None = None
    state: str | None = None
    category: str | None = None
    variety_class: str | None = None
    classification_note: str | None = None
    data_confidence: str | None = None


class PaginatedVarietiesResponse(BaseModel):
    items: list[VarietyRecord]
    total: int
    page: int
    per_page: int
    total_pages: int


class VarietyDetailResponse(BaseModel):
    variety: VarietyRecord
    stress_tolerances: dict[str, float]
    evidence_sources: list[str]
    data_confidence: str | None = None
    evidence_cards: list[dict[str, Any]] = Field(default_factory=list)


class RegionRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str | int
    name: str | None = None
    state: str | None = None
    district: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    climate_zone: str | None = None
    primary_stress: str | None = None
    secondary_stresses: list[str] | str | None = None
    vulnerability_score: float | None = None


class RegionListResponse(BaseModel):
    items: list[RegionRecord]
    total: int


class MatchedVarietySummary(BaseModel):
    variety_id: str | int | None = None
    name: str
    local_names: list[str] = Field(default_factory=list)
    crop_type: str | None = None
    origin_state: str | None = None
    variety_class: str | None = None
    classification_note: str | None = None
    provenance: str | None = None
    suitability_score: float
    score_breakdown: dict[str, Any] = Field(default_factory=dict)
    match_reasoning: str
    evidence_sources: list[str] = Field(default_factory=list)
    data_gaps: list[str] = Field(default_factory=list)
    data_confidence: str | None = None
    stress_tolerances: dict[str, float] = Field(default_factory=dict)
    evidence_status: str | None = None
    evidence_status_label: str | None = None
    evidence_card: dict[str, Any] | None = None


class RegionDetailResponse(BaseModel):
    region: RegionRecord
    matched_varieties: list[MatchedVarietySummary]
    total_matches: int
    climate_profile: dict[str, Any] | None = None


class NearMissVariety(BaseModel):
    """A catalogued option below the evidence threshold — shown only as context, never as a recommendation."""

    variety_id: str | int | None = None
    name: str
    crop_type: str | None = None
    origin_state: str | None = None
    variety_class: str | None = None
    suitability_score: float
    threshold_shortfall: float
    primary_stress_tolerance: float | None = None
    crop_status: str | None = None
    data_confidence: str | None = None
    evidence_sources: list[str] = Field(default_factory=list)
    top_gaps: list[str] = Field(default_factory=list)


class RecommendationResponse(BaseModel):
    status: Literal["ok", "insufficient_evidence"] = "ok"
    abstain_reason: str | None = None
    minimum_score: float = MIN_RECOMMENDATION_SCORE
    target_region: dict[str, Any]
    distance_km: float | None = None
    total_evaluated: int
    total_matched: int = 0
    recommendations: list[MatchedVarietySummary]
    alternatives: list[NearMissVariety] = Field(default_factory=list)
    climate_profile: dict[str, Any] | None = None


class CultivationCostResponse(BaseModel):
    available: bool
    state: str
    crop_type: str
    area_hectares: float
    cost_basis: str
    cost_basis_definition: str
    source_name: str
    source_url: str
    data_year: str | None = None
    cost_per_hectare_inr: float | None = None
    estimated_cost_inr: float | None = None
    unavailable_reason: str | None = None


class IntercropLand(BaseModel):
    total_hectares: float
    main_share_pct: float
    companion_share_pct: float
    main_hectares: float
    companion_hectares: float


class IntercropVariety(BaseModel):
    variety_id: str | int | None = None
    name: str
    crop_type: str | None = None
    variety_class: str | None = None
    classification_note: str | None = None
    suitability_score: float
    data_confidence: str | None = None
    match_reasoning: str | None = None
    evidence_sources: list[str] = Field(default_factory=list)
    data_gaps: list[str] = Field(default_factory=list)
    stress_tolerances: dict[str, float] = Field(default_factory=dict)


class IntercropCrop(BaseModel):
    crop: str
    role: Literal["main", "companion"]
    group: str
    share_pct: float
    area_hectares: float
    fit_score: float
    water_requirement: str | None = None
    maturity_days: float | None = None
    seasons: list[str] = Field(default_factory=list)
    varieties: list[IntercropVariety] = Field(default_factory=list)
    cost: CultivationCostResponse


class IntercropCompatibility(BaseModel):
    pair_class: str
    label: str
    rationale: str
    score_adjustment: float


class IntercropRowLayout(BaseModel):
    ratio_label: str
    main_rows: int
    companion_rows: int
    cycle_rows: int
    exact: bool
    description: str


class IntercropPractice(BaseModel):
    title: str
    detail: str
    basis: str
    category: str = "general"
    applies_to: str | None = None
    steps: list[str] = Field(default_factory=list)


class IntercropPlanOption(BaseModel):
    main_crop: str
    companion_crop: str
    main_share_pct: float
    companion_share_pct: float
    plan_score: float
    main_fit_score: float
    companion_fit_score: float
    crops: list[IntercropCrop]
    total_estimated_cost_inr: float | None = None
    blended_cost_per_hectare_inr: float | None = None
    cost_complete: bool
    row_layout: IntercropRowLayout | None = None
    compatibility: IntercropCompatibility
    practices: list[IntercropPractice] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)


class IntercropPlanResponse(BaseModel):
    status: Literal["ok", "insufficient_evidence"] = "ok"
    abstain_reason: str | None = None
    region: dict[str, Any]
    land: IntercropLand
    recommended: IntercropPlanOption | None = None
    alternatives: list[IntercropPlanOption] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class GapScope(BaseModel):
    region_id: str | int | None = None
    region_name: str | None = None
    state: str | None = None
    district: str | None = None
    crop: str | None = None
    primary_stress: str | None = None
    varieties_considered: int
    traditional_considered: int
    associated_traditional: int


class GapItem(BaseModel):
    id: str
    title: str
    description: str
    severity: str
    count: int
    total: int
    basis: str
    action: str
    varieties: list[dict[str, Any]] = Field(default_factory=list)
    crops: list[dict[str, Any]] = Field(default_factory=list)
    regions: list[dict[str, Any]] = Field(default_factory=list)


class GapAnalysisResponse(BaseModel):
    scope: GapScope
    gaps: list[GapItem]
    narrative: str
    data_notes: list[str] = Field(default_factory=list)


class ReportResponse(BaseModel):
    generated_at: str
    scope: dict[str, Any]
    region: dict[str, Any]
    crop: str | None = None
    status: Literal["ok", "insufficient_evidence"]
    abstain_reason: str | None = None
    minimum_score: float
    total_evaluated: int
    total_matched: int
    recommendations: list[MatchedVarietySummary]
    climate_profile: dict[str, Any] | None = None
    evidence_summary: dict[str, Any]
    gaps: GapAnalysisResponse
    next_steps: list[str]
    data_notes: list[str] = Field(default_factory=list)


class TopVarietyStat(BaseModel):
    id: str | int | None = None
    name: str
    crop_type: str | None = None
    origin_state: str | None = None
    average_tolerance: float
    max_tolerance: float
    stress_tolerances: dict[str, float]


class DataQualityMetrics(BaseModel):
    high_confidence_count: int
    medium_confidence_count: int
    low_confidence_count: int
    unspecified_count: int
    high_confidence_pct: float
    medium_confidence_pct: float
    low_confidence_pct: float
    unspecified_pct: float


class StatsResponse(BaseModel):
    total_varieties: int
    total_regions: int
    total_matches: int
    varieties_by_crop_type: dict[str, int]
    variety_classes: dict[str, int]
    evidence_coverage_pct: float
    regions_by_primary_stress: dict[str, int]
    top_stress_tolerant_varieties: list[TopVarietyStat]
    data_quality_metrics: DataQualityMetrics


class SeedBankRecord(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str | int
    name: str
    state: str | None = None
    district: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class SeedBankListResponse(BaseModel):
    items: list[SeedBankRecord]
    total: int


class ConservationSummary(BaseModel):
    total_seed_banks: int
    states_with_seed_bank: int
    total_varieties: int
    states_with_varieties: int
    conserve: int
    multiply: int
    prioritize: int
    unsupported: int
    strong_tolerance_threshold: float


class ConservationStateCoverage(BaseModel):
    state: str
    seed_banks: int
    bank_names: list[str]
    catalogue_varieties: int
    strong_tolerance_varieties: int
    coverage_gap: bool


class ConservationPriorityItem(BaseModel):
    variety_id: str | int
    name: str
    crop_type: str | None = None
    origin_state: str | None = None
    origin_district: str | None = None
    variety_class: str
    data_confidence: str | None = None
    action: Literal["conserve", "multiply", "prioritize"]
    priority_score: int
    max_tolerance: float | None = None
    max_tolerance_stress: str | None = None
    tolerance_profile: dict[str, float]
    banks_in_state: int
    bank_names: list[str]
    reasons: list[str]
    source_reference: str | None = None


class ConservationCropActions(BaseModel):
    crop: str
    conserve: int
    multiply: int
    prioritize: int


class ConservationScoreBand(BaseModel):
    band: str
    conserve: int
    multiply: int
    prioritize: int


class ConservationStressCount(BaseModel):
    stress: str
    varieties: int


class ConservationInsights(BaseModel):
    action_by_crop: list[ConservationCropActions]
    score_bands: list[ConservationScoreBand]
    strongest_stress: list[ConservationStressCount]
    confidence_mix: dict[str, int]
    coverage_gap_states: int
    coverage_gap_varieties: int


class ConservationPriorityResponse(BaseModel):
    summary: ConservationSummary
    insights: ConservationInsights
    state_coverage: list[ConservationStateCoverage]
    priorities: list[ConservationPriorityItem]
    total_priorities: int
    notes: list[str]


class GeoJSONGeometry(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: list[float]


class GeoJSONFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: GeoJSONGeometry
    properties: dict[str, Any]


class GeoJSONFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[GeoJSONFeature]


class MapDataResponse(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[GeoJSONFeature]
    regions: GeoJSONFeatureCollection
    seed_banks: GeoJSONFeatureCollection
    summary: dict[str, int]


class SuitabilityRegion(BaseModel):
    region_id: str | int
    name: str | None = None
    state: str | None = None
    district: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    primary_stress: str | None = None
    secondary_stresses: list[str] = Field(default_factory=list)
    vulnerability_score: float | None = None
    avg_rainfall_mm: float | None = None
    suitability_score: float
    documented: bool
    eligible: bool
    crop_status: str | None = None
    primary_stress_tolerance: float | None = None


class VarietySuitabilityResponse(BaseModel):
    variety_id: str | int
    variety_name: str
    crop_type: str | None = None
    origin_state: str | None = None
    data_confidence: str | None = None
    evidence_sources: list[str] = Field(default_factory=list)
    stress_tolerances: dict[str, float] = Field(default_factory=dict)
    minimum_score: float = MIN_RECOMMENDATION_SCORE
    total_regions: int
    eligible_regions: int
    documented_regions: int
    regions: list[SuitabilityRegion]


# ---------------------------------------------------------------------------
# FastAPI App & Supabase Client
# ---------------------------------------------------------------------------

app = FastAPI(
    title="FIELDSYNC API",
    description="Evidence-first platform mapping India's traditional seed varieties to climate-stressed regions (PS 1803).",
    version="1.1.0",
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
if "http://localhost:3000" in cors_origins and "http://127.0.0.1:3000" not in cors_origins:
    cors_origins.append("http://127.0.0.1:3000")
if "http://127.0.0.1:3000" in cors_origins and "http://localhost:3000" not in cors_origins:
    cors_origins.append("http://localhost:3000")

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Create and cache a Supabase client from environment configuration."""
    url = os.getenv("SUPABASE_URL", "").strip()
    key = (
        os.getenv("SUPABASE_ANON_KEY", "").strip()
        or os.getenv("SUPABASE_KEY", "").strip()
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    )
    if (
        not url
        or not key
        or url.lower().startswith("your-")
        or "your-project-ref" in url.lower()
        or key.lower().startswith("your-")
    ):
        raise HTTPException(
            status_code=503,
            detail="Supabase credentials are not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_KEY).",
        )
    try:
        return create_client(url, key)
    except Exception as exc:
        logger.exception("Failed to initialize Supabase client")
        raise HTTPException(status_code=503, detail=f"Supabase initialization error: {exc}") from exc


# ---------------------------------------------------------------------------
# Database Helpers
# ---------------------------------------------------------------------------


def _fetch_all_rows(client: Client, table_name: str, batch_size: int = 1000) -> list[dict[str, Any]]:
    """Fetch all rows from a Supabase table using range pagination."""
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        response = client.table(table_name).select("*").range(offset, offset + batch_size - 1).execute()
        batch = response.data or []
        rows.extend(batch)
        if len(batch) < batch_size:
            break
        offset += batch_size
    return rows


_CATALOG_CACHE: dict[tuple[str, ...], tuple[list[dict[str, Any]], float]] = {}
_CATALOG_LOCK = threading.Lock()
_CATALOG_TTL_SECONDS = 300.0
_CATALOG_REFRESHING: set[tuple[str, ...]] = set()


def _fetch_from_first_available_table(client: Client, candidates: tuple[str, ...]) -> list[dict[str, Any]]:
    """Try candidate table names in order and return rows from the first existing table.

    Results are memoized and refreshed in the background: every endpoint needs the
    full catalogue, and the catalogue only changes when a load job runs.
    """
    cached = _CATALOG_CACHE.get(candidates)
    if cached:
        rows, fetched_at = cached
        if time.monotonic() - fetched_at >= _CATALOG_TTL_SECONDS and candidates not in _CATALOG_REFRESHING:
            _CATALOG_REFRESHING.add(candidates)
            threading.Thread(
                target=_refresh_catalog, args=(client, candidates), daemon=True
            ).start()
        return rows

    with _CATALOG_LOCK:
        cached = _CATALOG_CACHE.get(candidates)
        if cached:
            return cached[0]
        rows = _fetch_table_uncached(client, candidates)
        _CATALOG_CACHE[candidates] = (rows, time.monotonic())
        return rows


def _refresh_catalog(client: Client, candidates: tuple[str, ...]) -> None:
    try:
        rows = _fetch_table_uncached(client, candidates)
        _CATALOG_CACHE[candidates] = (rows, time.monotonic())
    except Exception:
        logger.warning("Background catalogue refresh failed for %s", candidates, exc_info=True)
    finally:
        _CATALOG_REFRESHING.discard(candidates)


def _fetch_table_uncached(client: Client, candidates: tuple[str, ...]) -> list[dict[str, Any]]:
    last_error: Exception | None = None
    for table_name in candidates:
        try:
            return _fetch_all_rows(client, table_name)
        except APIError as exc:
            last_error = exc
            # PGRST205 / 42P01 indicate missing table in schema cache or Postgres
            err_text = str(exc)
            if "PGRST205" in err_text or "42P01" in err_text or "Could not find the table" in err_text:
                continue
            raise HTTPException(status_code=502, detail=f"Database query error on '{table_name}': {exc}") from exc
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Database error on '{table_name}': {exc}") from exc

    raise HTTPException(
        status_code=500,
        detail=f"None of the expected tables {candidates} were found in Supabase: {last_error}",
    )


def _fetch_by_id(client: Client, candidates: tuple[str, ...], record_id: str) -> dict[str, Any] | None:
    """Fetch a single row by id from the first available candidate table."""
    for table_name in candidates:
        try:
            response = client.table(table_name).select("*").eq("id", record_id).limit(1).execute()
            data = response.data or []
            return data[0] if data else None
        except APIError as exc:
            err_text = str(exc)
            if "PGRST205" in err_text or "42P01" in err_text or "Could not find the table" in err_text:
                continue
            # Invalid UUID/int syntax for id should behave as 404
            if "22P02" in err_text:
                return None
            raise HTTPException(status_code=502, detail=f"Database query error on '{table_name}': {exc}") from exc
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Database error on '{table_name}': {exc}") from exc
    return None


def _matches_text_filter(field_value: Any, target: str) -> bool:
    """Case-insensitive substring/list check across scalar strings or lists."""
    needle = target.strip().lower()
    if not needle:
        return True
    items = normalize_str_list(field_value)
    return any(needle in item for item in items)


def _variety_states(variety: dict[str, Any]) -> list[str]:
    return normalize_str_list(
        variety.get("origin_state")
        or variety.get("state")
        or variety.get("states")
        or variety.get("regions_grown")
    )


def _variety_seasons(variety: dict[str, Any]) -> list[str]:
    return normalize_str_list(
        variety.get("growing_seasons")
        or variety.get("seasons")
        or variety.get("season")
    )


def _variety_soils(variety: dict[str, Any]) -> list[str]:
    return normalize_str_list(
        variety.get("suitable_soils")
        or variety.get("soil_type_preference")
        or variety.get("soil_types")
        or variety.get("soil_type")
    )


def _region_vulnerability(region: dict[str, Any]) -> float | None:
    val = region.get("vulnerability_score")
    if val is None:
        val = region.get("vulnerability_index")
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return float(val)
    return None


def _evidence_for_region(
    variety: dict[str, Any],
    region: dict[str, Any],
) -> dict[str, Any] | None:
    primary_stress = str(region.get("primary_stress") or "").strip().lower()
    if not primary_stress:
        return None
    return build_evidence_card(variety, primary_stress, region)


def _match_varieties_for_region(
    region: dict[str, Any],
    varieties: list[dict[str, Any]],
    min_score: float = MIN_RECOMMENDATION_SCORE,
    limit: int = 20,
) -> list[MatchedVarietySummary]:
    """Compute and sort evidence-qualified matches for a given climate region."""
    region_profile = build_region_profile(region)
    candidates: list[tuple[float, dict[str, Any]]] = []
    for variety in varieties:
        total, primary_tol, crop_status = score_pair_core(
            build_variety_profile(variety), region_profile
        )
        if total < min_score or primary_tol is None or crop_status == "mismatch":
            continue
        candidates.append((total, variety))

    candidates.sort(key=lambda item: item[0], reverse=True)

    matches: list[MatchedVarietySummary] = []
    for score, variety in candidates[:limit]:
        breakdown = calculate_score_breakdown(variety, region)
        variety_class, classification_note = get_variety_class(variety)
        card = _evidence_for_region(variety, region)
        matches.append(
            MatchedVarietySummary(
                variety_id=variety.get("id"),
                name=variety.get("name", "Unknown Variety"),
                local_names=normalize_str_list(variety.get("local_names")),
                crop_type=variety.get("crop_type"),
                origin_state=variety.get("origin_state") or variety.get("state"),
                variety_class=variety_class,
                classification_note=classification_note,
                provenance=variety.get("provenance"),
                suitability_score=score,
                score_breakdown=breakdown,
                match_reasoning=generate_match_reasoning(variety, region, score),
                evidence_sources=get_evidence_sources(variety),
                data_gaps=identify_data_gaps(variety, region),
                data_confidence=get_confidence_label(variety),
                stress_tolerances=get_all_stress_tolerances(variety),
                evidence_status=card["status"] if card else None,
                evidence_status_label=card["status_label"] if card else None,
                evidence_card=card,
            )
        )

    return matches


def _with_classification(row: dict[str, Any]) -> dict[str, Any]:
    variety_class, classification_note = get_variety_class(row)
    return {**row, "variety_class": variety_class, "classification_note": classification_note}


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Lightweight health check endpoint."""
    return {"status": "ok", "service": "agro-seed-platform"}


@app.get("/api/varieties", response_model=PaginatedVarietiesResponse, tags=["Varieties"])
def list_varieties(
    crop_type: str | None = Query(default=None, description="Filter by crop type (e.g. rice, millet, wheat)"),
    stress_type: StressType | None = Query(default=None, description="Stress trait to filter on"),
    min_tolerance: int | None = Query(default=None, ge=1, le=5, description="Minimum tolerance rating (1-5)"),
    min_drought_tolerance: int | None = Query(default=None, ge=1, le=5),
    min_flood_tolerance: int | None = Query(default=None, ge=1, le=5),
    min_salinity_tolerance: int | None = Query(default=None, ge=1, le=5),
    min_heat_tolerance: int | None = Query(default=None, ge=1, le=5),
    min_cold_tolerance: int | None = Query(default=None, ge=1, le=5),
    min_pest_resistance: int | None = Query(default=None, ge=1, le=5),
    state: str | None = Query(default=None, description="Filter by origin or growing state"),
    season: str | None = Query(default=None, description="Filter by growing season (kharif, rabi, zaid)"),
    soil_type: str | None = Query(default=None, description="Filter by compatible soil type"),
    variety_class: Literal["traditional", "released", "unclassified"] | None = Query(
        default=None,
        description="Filter by conservation class: traditional landraces vs released cultivars",
    ),
    search: str | None = Query(default=None, description="Text search on variety name and local names"),
    page: int = Query(default=1, ge=1, description="Page number (1-indexed)"),
    per_page: int = Query(default=20, ge=1, le=100, description="Items per page"),
) -> PaginatedVarietiesResponse:
    """List traditional seed varieties with multi-attribute filtering and pagination."""
    client = get_supabase_client()
    all_varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    crop_types = {
        value.strip().lower()
        for value in (crop_type or "").split(",")
        if value.strip()
    }
    tolerance_filters = {
        "drought": min_drought_tolerance,
        "flood": min_flood_tolerance,
        "salinity": min_salinity_tolerance,
        "heat": min_heat_tolerance,
        "cold": min_cold_tolerance,
        "pest": min_pest_resistance,
    }

    filtered: list[dict[str, Any]] = []
    search_needle = search.strip().lower() if search else ""

    for v in all_varieties:
        if variety_class and get_variety_class(v)[0].lower() != variety_class:
            continue

        if crop_types and str(v.get("crop_type") or "").strip().lower() not in crop_types:
            continue

        if any(
            threshold is not None
            and (
                (tolerance := get_stress_tolerance(v, stress)) is None
                or tolerance < threshold
            )
            for stress, threshold in tolerance_filters.items()
        ):
            continue

        if stress_type:
            tol = get_stress_tolerance(v, stress_type)
            threshold = float(min_tolerance) if min_tolerance is not None else 3.0
            if tol is None or tol < threshold:
                continue
        elif min_tolerance is not None:
            tols = get_all_stress_tolerances(v)
            if not tols or max(tols.values()) < float(min_tolerance):
                continue

        if state and not _matches_text_filter(_variety_states(v), state):
            continue

        if season and not _matches_text_filter(_variety_seasons(v), season):
            continue

        if soil_type and not _matches_text_filter(_variety_soils(v), soil_type):
            continue

        if search_needle:
            name_match = search_needle in str(v.get("name") or "").lower()
            local_match = any(search_needle in ln for ln in normalize_str_list(v.get("local_names")))
            if not (name_match or local_match):
                continue

        filtered.append(v)

    total = len(filtered)
    total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 0
    start = (page - 1) * per_page
    end = start + per_page
    page_items = filtered[start:end]

    return PaginatedVarietiesResponse(
        items=[VarietyRecord.model_validate(_with_classification(item)) for item in page_items],
        total=total,
        page=page,
        per_page=per_page,
        total_pages=total_pages,
    )


@app.get("/api/varieties/{variety_id}", response_model=VarietyDetailResponse, tags=["Varieties"])
def get_variety(variety_id: str) -> VarietyDetailResponse:
    """Retrieve a single seed variety with full agronomic and provenance details."""
    client = get_supabase_client()
    record = _fetch_by_id(client, ("crop_varieties", "varieties", "seed_varieties"), variety_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Variety '{variety_id}' not found.")

    return VarietyDetailResponse(
        variety=VarietyRecord.model_validate(_with_classification(record)),
        stress_tolerances=get_all_stress_tolerances(record),
        evidence_sources=get_evidence_sources(record),
        data_confidence=get_confidence_label(record),
        evidence_cards=build_evidence_cards(record),
    )


@app.get(
    "/api/varieties/{variety_id}/suitability",
    response_model=VarietySuitabilityResponse,
    tags=["Varieties"],
)
def get_variety_suitability(variety_id: str) -> VarietySuitabilityResponse:
    """Rank catalogued climate regions by how well each fits one variety.

    Eligibility uses the same rules as /api/recommend: a documented primary-stress
    tolerance, a non-mismatched regional crop, and a score at or above the
    evidence threshold. Ineligible regions stay visible with their score so the
    map can distinguish "no evidence" from "poor fit".
    """
    client = get_supabase_client()
    variety = _fetch_by_id(client, ("crop_varieties", "varieties", "seed_varieties"), variety_id)
    if variety is None:
        raise HTTPException(status_code=404, detail=f"Variety '{variety_id}' not found.")
    regions = _fetch_from_first_available_table(client, ("climate_regions", "regions"))

    ranked: list[tuple[bool, bool, float, dict[str, Any], dict[str, Any]]] = []
    for region in regions:
        lat = region.get("latitude")
        lon = region.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue
        breakdown = calculate_score_breakdown(variety, region)
        documented = breakdown["primary_stress_tolerance"] is not None
        crop_status = breakdown["region_crop_status"]
        eligible = bool(
            documented
            and crop_status != "mismatch"
            and breakdown["total"] >= MIN_RECOMMENDATION_SCORE
        )
        ranked.append((eligible, documented, float(breakdown["total"]), region, breakdown))

    ranked.sort(key=lambda item: (item[0], item[1], item[2]), reverse=True)

    region_rows: list[SuitabilityRegion] = []
    for eligible, documented, total, region, breakdown in ranked:
        region_rows.append(
            SuitabilityRegion(
                region_id=region.get("id"),
                name=region.get("name") or region.get("district") or region.get("state"),
                state=region.get("state"),
                district=region.get("district"),
                latitude=float(region["latitude"]),
                longitude=float(region["longitude"]),
                primary_stress=region.get("primary_stress"),
                secondary_stresses=normalize_str_list(
                    region.get("secondary_stresses") or region.get("secondary_stress")
                ),
                vulnerability_score=_region_vulnerability(region),
                avg_rainfall_mm=region.get("avg_rainfall_mm"),
                suitability_score=round(total, 2),
                documented=documented,
                eligible=eligible,
                crop_status=breakdown["region_crop_status"],
                primary_stress_tolerance=breakdown["primary_stress_tolerance"],
            )
        )

    return VarietySuitabilityResponse(
        variety_id=variety.get("id", variety_id),
        variety_name=variety.get("name", "Unknown Variety"),
        crop_type=variety.get("crop_type"),
        origin_state=variety.get("origin_state") or variety.get("state"),
        data_confidence=get_confidence_label(variety),
        evidence_sources=get_evidence_sources(variety),
        stress_tolerances=get_all_stress_tolerances(variety),
        minimum_score=MIN_RECOMMENDATION_SCORE,
        total_regions=len(region_rows),
        eligible_regions=sum(1 for r in region_rows if r.eligible),
        documented_regions=sum(1 for r in region_rows if r.documented),
        regions=region_rows,
    )


@app.get("/api/regions", response_model=RegionListResponse, tags=["Regions"])
def list_regions(
    state: str | None = Query(default=None, description="Filter by Indian state"),
    primary_stress: StressType | None = Query(default=None, description="Filter by primary climate stress"),
    climate_zone: str | None = Query(default=None, description="Filter by agro-climatic zone"),
    min_vulnerability: float | None = Query(default=None, ge=0, description="Minimum vulnerability score"),
) -> RegionListResponse:
    """List climate-stressed regions with optional filtering."""
    client = get_supabase_client()
    all_regions = _fetch_from_first_available_table(client, ("climate_regions", "regions"))

    filtered: list[dict[str, Any]] = []
    for r in all_regions:
        if state and not _matches_text_filter(r.get("state"), state):
            continue
        if primary_stress and str(r.get("primary_stress") or "").strip().lower() != primary_stress:
            continue
        if climate_zone and not _matches_text_filter(r.get("climate_zone"), climate_zone):
            continue
        if min_vulnerability is not None:
            vuln = _region_vulnerability(r)
            if vuln is None or vuln < min_vulnerability:
                continue
        filtered.append(r)

    return RegionListResponse(
        items=[RegionRecord.model_validate(item) for item in filtered],
        total=len(filtered),
    )


@app.get("/api/districts", response_model=list[str], tags=["Regions"])
def list_districts(
    state: str = Query(min_length=1, description="Indian state or union territory"),
) -> list[str]:
    """List districts available in the bundled IMD rainfall dataset for a state."""
    return districts_for_state(state)


@app.get("/api/regions/{region_id}", response_model=RegionDetailResponse, tags=["Regions"])
def get_region(region_id: str) -> RegionDetailResponse:
    """Get a single climate-stressed region along with matched traditional seed varieties."""
    client = get_supabase_client()
    region = _fetch_by_id(client, ("climate_regions", "regions"), region_id)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Region '{region_id}' not found.")

    varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    matched = _match_varieties_for_region(region, varieties, limit=25)

    return RegionDetailResponse(
        region=RegionRecord.model_validate(region),
        matched_varieties=matched,
        total_matches=len(matched),
        climate_profile=build_climate_profile(region),
    )


def _recommendation_model(
    rec: dict[str, Any],
    region: dict[str, Any],
) -> MatchedVarietySummary:
    card = _evidence_for_region(rec["variety"], region)
    return MatchedVarietySummary(
        variety_id=rec["variety_id"],
        name=rec["name"],
        local_names=rec["local_names"],
        crop_type=rec["crop_type"],
        origin_state=rec["origin_state"],
        variety_class=rec.get("variety_class"),
        classification_note=rec.get("classification_note"),
        provenance=rec["variety"].get("provenance"),
        suitability_score=rec["suitability_score"],
        score_breakdown=rec["score_breakdown"],
        match_reasoning=rec["match_reasoning"],
        evidence_sources=rec["evidence_sources"],
        data_gaps=rec["data_gaps"],
        data_confidence=rec["data_confidence"],
        stress_tolerances=rec["stress_tolerances"],
        evidence_status=card["status"] if card else None,
        evidence_status_label=card["status_label"] if card else None,
        evidence_card=card,
    )


def _profile_for_region(region: dict[str, Any]) -> dict[str, Any] | None:
    if not (region.get("state") or region.get("district") or region.get("primary_stress")):
        return None
    return build_climate_profile(region)


def _resolve_region_for_request(
    regions_data: list[dict[str, Any]],
    filters: dict[str, Any],
) -> dict[str, Any]:
    """Resolve a region for profile/gap endpoints, keeping only real geography."""
    target, _ = _resolve_target_region(regions_data, filters)
    if not (target.get("state") or target.get("district")):
        target.pop("name", None)
    return target


@app.get("/api/recommend", response_model=RecommendationResponse, tags=["Recommendations"])
def recommend_varieties(
    latitude: float | None = Query(default=None, ge=-90, le=90, description="Location latitude"),
    longitude: float | None = Query(default=None, ge=-180, le=180, description="Location longitude"),
    state: str | None = Query(default=None, description="Target state"),
    district: str | None = Query(default=None, description="Target district"),
    stress_type: StressType | None = Query(default=None, description="Primary climate stress"),
    soil_type: str | None = Query(default=None, description="Dominant soil type"),
    season: str | None = Query(default=None, description="Target growing season"),
    crop_type: str | None = Query(default=None, description="Restrict recommendations to a crop type"),
    variety_class: Literal["traditional", "released", "unclassified"] | None = Query(
        default=None, description="Restrict recommendations to a variety class"
    ),
) -> RecommendationResponse:
    """Recommend top 10 traditional seed varieties for a location or climate-stress profile."""
    client = get_supabase_client()
    regions_data = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    varieties_data = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )

    filters = {
        "latitude": latitude,
        "longitude": longitude,
        "state": state,
        "district": district,
        "stress_type": stress_type,
        "soil_type": soil_type,
        "season": season,
        "crop_type": crop_type,
        "variety_class": variety_class,
        "limit": 10,
    }
    result = get_recommendations(regions_data, varieties_data, filters)

    recommendations = [
        _recommendation_model(rec, result["target_region"])
        for rec in result["recommendations"]
    ]

    return RecommendationResponse(
        status=result["status"],
        abstain_reason=result["abstain_reason"],
        minimum_score=result["minimum_score"],
        target_region=result["target_region"],
        distance_km=result["distance_km"],
        total_evaluated=result["total_evaluated"],
        total_matched=result["total_matched"],
        recommendations=recommendations,
        alternatives=[NearMissVariety(**alt) for alt in result.get("alternatives", [])],
        climate_profile=_profile_for_region(result["target_region"]),
    )


@app.get(
    "/api/cultivation-cost",
    response_model=CultivationCostResponse,
    tags=["Recommendations"],
)
def get_cultivation_cost(
    state: str = Query(..., min_length=1, description="Growing state"),
    crop_type: str = Query(..., min_length=1, description="Planner crop name"),
    area_hectares: float = Query(..., gt=0, allow_inf_nan=False),
) -> CultivationCostResponse:
    """Scale the latest available state/crop C2 cost benchmark to the requested area."""
    return CultivationCostResponse(
        **estimate_cultivation_cost(state.strip(), crop_type.strip(), area_hectares)
    )


@app.get(
    "/api/intercrop/plan",
    response_model=IntercropPlanResponse,
    tags=["Planning"],
)
def plan_intercrop(
    state: str = Query(..., min_length=1, description="Growing state"),
    district: str | None = Query(default=None, description="District for the regional profile"),
    stress_type: StressType | None = Query(default=None, description="Override the region's primary stress"),
    soil_type: str | None = Query(default=None, description="Dominant soil type"),
    season: str | None = Query(default=None, description="Target growing season"),
    total_area_hectares: float = Query(..., gt=0, allow_inf_nan=False),
    main_share_pct: float = Query(
        default=60.0,
        ge=50.0,
        le=90.0,
        allow_inf_nan=False,
        description="Share of the block assigned to the main crop",
    ),
) -> IntercropPlanResponse:
    """Rank traditional crop mixes for a region and split the land by ratio."""
    client = get_supabase_client()
    regions_data = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    varieties_data = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    plan = build_intercrop_plan(
        regions_data,
        varieties_data,
        state=state.strip(),
        district=(district or "").strip() or None,
        season=(season or "").strip() or None,
        soil_type=(soil_type or "").strip() or None,
        total_area_hectares=total_area_hectares,
        main_share_pct=main_share_pct,
        stress_type=stress_type,
    )
    return IntercropPlanResponse(**plan)


@app.get("/api/gaps", response_model=GapAnalysisResponse, tags=["Gap Analysis"])
def get_biodiversity_gaps(
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    state: str | None = Query(default=None, description="Optional state scope"),
    district: str | None = Query(default=None, description="Optional district scope"),
    stress_type: StressType | None = Query(default=None, description="Reference stress for the primary gap"),
    crop_type: str | None = Query(default=None, description="Optional crop scope"),
) -> GapAnalysisResponse:
    """Return a biodiversity and research gap radar for the catalogue or a region."""
    client = get_supabase_client()
    regions_data = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    varieties_data = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )

    region = _resolve_region_for_request(
        regions_data,
        {
            "latitude": latitude,
            "longitude": longitude,
            "state": state,
            "district": district,
            "stress_type": stress_type,
        },
    )
    analysis = build_gap_analysis(
        varieties_data,
        regions_data,
        region=region or None,
        crop=crop_type,
        stress=stress_type,
    )
    return GapAnalysisResponse(**analysis)


@app.get("/api/report", response_model=ReportResponse, tags=["Report"])
def get_regional_report(
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    state: str | None = Query(default=None),
    district: str | None = Query(default=None),
    stress_type: StressType | None = Query(default=None),
    soil_type: str | None = Query(default=None),
    season: str | None = Query(default=None),
    crop_type: str | None = Query(default=None),
) -> ReportResponse:
    """Compose a regional biodiversity report from live catalogue data."""
    client = get_supabase_client()
    regions_data = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    varieties_data = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )

    filters = {
        "latitude": latitude,
        "longitude": longitude,
        "state": state,
        "district": district,
        "stress_type": stress_type,
        "soil_type": soil_type,
        "season": season,
        "crop_type": crop_type,
        "limit": 10,
    }
    result = get_recommendations(regions_data, varieties_data, filters)
    target_region = result["target_region"]
    recommendations = [
        _recommendation_model(rec, target_region) for rec in result["recommendations"]
    ]

    gap_region = _resolve_region_for_request(regions_data, filters)
    gap_analysis = build_gap_analysis(
        varieties_data,
        regions_data,
        region=gap_region or None,
        crop=crop_type,
        stress=stress_type or target_region.get("primary_stress"),
    )

    status_counts = Counter(rec.evidence_status or "unknown" for rec in recommendations)
    total_recs = len(recommendations)
    evidence_summary = {
        "recommendations": total_recs,
        "verified": status_counts["verified"],
        "reported": status_counts["reported"],
        "inferred": status_counts["inferred"],
        "unknown": status_counts["unknown"],
        "verified_pct": round((status_counts["verified"] / total_recs) * 100.0, 1) if total_recs else 0.0,
    }

    primary_stress = str(
        stress_type or target_region.get("primary_stress") or "drought"
    ).lower()
    missing_gap = next(
        (gap for gap in gap_analysis["gaps"] if gap["id"] == "missing_primary_stress_evidence"),
        None,
    )
    region_label = (
        state or target_region.get("state") or "the selected region"
    )
    if recommendations:
        next_steps = [
            f"Validate the shortlisted varieties with the {region_label} KVK/SAU and any listed seed bank before procurement.",
            "Request accession passports and verify each cited reference with the originating institution.",
        ]
        if missing_gap and missing_gap.get("count"):
            next_steps.append(
                f"Document {primary_stress} response for the {missing_gap['count']} traditional record(s) "
                "flagged in the biodiversity gap radar."
            )
    else:
        next_steps = [
            "Broaden the crop or stress filter, or fund trait screening for this region; no variety currently clears the evidence threshold.",
            "Use the gap radar to choose which trait records to document first.",
        ]
    next_steps.append("Treat this report as a documented evidence snapshot; field validation remains necessary.")

    profile = _profile_for_region(target_region)
    data_notes = [
        "Report generated from the current catalogue; observed and modeled rows are "
        "distinguished by the provenance field. Modeled rows are estimates, not field trials.",
    ]
    if profile:
        data_notes.extend(profile.get("data_notes", []))
    data_notes.extend(gap_analysis.get("data_notes", []))

    return ReportResponse(
        generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        scope=gap_analysis["scope"],
        region=target_region,
        crop=crop_type,
        status=result["status"],
        abstain_reason=result["abstain_reason"],
        minimum_score=result["minimum_score"],
        total_evaluated=result["total_evaluated"],
        total_matched=result["total_matched"],
        recommendations=recommendations,
        climate_profile=profile,
        evidence_summary=evidence_summary,
        gaps=GapAnalysisResponse(**gap_analysis),
        next_steps=next_steps,
        data_notes=data_notes,
    )


_REGION_MATCH_CACHE: dict[str, Any] = {
    "key": None, "at": 0.0, "counts": {}, "refreshing": False,
}
_REGION_MATCH_LOCK = threading.Lock()
_REGION_MATCH_TTL_SECONDS = 600.0


def _region_match_counts(
    varieties: list[dict[str, Any]], regions: list[dict[str, Any]]
) -> dict[str, int]:
    """Evidence-qualified match count per region, memoized across stats and map calls."""
    key = (
        len(varieties),
        len(regions),
        regions[0].get("id") if regions else None,
        regions[-1].get("id") if regions else None,
    )
    cached = _REGION_MATCH_CACHE
    if cached["key"] == key and cached["counts"]:
        if time.monotonic() - cached["at"] >= _REGION_MATCH_TTL_SECONDS and not cached["refreshing"]:
            cached["refreshing"] = True
            threading.Thread(
                target=_refresh_region_match_counts, args=(varieties, regions, key), daemon=True
            ).start()
        return cached["counts"]

    with _REGION_MATCH_LOCK:
        cached = _REGION_MATCH_CACHE
        if cached["key"] == key and cached["counts"]:
            return cached["counts"]
        counts = _compute_region_match_counts(varieties, regions)
        _REGION_MATCH_CACHE.update(
            key=key, at=time.monotonic(), counts=counts, refreshing=False
        )
        return counts


def _compute_region_match_counts(
    varieties: list[dict[str, Any]], regions: list[dict[str, Any]]
) -> dict[str, int]:
    profiles = variety_profiles_for(varieties)
    return {
        str(region.get("id")): count_qualifying_matches_fast(
            varieties, region, variety_profiles=profiles
        )
        for region in regions
    }


def _refresh_region_match_counts(
    varieties: list[dict[str, Any]], regions: list[dict[str, Any]], key: tuple
) -> None:
    try:
        counts = _compute_region_match_counts(varieties, regions)
        if _REGION_MATCH_CACHE["key"] == key:
            _REGION_MATCH_CACHE.update(key=key, at=time.monotonic(), counts=counts)
    except Exception:
        logger.warning("Background match-count refresh failed", exc_info=True)
    finally:
        _REGION_MATCH_CACHE["refreshing"] = False


def _warm_caches_on_startup() -> None:
    """Fetch the catalogue and compute per-region match counts in the background so the
    first dashboard request does not pay the cold-start cost."""

    def run() -> None:
        try:
            client = get_supabase_client()
            varieties = _fetch_from_first_available_table(
                client, ("crop_varieties", "varieties", "seed_varieties")
            )
            regions = _fetch_from_first_available_table(
                client, ("climate_regions", "regions")
            )
            _region_match_counts(varieties, regions)
            logger.info("Startup cache warm complete")
        except Exception:
            logger.info("Startup cache warm skipped", exc_info=True)

    threading.Thread(target=run, daemon=True).start()


app.router.on_startup.append(_warm_caches_on_startup)


@app.get("/api/stats", response_model=StatsResponse, tags=["Analytics"])
def get_dashboard_stats() -> StatsResponse:
    """Return aggregated dashboard statistics for varieties, regions, matches, and data quality."""
    client = get_supabase_client()
    varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    regions = _fetch_from_first_available_table(client, ("climate_regions", "regions"))

    # Compute the same evidence-qualified matches the recommendation engine reports,
    # so the dashboard never contradicts the per-region recommendations.
    total_matches = sum(_region_match_counts(varieties, regions).values())

    crop_counts: Counter[str] = Counter()
    confidence_counts: Counter[str] = Counter()
    class_counts: Counter[str] = Counter()
    varieties_with_evidence = 0
    tolerance_leaders: list[TopVarietyStat] = []

    for v in varieties:
        crop = str(v.get("crop_type") or "unspecified").strip().lower()
        crop_counts[crop] += 1

        conf = get_confidence_label(v) or "unspecified"
        confidence_counts[conf] += 1

        class_counts[get_variety_class(v)[0]] += 1
        if get_evidence_sources(v):
            varieties_with_evidence += 1

        tols = get_all_stress_tolerances(v)
        if tols:
            avg_tol = round(sum(tols.values()) / len(tols), 2)
            max_tol = max(tols.values())
            tolerance_leaders.append(
                TopVarietyStat(
                    id=v.get("id"),
                    name=v.get("name", "Unknown Variety"),
                    crop_type=v.get("crop_type"),
                    origin_state=v.get("origin_state") or v.get("state"),
                    average_tolerance=avg_tol,
                    max_tolerance=max_tol,
                    stress_tolerances=tols,
                )
            )

    tolerance_leaders.sort(key=lambda item: (item.max_tolerance, item.average_tolerance), reverse=True)

    stress_counts: Counter[str] = Counter()
    for r in regions:
        p_stress = str(r.get("primary_stress") or "unspecified").strip().lower()
        stress_counts[p_stress] += 1

    total_v = len(varieties)
    high_c = confidence_counts["high"]
    med_c = confidence_counts["medium"]
    low_c = confidence_counts["low"]
    unspec_c = confidence_counts["unspecified"]

    def _pct(count: int) -> float:
        return round((count / total_v) * 100.0, 2) if total_v > 0 else 0.0

    return StatsResponse(
        total_varieties=total_v,
        total_regions=len(regions),
        total_matches=total_matches,
        varieties_by_crop_type=dict(crop_counts.most_common()),
        variety_classes=dict(class_counts.most_common()),
        evidence_coverage_pct=round((varieties_with_evidence / total_v) * 100.0, 2) if total_v > 0 else 0.0,
        regions_by_primary_stress=dict(stress_counts.most_common()),
        top_stress_tolerant_varieties=tolerance_leaders[:10],
        data_quality_metrics=DataQualityMetrics(
            high_confidence_count=high_c,
            medium_confidence_count=med_c,
            low_confidence_count=low_c,
            unspecified_count=unspec_c,
            high_confidence_pct=_pct(high_c),
            medium_confidence_pct=_pct(med_c),
            low_confidence_pct=_pct(low_c),
            unspecified_pct=_pct(unspec_c),
        ),
    )


@app.get("/api/seed-banks", response_model=SeedBankListResponse, tags=["Seed Banks"])
def list_seed_banks(
    state: str | None = Query(default=None, description="Optional state filter"),
) -> SeedBankListResponse:
    """List community and institutional seed banks with optional state filtering."""
    client = get_supabase_client()
    banks = _fetch_from_first_available_table(client, ("seed_banks", "seedbanks"))

    if state:
        banks = [b for b in banks if _matches_text_filter(b.get("state"), state)]

    return SeedBankListResponse(
        items=[SeedBankRecord.model_validate(item) for item in banks],
        total=len(banks),
    )


@app.get(
    "/api/conservation/priority",
    response_model=ConservationPriorityResponse,
    tags=["Conservation"],
)
def get_conservation_priority(
    action: Literal["conserve", "multiply", "prioritize"] | None = Query(
        default=None, description="Filter by recommended action"
    ),
    state: str | None = Query(default=None, description="Filter by origin state"),
    crop_type: str | None = Query(default=None, description="Filter by crop type"),
    limit: int = Query(default=50, ge=1, le=200, description="Maximum ranked varieties"),
) -> ConservationPriorityResponse:
    """Rank varieties for conservation, multiplication or characterization.

    Actions come from recorded stress tolerances, origin states and registered
    institutions; the score orders the queue but does not certify status.
    """
    client = get_supabase_client()
    varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    banks = _fetch_from_first_available_table(client, ("seed_banks", "seedbanks"))
    report = build_conservation_report(
        varieties,
        banks,
        action=action,
        state=state,
        crop_type=crop_type,
        limit=limit,
    )
    return ConservationPriorityResponse.model_validate(report)


@app.get("/api/map-data", response_model=MapDataResponse, tags=["Map"])
def get_map_data() -> MapDataResponse:
    """Return GeoJSON-ready region and seed bank features for interactive map visualization."""
    client = get_supabase_client()
    regions = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    seed_banks = _fetch_from_first_available_table(client, ("seed_banks", "seedbanks"))

    def _state_key(value: Any) -> str:
        return str(value or "").lower().replace("&", "and")

    match_counts = _region_match_counts(varieties, regions)
    state_counts: Counter[str] = Counter(
        _state_key(v.get("origin_state") or v.get("state")) for v in varieties
    )

    region_features: list[GeoJSONFeature] = []
    for r in regions:
        lat = r.get("latitude")
        lon = r.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue

        matched_count = match_counts.get(str(r.get("id")), 0)
        state_count = state_counts.get(_state_key(r.get("state")), 0)

        region_features.append(
            GeoJSONFeature(
                geometry=GeoJSONGeometry(coordinates=[float(lon), float(lat)]),
                properties={
                    "feature_type": "region",
                    "id": r.get("id"),
                    "name": r.get("name") or r.get("district") or r.get("state"),
                    "state": r.get("state"),
                    "district": r.get("district"),
                    "climate_zone": r.get("climate_zone"),
                    "primary_stress": r.get("primary_stress"),
                    "secondary_stresses": normalize_str_list(
                        r.get("secondary_stresses") or r.get("secondary_stress")
                    ),
                    "vulnerability_score": _region_vulnerability(r),
                    "avg_rainfall_mm": r.get("avg_rainfall_mm"),
                    "avg_temperature_c": r.get("avg_temperature_c"),
                    "soil_types": normalize_str_list(r.get("soil_types")),
                    "population_affected": r.get("population_affected"),
                    "matched_variety_count": matched_count,
                    "catalogued_varieties_in_state": state_count,
                    "research_priority": state_count < 2,
                },
            )
        )

    seed_bank_features: list[GeoJSONFeature] = []
    for sb in seed_banks:
        lat = sb.get("latitude")
        lon = sb.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue

        seed_bank_features.append(
            GeoJSONFeature(
                geometry=GeoJSONGeometry(coordinates=[float(lon), float(lat)]),
                properties={
                    "feature_type": "seed_bank",
                    "id": sb.get("id"),
                    "name": sb.get("name"),
                    "state": sb.get("state"),
                    "district": sb.get("district"),
                    "organization": sb.get("organization") or sb.get("bank_type"),
                    "contact_info": sb.get("contact_info") or sb.get("contact") or sb.get("email"),
                    "varieties_count": sb.get("varieties_count") or sb.get("varieties_stored") or sb.get("variety_count"),
                },
            )
        )

    combined_features = region_features + seed_bank_features

    return MapDataResponse(
        features=combined_features,
        regions=GeoJSONFeatureCollection(features=region_features),
        seed_banks=GeoJSONFeatureCollection(features=seed_bank_features),
        summary={
            "total_regions": len(region_features),
            "total_seed_banks": len(seed_bank_features),
            "total_features": len(combined_features),
        },
    )


# ---------------------------------------------------------------------------
# Catalogue assistant (RAG over the live catalogue, Gemini generation)
# ---------------------------------------------------------------------------


class AssistantCorpus(BaseModel):
    varieties: int
    regions: int
    seed_banks: int


class AssistantStatusResponse(BaseModel):
    configured: bool
    provider: str
    model: str
    models: list[str]
    retriever: str
    max_message_chars: int
    corpus: AssistantCorpus | None = None
    detail: str | None = None


class AssistantTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)
    history: list[AssistantTurn] = Field(default_factory=list, max_length=MAX_HISTORY_TURNS)
    model: str | None = Field(default=None, max_length=200)


_ASSISTANT_INDEX: tuple[tuple[int, int, int], CatalogueIndex] | None = None
_ASSISTANT_INDEX_LOCK = threading.Lock()


def _google_api_key() -> str:
    return (os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or "").strip()


def _google_model() -> str:
    return (os.getenv("GOOGLE_MODEL") or "").strip() or DEFAULT_MODEL


def _assistant_provider() -> str:
    return (os.getenv("ASSISTANT_PROVIDER") or "openrouter").strip().lower() or "openrouter"


def _openrouter_models() -> list[str]:
    configured = os.getenv("OPENROUTER_MODELS", "").strip()
    if not configured:
        return list(DEFAULT_OPENROUTER_MODELS)
    models = list(
        dict.fromkeys(model.strip() for model in configured.split(",") if model.strip())
    )
    return models


def _assistant_api_key(provider: str) -> str:
    if provider == "google":
        return _google_api_key()
    if provider == "openrouter":
        return (os.getenv("OPENROUTER_API_KEY") or "").strip()
    return ""


def _assistant_model_config(
    provider: str, selected_model: str | None = None
) -> tuple[str, str, Any]:
    if provider == "openrouter":
        models = _openrouter_models()
        if not models:
            return "", "", openrouter_stream_content
        selected = selected_model or models[0]
        if selected not in models:
            raise ValueError("The selected model is not configured for the assistant.")
        return selected, selected, openrouter_stream_content
    if provider == "google":
        model = _google_model()
        if selected_model and selected_model != model:
            raise ValueError("The selected model is not configured for the assistant.")
        return model, model, gemini_stream_content
    return "", "", gemini_stream_content


def _assistant_model_options(provider: str) -> list[str]:
    if provider == "openrouter":
        return _openrouter_models()
    if provider == "google":
        return [_google_model()]
    return []


def _retriever_name() -> str:
    return (os.getenv("ASSISTANT_RETRIEVER") or "lexical").strip().lower() or "lexical"


def _assistant_catalogue() -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    client = get_supabase_client()
    varieties = _fetch_from_first_available_table(
        client, ("crop_varieties", "varieties", "seed_varieties")
    )
    regions = _fetch_from_first_available_table(client, ("climate_regions", "regions"))
    seed_banks = _fetch_from_first_available_table(client, ("seed_banks", "seedbanks"))
    return varieties, regions, seed_banks


def _assistant_index(
    varieties: list[dict[str, Any]],
    regions: list[dict[str, Any]],
    seed_banks: list[dict[str, Any]],
) -> CatalogueIndex:
    global _ASSISTANT_INDEX
    stamp = (id(varieties), id(regions), id(seed_banks))
    with _ASSISTANT_INDEX_LOCK:
        if _ASSISTANT_INDEX is not None and _ASSISTANT_INDEX[0] == stamp:
            return _ASSISTANT_INDEX[1]
        index = build_index(varieties, regions, seed_banks)
        _ASSISTANT_INDEX = (stamp, index)
        return index


@app.get("/api/assistant/status", response_model=AssistantStatusResponse, tags=["Assistant"])
def assistant_status() -> AssistantStatusResponse:
    """Report provider configuration and the indexable catalogue corpus size."""
    provider = _assistant_provider()
    api_key = _assistant_api_key(provider)
    models = _assistant_model_options(provider)
    model_label = models[0] if models else ""
    configured = bool(api_key) and bool(models)
    detail: str | None = None
    if provider not in ("google", "openrouter"):
        detail = "Set ASSISTANT_PROVIDER to 'google' or 'openrouter' in backend/.env."
    elif not configured and provider == "google":
        detail = "Set GOOGLE_API_KEY in backend/.env and restart the API to enable the assistant."
    elif not api_key:
        detail = "Set OPENROUTER_API_KEY in backend/.env and restart the API to enable the assistant."
    elif not configured:
        detail = "Set OPENROUTER_MODELS to one or more model IDs in backend/.env."
    elif _retriever_name() not in RETRIEVERS:
        detail = (
            f"ASSISTANT_RETRIEVER '{_retriever_name()}' is unknown. "
            f"Available retrievers: {', '.join(sorted(RETRIEVERS))}."
        )

    corpus: AssistantCorpus | None = None
    try:
        varieties, regions, seed_banks = _assistant_catalogue()
        corpus = AssistantCorpus(
            varieties=len(varieties), regions=len(regions), seed_banks=len(seed_banks)
        )
    except HTTPException as exc:
        detail = detail or f"Catalogue unavailable: {exc.detail}"
    except Exception:
        logger.exception("Assistant status catalogue check failed")
        detail = detail or "Catalogue unavailable; the assistant index cannot be built right now."

    return AssistantStatusResponse(
        configured=configured,
        provider=provider,
        model=model_label,
        models=models,
        retriever=_retriever_name(),
        max_message_chars=MAX_MESSAGE_CHARS,
        corpus=corpus,
        detail=detail,
    )


@app.post("/api/assistant/chat", tags=["Assistant"])
async def assistant_chat(payload: AssistantChatRequest) -> StreamingResponse:
    """Answer a question with retrieval-grounded, cited model output (SSE)."""
    provider = _assistant_provider()
    if provider not in ("google", "openrouter"):
        raise HTTPException(
            status_code=503,
            detail="Set ASSISTANT_PROVIDER to 'google' or 'openrouter' in backend/.env.",
        )
    models = _assistant_model_options(provider)
    if not models:
        raise HTTPException(
            status_code=503,
            detail=(
                "Set OPENROUTER_MODELS to one or more model IDs in backend/.env."
                if provider == "openrouter"
                else "No model is configured for the selected provider."
            ),
        )
    try:
        model, model_label, stream_fn = _assistant_model_config(
            provider, payload.model
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc
    api_key = _assistant_api_key(provider)
    if not api_key:
        key_name = "OPENROUTER_API_KEY" if provider == "openrouter" else "GOOGLE_API_KEY"
        raise HTTPException(
            status_code=503,
            detail=(
                f"The assistant is not configured. Set {key_name} in backend/.env "
                "and restart the API."
            ),
        )
    message = payload.message.strip()
    if not message:
        raise HTTPException(status_code=422, detail="Message must not be blank.")

    varieties, regions, seed_banks = _assistant_catalogue()
    index = _assistant_index(varieties, regions, seed_banks)
    try:
        retriever = get_retriever(index)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    retrieval_query = rewrite_query(message)
    documents = retriever.search(retrieval_query, k=DEFAULT_TOP_K)
    context = build_context(documents, index.aggregate)
    system_instruction = build_system_instruction(context)
    contents = build_contents(message, [turn.model_dump() for turn in payload.history])
    provider_label = "OpenRouter" if provider == "openrouter" else "Gemini"
    lookup = build_citation_lookup(documents, index.aggregate)
    logger.info(
        "assistant_query original_chars=%d retrieval_chars=%d documents=%d",
        len(message),
        len(retrieval_query),
        len(documents),
    )
    sources = [
        index.aggregate.as_meta(),
        *[
            doc.as_meta()
            for doc in documents
            if doc.doc_id != index.aggregate.doc_id
        ],
    ]

    async def event_stream():
        yield sse_event(
            "meta",
            {
                "provider": provider,
                "model": model_label,
                "retriever": getattr(retriever, "name", "lexical"),
                "query": retrieval_query,
                "documents": sources,
            },
        )
        try:
            result = await generate_answer(
                api_key=api_key,
                model=model,
                system_instruction=system_instruction,
                contents=contents,
                lookup=lookup,
                documents=documents,
                aggregate=index.aggregate,
                message=message,
                stream_fn=stream_fn,
            )
        except ModelProviderError as exc:
            logger.warning("Assistant generation failed (%s): %s", exc.kind, exc)
            yield sse_event("error", {"detail": str(exc)})
            return
        except httpx.TimeoutException:
            yield sse_event(
                "error",
                {
                    "detail": (
                        f"{provider_label} did not respond in time. "
                        "Retry, or ask a narrower question."
                    )
                },
            )
            return
        except httpx.HTTPError:
            logger.exception("Assistant upstream connection failed")
            yield sse_event(
                "error",
                {
                    "detail": (
                        f"Could not reach {provider_label}. "
                        "Check the backend network connection and retry."
                    )
                },
            )
            return
        except Exception:
            logger.exception("Assistant generation failed")
            yield sse_event(
                "error",
                {"detail": "The assistant failed unexpectedly. Check the backend logs."},
            )
            return

        logger.info(
            "assistant_answer fallback=%s attempts=%d citations=%d chars=%d",
            result.fallback,
            result.attempts,
            len(result.answer.get("citations") or []),
            len(result.answer.get("markdown") or ""),
        )
        if result.reason:
            logger.warning("assistant_answer_invalid reason=%s", result.reason)
        yield sse_event("answer", {"answer": result.answer})
        yield sse_event("done", {})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
