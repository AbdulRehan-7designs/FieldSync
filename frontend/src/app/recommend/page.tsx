"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  MapPin,
  Lightbulb,
  Search,
  ChevronRight,
  AlertTriangle,
  Shield,
  Navigation,
  ClipboardList,
  Radar,
  LocateFixed,
  Award,
  Columns3,
  CheckCircle2,
  Info,
  Thermometer,
  Droplets,
  Sprout,
} from "lucide-react";
import {
  MatchedVarietySummary,
  NearMissVariety,
  RecommendationParams,
  RecommendationResponse,
} from "@/types";
import { getRecommendations } from "@/lib/api";
import ToleranceBadge from "@/components/ToleranceBadge";
import ClassificationBadge from "@/components/ClassificationBadge";
import EvidenceStatusBadge from "@/components/EvidenceStatusBadge";
import EvidenceTrustCard from "@/components/EvidenceTrustCard";
import ClimateProfilePanel from "@/components/ClimateProfilePanel";
import DistrictSelect from "@/components/DistrictSelect";

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Jammu & Kashmir",
];

const STRESS_TYPES = ["drought", "flood", "salinity", "heat", "cold"];
const SOIL_TYPES = [
  "Sandy Loam", "Clay Loam", "Black Cotton", "Red Laterite",
  "Alluvial", "Saline Clay", "Loamy", "Sandy",
];
const SEASONS = ["Kharif", "Rabi", "Zaid", "Year-round"];

/* ─── Parse reasoning text into structured fact chips ─────────────────────
   The backend produces sentences like:
   "heat tolerance (5/5) contributes 30.0/30"
   "Soil profile matches (13/13)"
   "Season alignment unverified (2.5/5)"
   We extract these and show them as labelled score pills.          ──────── */
type ReasonFact = { label: string; score: string; ok: boolean; icon: React.ElementType };

function parseReasoning(text: string): { headline: string; facts: ReasonFact[] } {
  if (!text) return { headline: "", facts: [] };
  const sentences = text.split(/\.\s+/).filter(Boolean);
  const headline = sentences[0] ?? text;
  const facts: ReasonFact[] = [];

  const patterns: Array<{ re: RegExp; label: string; icon: React.ElementType }> = [
    { re: /primary\s+stress\b/i,  label: "Primary stress tolerance", icon: Thermometer },
    { re: /secondary\s+stress/i,  label: "Secondary stress bonus",   icon: Thermometer },
    { re: /region.{0,20}crop/i,   label: "Regional crop fit",        icon: Sprout },
    { re: /soil\s+profile/i,      label: "Soil profile match",       icon: Droplets },
    { re: /season\s+align/i,      label: "Season alignment",         icon: CheckCircle2 },
    { re: /evidence\s+score/i,    label: "Evidence score",           icon: Shield },
    { re: /origin\s+state/i,      label: "Origin state match",       icon: MapPin },
    { re: /heat\s+tolerance/i,    label: "Heat tolerance",           icon: Thermometer },
    { re: /drought\s+tolerance/i, label: "Drought tolerance",        icon: Thermometer },
    { re: /flood\s+tolerance/i,   label: "Flood tolerance",          icon: Thermometer },
    { re: /salinity\s+tolerance/i,label: "Salinity tolerance",       icon: Thermometer },
    { re: /cold\s+tolerance/i,    label: "Cold tolerance",           icon: Thermometer },
  ];

  for (const sentence of sentences.slice(1)) {
    const fractionMatch = sentence.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (!fractionMatch) continue;
    const num = parseFloat(fractionMatch[1]);
    const denom = parseFloat(fractionMatch[2]);
    const pct = denom > 0 ? num / denom : 0;
    const scoreLabel = `${fractionMatch[1]}/${fractionMatch[2]}`;
    const ok = pct >= 0.5;
    const matched = patterns.find((p) => p.re.test(sentence));
    facts.push({
      label: matched?.label ?? sentence.slice(0, 42).replace(/\(.*/, "").trim(),
      score: scoreLabel,
      ok,
      icon: matched?.icon ?? Info,
    });
  }
  return { headline, facts };
}

function ReasoningBreakdown({ text }: { text: string }) {
  const { headline, facts } = parseReasoning(text);
  return (
    <div className="mt-4 rounded-xl border border-primary-100 bg-primary-50 p-4">
      <h4 className="mb-2 text-sm font-bold text-primary-800">Why this variety?</h4>
      <p className="text-sm font-medium text-primary-700 leading-relaxed">{headline}.</p>
      {facts.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map((f, i) => {
            const Icon = f.icon;
            return (
              <div
                key={i}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  f.ok
                    ? "border-green-200 bg-green-50 text-green-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                <Icon size={13} className={`flex-shrink-0 ${f.ok ? "text-green-500" : "text-amber-500"}`} />
                <span className="flex-1 leading-tight">{f.label}</span>
                <span className={`ml-auto rounded-full px-2 py-0.5 font-bold tabular-nums text-[11px] ${
                  f.ok ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                }`}>
                  {f.score}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function asVarietyClass(
  value?: string | null
): "Traditional" | "Released" | "Unclassified" | null {
  return value === "Traditional" || value === "Released" || value === "Unclassified"
    ? value
    : null;
}

export default function RecommendPage() {
  const [params, setParams] = useState<RecommendationParams>({
    state: "",
    district: "",
    stress_type: "",
    soil_type: "",
    season: "",
    crop_type: "",
    latitude: undefined,
    longitude: undefined,
  });
  const [results, setResults] = useState<MatchedVarietySummary[]>([]);
  const [response, setResponse] = useState<RecommendationResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [useCoords, setUseCoords] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  function useCurrentLocation() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationStatus({
        tone: "error",
        text: "This browser does not expose geolocation. Enter coordinates manually or pick a state.",
      });
      return;
    }
    setLocating(true);
    setLocationStatus(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setParams((p) => ({
          ...p,
          latitude: Number(latitude.toFixed(4)),
          longitude: Number(longitude.toFixed(4)),
        }));
        setLocating(false);
        setLocationStatus({
          tone: "ok",
          text: `Using your device location (±${Math.round(accuracy)} m). The coordinates are sent only to the FieldSync API to resolve the nearest catalogued region.`,
        });
      },
      (error) => {
        setLocating(false);
        setLocationStatus({
          tone: "error",
          text:
            error.code === error.PERMISSION_DENIED
              ? "Location permission was denied. Enter coordinates manually, or choose By Location instead."
              : "Your location could not be determined. Check that device location is on and try again.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  const contextQuery = (() => {
    const qs = new URLSearchParams();
    if (params.state) qs.set("state", params.state);
    if (params.district) qs.set("district", params.district);
    if (params.latitude != null) qs.set("latitude", String(params.latitude));
    if (params.longitude != null) qs.set("longitude", String(params.longitude));
    if (params.stress_type) qs.set("stress_type", params.stress_type);
    if (params.crop_type) qs.set("crop_type", params.crop_type);
    if (params.soil_type) qs.set("soil_type", params.soil_type);
    if (params.season) qs.set("season", params.season);
    return qs.toString();
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(params);
  };

  async function runSearch(searchParams: RecommendationParams) {
    setLoading(true);
    setHasSearched(true);
    setErrorMessage(null);
    setResponse(null);
    try {
      const res: RecommendationResponse = await getRecommendations(searchParams);
      setResponse(res);
      setResults(res.recommendations);
    } catch {
      setResults([]);
      setErrorMessage(
        "The recommendation service is unreachable right now. No substitute matches are shown because unsourced suggestions would not be auditable."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const initial: RecommendationParams = {
      state: q.get("state") || "",
      district: q.get("district") || "",
      stress_type: q.get("stress_type") || "",
      soil_type: q.get("soil_type") || "",
      season: q.get("season") || "",
      crop_type: q.get("crop_type") || "",
      latitude: q.get("latitude") ? Number(q.get("latitude")) : undefined,
      longitude: q.get("longitude") ? Number(q.get("longitude")) : undefined,
    };
    setParams(initial);
    setUseCoords(initial.latitude != null && initial.longitude != null);
    if (Array.from(q.keys()).length > 0) {
      runSearch(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const CircularProgress = ({
    score,
    size = 64,
  }: {
    score: number;
    size?: number;
  }) => {
    const percent = score > 1 ? Math.round(score) : Math.round(score * 100);
    const radius = (size - 8) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (percent / 100) * circumference;
    const color =
      percent >= 80
        ? "#059669"
        : percent >= 60
          ? "#d97706"
          : "#dc2626";

    return (
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f3f4f6"
            strokeWidth={6}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={6}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="text-sm font-bold"
            style={{ color }}
          >
            {percent}%
          </span>
        </div>
      </div>
    );
  };

  const compareIds = results
    .slice(0, 3)
    .map((rec) => rec.variety_id)
    .filter((id): id is string | number => id != null);
  const compareHref = `/compare?tab=varieties${compareIds
    .map((id) => `&variety=${encodeURIComponent(String(id))}`)
    .join("")}`;
  const nearMisses: NearMissVariety[] =
    response?.status === "insufficient_evidence"
      ? response.alternatives ?? []
      : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="section-title">
          Get <span className="gradient-text">Recommendations</span>
        </h1>
        <p className="section-subtitle">
          Describe the region, soil, and climate stress. FieldSync ranks
          traditional landraces and released cultivars that clear a documented
          evidence bar — and abstains when the evidence is too weak to
          recommend.
        </p>
      </div>

      {/* Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:p-8"
      >
        <div className="mb-6 flex gap-4">
          <button
            type="button"
            onClick={() => {
              setUseCoords(false);
              setParams((p) => ({ ...p, latitude: undefined, longitude: undefined }));
              setLocationStatus(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              !useCoords
                ? "bg-primary-100 text-primary-700"
                : "text-gray-500 hover:bg-gray-100"
            }`}
          >
            <MapPin size={16} />
            By Location
          </button>
          <button
            type="button"
            onClick={() => {
              setUseCoords(true);
              setParams((p) => ({ ...p, state: "", district: "" }));
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              useCoords
                ? "bg-primary-100 text-primary-700"
                : "text-gray-500 hover:bg-gray-100"
            }`}
          >
            <Navigation size={16} />
            By Coordinates
          </button>
        </div>

        {!useCoords ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="rec-state" className="mb-2 block text-sm font-semibold text-gray-700">State</label>
              <select id="rec-state" className="input-field" value={params.state} onChange={(e) => setParams((p) => ({ ...p, state: e.target.value, district: "" }))}>
                <option value="">Select State</option>
                {STATES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-district" className="mb-2 block text-sm font-semibold text-gray-700">District / Location</label>
              <DistrictSelect
                id="rec-district"
                state={params.state || ""}
                value={params.district || ""}
                onChange={(district) => setParams((p) => ({ ...p, district }))}
                allLabel="Select district"
              />
            </div>
            <div>
              <label htmlFor="rec-stress" className="mb-2 block text-sm font-semibold text-gray-700">Primary Climate Stress</label>
              <select id="rec-stress" className="input-field" value={params.stress_type} onChange={(e) => setParams((p) => ({ ...p, stress_type: e.target.value }))}>
                <option value="">Select Stress Type</option>
                {STRESS_TYPES.map((s) => (<option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-soil" className="mb-2 block text-sm font-semibold text-gray-700">Soil Type</label>
              <select id="rec-soil" className="input-field" value={params.soil_type} onChange={(e) => setParams((p) => ({ ...p, soil_type: e.target.value }))}>
                <option value="">Select Soil Type</option>
                {SOIL_TYPES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-season" className="mb-2 block text-sm font-semibold text-gray-700">Season</label>
              <select id="rec-season" className="input-field" value={params.season} onChange={(e) => setParams((p) => ({ ...p, season: e.target.value }))}>
                <option value="">Select Season</option>
                {SEASONS.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-crop" className="mb-2 block text-sm font-semibold text-gray-700">Crop (optional)</label>
              <input id="rec-crop" type="text" className="input-field" placeholder="e.g., Rice, Sorghum" value={params.crop_type} onChange={(e) => setParams((p) => ({ ...p, crop_type: e.target.value }))} />
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={useCurrentLocation}
                disabled={locating}
                className="inline-flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {locating ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-300 border-t-primary-700" />
                ) : (
                  <LocateFixed size={16} />
                )}
                {locating ? "Locating..." : "Use my current location"}
              </button>
              {locationStatus && (
                <p
                  className={`max-w-xl text-xs ${
                    locationStatus.tone === "ok" ? "text-gray-500" : "text-red-600"
                  }`}
                >
                  {locationStatus.text}
                </p>
              )}
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="rec-latitude" className="mb-2 block text-sm font-semibold text-gray-700">Latitude</label>
              <input id="rec-latitude" type="number" step="0.01" className="input-field" placeholder="e.g., 25.45" value={params.latitude || ""} onChange={(e) => { setLocationStatus(null); setParams((p) => ({ ...p, latitude: parseFloat(e.target.value) || undefined })); }} />
            </div>
            <div>
              <label htmlFor="rec-longitude" className="mb-2 block text-sm font-semibold text-gray-700">Longitude</label>
              <input id="rec-longitude" type="number" step="0.01" className="input-field" placeholder="e.g., 78.56" value={params.longitude || ""} onChange={(e) => { setLocationStatus(null); setParams((p) => ({ ...p, longitude: parseFloat(e.target.value) || undefined })); }} />
            </div>
            <div>
              <label htmlFor="rec-coord-season" className="mb-2 block text-sm font-semibold text-gray-700">Season</label>
              <select id="rec-coord-season" className="input-field" value={params.season} onChange={(e) => setParams((p) => ({ ...p, season: e.target.value }))}>
                <option value="">Select Season</option>
                {SEASONS.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-coord-soil" className="mb-2 block text-sm font-semibold text-gray-700">Soil Type</label>
              <select id="rec-coord-soil" className="input-field" value={params.soil_type} onChange={(e) => setParams((p) => ({ ...p, soil_type: e.target.value }))}>
                <option value="">Select Soil Type</option>
                {SOIL_TYPES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-coord-crop" className="mb-2 block text-sm font-semibold text-gray-700">Crop (optional)</label>
              <input id="rec-coord-crop" type="text" className="input-field" placeholder="e.g., Rice, Sorghum" value={params.crop_type} onChange={(e) => setParams((p) => ({ ...p, crop_type: e.target.value }))} />
            </div>
            </div>
          </>
        )}

        <div className="mt-8">
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <>
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Analyzing...
              </>
            ) : (
              <>
                <Lightbulb size={18} />
                Get Recommendations
              </>
            )}
          </button>
        </div>
      </form>

      {/* Results */}
      {hasSearched && (
        <div className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="section-title text-2xl">
              {loading
                ? "Finding best matches..."
                : `${results.length} evidence-qualified match${results.length === 1 ? "" : "es"}`}
            </h2>
            {!loading && response && (
              <p className="pb-2 text-sm text-gray-500">
                Threshold ≥ {Math.round(response.minimum_score)}/100 ·{" "}
                {response.total_evaluated} varieties evaluated
              </p>
            )}
          </div>

          {!loading && !errorMessage && results.length > 1 && (
            <p className="mt-2 text-sm text-gray-600">
              Rank 1 is the strongest documented fit for this request. Lower
              ranks are{" "}
              <span className="font-semibold text-gray-800">
                alternative varieties
              </span>{" "}
              that also clear the evidence bar — use them when seed
              availability, maturity or local preference differs.
            </p>
          )}

          {!loading && response && (
            <div className="mt-3 flex flex-wrap gap-2">
              {compareIds.length >= 2 && (
                <Link
                  href={compareHref}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  <Columns3 size={14} /> Compare top {compareIds.length}
                </Link>
              )}
              <Link
                href={`/gaps?${contextQuery}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100"
              >
                <Radar size={14} /> Biodiversity gap radar
              </Link>
              <Link
                href={`/report?${contextQuery}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <ClipboardList size={14} /> Generate report
              </Link>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5"
            >
              <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-red-500" />
              <div>
                <h3 className="font-semibold text-red-900">
                  Recommendation service unavailable
                </h3>
                <p className="mt-1 text-sm text-red-800">{errorMessage}</p>
              </div>
            </div>
          )}

          {!loading &&
            !errorMessage &&
            response?.status === "insufficient_evidence" && (
              <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    size={20}
                    className="mt-0.5 flex-shrink-0 text-amber-500"
                  />
                  <div>
                    <h3 className="font-semibold text-amber-900">
                      Not enough evidence to recommend a variety yet
                    </h3>
                    <p className="mt-1 text-sm text-amber-800">
                      {response.abstain_reason ||
                        "No variety clears the evidence threshold for this request."}
                    </p>
                    <p className="mt-2 text-sm text-amber-700">
                      Rather than guess, FieldSync abstains. Add a primary
                      climate stress or pick a region with catalogued stress
                      evidence, then try again.
                    </p>
                  </div>
                </div>
              </div>
            )}

          {!loading && !errorMessage && nearMisses.length > 0 && (
            <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-gray-900">
                <AlertTriangle size={18} className="text-amber-500" />
                Closest catalogued candidates — below the evidence bar
              </h3>
              <p className="mt-1 text-sm text-gray-600">
                These varieties scored nearest to the{" "}
                {Math.round(response?.minimum_score ?? 55)}/100 threshold but
                do not clear it. They are shown for research context only and
                are{" "}
                <span className="font-semibold">not recommendations</span>.
              </p>
              <ul className="mt-3 divide-y divide-gray-100">
                {nearMisses.map((alt) => (
                  <li key={String(alt.variety_id || alt.name)} className="py-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {alt.variety_id ? (
                            <Link
                              href={`/varieties/${alt.variety_id}`}
                              className="font-semibold text-gray-900 hover:text-primary-700"
                            >
                              {alt.name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-gray-900">
                              {alt.name}
                            </span>
                          )}
                          {alt.crop_type && (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                              {alt.crop_type}
                            </span>
                          )}
                          <ClassificationBadge
                            varietyClass={asVarietyClass(alt.variety_class)}
                            compact
                          />
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {[
                            alt.origin_state,
                            alt.primary_stress_tolerance != null
                              ? `primary stress tolerance ${alt.primary_stress_tolerance}/5`
                              : null,
                            alt.data_confidence
                              ? `${alt.data_confidence} confidence`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Record details incomplete"}
                        </p>
                        {(alt.top_gaps?.length ?? 0) > 0 && (
                          <p className="mt-1 text-xs text-amber-700">
                            Missing evidence: {alt.top_gaps!.join("; ")}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-shrink-0 flex-col items-start gap-1 sm:items-end">
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          {Math.round(alt.suitability_score)}/100
                        </span>
                        <span className="text-xs text-gray-500">
                          {alt.threshold_shortfall.toFixed(1)} points below the
                          bar
                        </span>
                        {(alt.evidence_sources?.length ?? 0) > 0 && (
                          <span className="text-xs text-gray-400">
                            {alt.evidence_sources!.length} cited source
                            {alt.evidence_sources!.length === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && !errorMessage && response?.climate_profile && (
            <div className="mt-6">
              <ClimateProfilePanel profile={response.climate_profile} />
            </div>
          )}

          {loading ? (
            <div className="mt-6 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-48 animate-pulse rounded-2xl bg-gray-200" />
              ))}
            </div>
          ) : errorMessage ? null : !response ||
            (results.length === 0 && response.status !== "insufficient_evidence") ? (
            <div className="mt-6 flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-300 py-16">
              <Search size={48} className="mb-4 text-gray-300" />
              <h3 className="text-lg font-semibold text-gray-600">No recommendations found</h3>
              <p className="mt-2 text-gray-400">Try different location or stress parameters.</p>
            </div>
          ) : results.length === 0 ? null : (
            <div className="mt-6 space-y-6">
              {results.map((rec, index) => (
                <div
                  key={String(rec.variety_id || index)}
                  className={`animate-slide-up rounded-2xl border bg-white p-6 shadow-sm transition-all hover:shadow-md ${
                    index === 0
                      ? "border-primary-300 ring-1 ring-primary-100"
                      : "border-gray-200"
                  }`}
                  style={{ animationDelay: `${index * 100}ms` }}
                >
                  <div className="flex flex-col gap-6 md:flex-row">
                    {/* Score */}
                    <div className="flex flex-shrink-0 flex-col items-center gap-2">
                      <CircularProgress score={rec.suitability_score} size={80} />
                      <span className="text-xs font-semibold text-gray-500">Suitability</span>
                      {index === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          <Award size={11} /> Best match
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                          Alternative #{index + 1}
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1">
                      <div className="flex items-start justify-between">
                        <div>
                          <Link
                            href={`/varieties/${rec.variety_id}`}
                            className="font-display text-xl font-bold text-gray-900 hover:text-primary-700 transition-colors"
                          >
                            {rec.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 font-medium text-primary-700">
                              {rec.crop_type}
                            </span>
                            <ClassificationBadge
                              varietyClass={rec.variety_class}
                              note={rec.classification_note}
                              compact
                            />
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={14} />
                              {rec.origin_state}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {rec.evidence_status && (
                            <EvidenceStatusBadge
                              status={rec.evidence_status}
                              label={rec.evidence_status_label}
                              compact
                            />
                          )}
                          <div className="flex items-center gap-1">
                            <Shield size={14} className="text-gray-400" />
                            <span className="text-xs font-medium text-gray-500">
                              {rec.data_confidence
                                ? rec.data_confidence.charAt(0).toUpperCase() +
                                  rec.data_confidence.slice(1)
                                : "N/A"}{" "}
                              confidence
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Tolerance Badges */}
                      {rec.stress_tolerances && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {Object.entries(rec.stress_tolerances).map(([key, val]) => (
                            <ToleranceBadge
                              key={key}
                              label={key.charAt(0).toUpperCase() + key.slice(1)}
                              value={val}
                              compact
                            />
                          ))}
                        </div>
                      )}

                      {/* Reasoning */}
                      <ReasoningBreakdown text={rec.match_reasoning ?? ""} />

                      {/* Evidence & trust card */}
                      {rec.evidence_card ? (
                        <details className="mt-3 rounded-xl bg-gray-50 p-4">
                          <summary className="cursor-pointer text-sm font-semibold text-gray-700">
                            Evidence &amp; trust card —{" "}
                            {rec.evidence_status_label || "Unknown"}
                          </summary>
                          <div className="mt-3">
                            <EvidenceTrustCard card={rec.evidence_card} showVariety={false} />
                          </div>
                        </details>
                      ) : (
                        (rec.evidence_sources?.length ?? 0) > 0 && (
                          <div className="mt-3 rounded-xl bg-gray-50 p-4">
                            <h4 className="text-sm font-semibold text-gray-700">Evidence</h4>
                            <p className="mt-1 text-sm text-gray-600">
                              {rec.evidence_sources!.join("; ")}
                            </p>
                          </div>
                        )
                      )}

                      {/* Data Gaps */}
                      {(rec.data_gaps?.length ?? 0) > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {rec.data_gaps!.map((gap, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700 border border-amber-200"
                            >
                              <AlertTriangle size={12} />
                              {gap}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4">
                        <Link
                          href={`/varieties/${rec.variety_id}`}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 transition-colors hover:text-primary-700"
                        >
                          View Full Details
                          <ChevronRight size={16} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
