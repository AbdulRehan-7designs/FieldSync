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
} from "lucide-react";
import {
  MatchedVarietySummary,
  RecommendationParams,
  RecommendationResponse,
} from "@/types";
import { getRecommendations } from "@/lib/api";
import ToleranceBadge from "@/components/ToleranceBadge";
import ClassificationBadge from "@/components/ClassificationBadge";
import EvidenceStatusBadge from "@/components/EvidenceStatusBadge";
import EvidenceTrustCard from "@/components/EvidenceTrustCard";
import ClimateProfilePanel from "@/components/ClimateProfilePanel";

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
        ? "#2f5a3f"
        : percent >= 60
          ? "#c4762b"
          : "#a4502a";

    return (
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e4ddce"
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

  return (
    <div className="shell py-10">
        <div className="mb-8 border-b border-line pb-8">
          <p className="eyebrow">Recommendation engine</p>
          <h1 className="section-title mt-4">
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
        className="border border-line bg-white p-6 md:p-8"
      >
        <div className="mb-6 flex gap-2 border-b border-line pb-5">
          <button
            type="button"
            onClick={() => {
              setUseCoords(false);
              setParams((p) => ({ ...p, latitude: undefined, longitude: undefined }));
              setLocationStatus(null);
            }}
            className={`chip ${!useCoords ? "chip-active" : ""}`}
          >
            <MapPin size={14} />
            By Location
          </button>
          <button
            type="button"
            onClick={() => {
              setUseCoords(true);
              setParams((p) => ({ ...p, state: "", district: "" }));
            }}
            className={`chip ${useCoords ? "chip-active" : ""}`}
          >
            <Navigation size={14} />
            By Coordinates
          </button>
        </div>

        {!useCoords ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="data-label mb-2 block">State</label>
              <select className="input-field" value={params.state} onChange={(e) => setParams((p) => ({ ...p, state: e.target.value }))}>
                <option value="">Select State</option>
                {STATES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">District / Location</label>
              <input type="text" className="input-field" placeholder="e.g., Jhansi" value={params.district} onChange={(e) => setParams((p) => ({ ...p, district: e.target.value }))} />
            </div>
            <div>
              <label className="data-label mb-2 block">Primary Climate Stress</label>
              <select className="input-field" value={params.stress_type} onChange={(e) => setParams((p) => ({ ...p, stress_type: e.target.value }))}>
                <option value="">Select Stress Type</option>
                {STRESS_TYPES.map((s) => (<option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">Soil Type</label>
              <select className="input-field" value={params.soil_type} onChange={(e) => setParams((p) => ({ ...p, soil_type: e.target.value }))}>
                <option value="">Select Soil Type</option>
                {SOIL_TYPES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">Season</label>
              <select className="input-field" value={params.season} onChange={(e) => setParams((p) => ({ ...p, season: e.target.value }))}>
                <option value="">Select Season</option>
                {SEASONS.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">Crop (optional)</label>
              <input type="text" className="input-field" placeholder="e.g., Rice, Sorghum" value={params.crop_type} onChange={(e) => setParams((p) => ({ ...p, crop_type: e.target.value }))} />
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={useCurrentLocation}
                disabled={locating}
                className="inline-flex items-center gap-2 border border-line bg-ivory px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {locating ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
                ) : (
                  <LocateFixed size={16} />
                )}
                {locating ? "Locating…" : "Use my current location"}
              </button>
              {locationStatus && (
                <p
                  className={`max-w-xl text-xs ${
                    locationStatus.tone === "ok" ? "text-ink-mute" : "text-earth-900"
                  }`}
                >
                  {locationStatus.text}
                </p>
              )}
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="data-label mb-2 block">Latitude</label>
              <input type="number" step="0.01" className="input-field" placeholder="e.g., 25.45" value={params.latitude || ""} onChange={(e) => { setLocationStatus(null); setParams((p) => ({ ...p, latitude: parseFloat(e.target.value) || undefined })); }} />
            </div>
            <div>
              <label className="data-label mb-2 block">Longitude</label>
              <input type="number" step="0.01" className="input-field" placeholder="e.g., 78.56" value={params.longitude || ""} onChange={(e) => { setLocationStatus(null); setParams((p) => ({ ...p, longitude: parseFloat(e.target.value) || undefined })); }} />
            </div>
            <div>
              <label className="data-label mb-2 block">Season</label>
              <select className="input-field" value={params.season} onChange={(e) => setParams((p) => ({ ...p, season: e.target.value }))}>
                <option value="">Select Season</option>
                {SEASONS.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">Soil Type</label>
              <select className="input-field" value={params.soil_type} onChange={(e) => setParams((p) => ({ ...p, soil_type: e.target.value }))}>
                <option value="">Select Soil Type</option>
                {SOIL_TYPES.map((s) => (<option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div>
              <label className="data-label mb-2 block">Crop (optional)</label>
              <input type="text" className="input-field" placeholder="e.g., Rice, Sorghum" value={params.crop_type} onChange={(e) => setParams((p) => ({ ...p, crop_type: e.target.value }))} />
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
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
            <h2 className="font-display text-2xl font-medium text-ink">
              {loading
                ? "Finding best matches…"
                : `${results.length} evidence-qualified match${results.length === 1 ? "" : "es"}`}
            </h2>
            {!loading && response && (
              <p className="pb-1 font-mono text-[10px] uppercase tracking-label text-ink-mute">
                Threshold ≥ {Math.round(response.minimum_score)}/100 ·{" "}
                {response.total_evaluated.toLocaleString("en-IN")} evaluated
              </p>
            )}
          </div>

          {!loading && response && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href={`/gaps?${contextQuery}`}
                className="chip"
              >
                <Radar size={13} /> Biodiversity gap radar
              </Link>
              <Link
                href={`/report?${contextQuery}`}
                className="chip"
              >
                <ClipboardList size={13} /> Generate report
              </Link>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 border border-earth-300/60 bg-earth-50 p-5"
            >
              <AlertTriangle size={19} className="mt-0.5 flex-shrink-0 text-earth-600" />
              <div>
                <h3 className="font-display text-base text-earth-900">
                  Recommendation service unavailable
                </h3>
                <p className="mt-1 text-sm text-earth-900/80">{errorMessage}</p>
              </div>
            </div>
          )}

          {!loading &&
            !errorMessage &&
            response?.status === "insufficient_evidence" && (
              <div className="mt-6 border border-earth-300/60 bg-earth-50">
                <div className="border-l-2 border-earth-600 p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      size={19}
                      className="mt-0.5 flex-shrink-0 text-earth-600"
                    />
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-label text-earth-900/70">
                        Abstention · evidence below threshold
                      </p>
                      <h3 className="mt-1 font-display text-lg text-earth-900">
                        Not enough evidence to recommend a variety yet
                      </h3>
                      <p className="mt-1.5 text-sm text-earth-900/85">
                        {response.abstain_reason ||
                          "No variety clears the evidence threshold for this request."}
                      </p>
                      <p className="mt-2 text-sm text-earth-900/70">
                        Rather than guess, FieldSync abstains. Add a primary
                        climate stress or pick a region with catalogued stress
                        evidence, then try again.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

          {!loading && !errorMessage && response?.climate_profile && (
            <div className="mt-6">
              <ClimateProfilePanel profile={response.climate_profile} />
            </div>
          )}

          {loading ? (
            <div className="mt-6 space-y-5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="border border-line bg-white p-6">
                  <div className="flex gap-6">
                    <div className="skeleton h-20 w-20 rounded-full" />
                    <div className="flex-1 space-y-3">
                      <div className="skeleton h-5 w-56" />
                      <div className="skeleton h-3 w-40" />
                      <div className="skeleton h-12 w-full" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : errorMessage ? null : !response ||
            (results.length === 0 && response.status !== "insufficient_evidence") ? (
            <div className="mt-6 flex flex-col items-center border border-dashed border-line py-16">
              <Search size={36} className="mb-4 text-ink-mute/50" />
              <h3 className="font-display text-lg text-ink">No recommendations found</h3>
              <p className="mt-2 text-sm text-ink-mute">Try different location or stress parameters.</p>
            </div>
          ) : results.length === 0 ? null : (
            <div className="mt-6 space-y-5">
              {results.map((rec, index) => (
                <div
                  key={String(rec.variety_id || index)}
                  className="animate-rise-in border border-line bg-white p-6 transition-colors hover:border-ink/25"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <div className="flex flex-col gap-6 md:flex-row">
                    {/* Score */}
                    <div className="flex flex-shrink-0 flex-col items-center gap-2">
                      <CircularProgress score={rec.suitability_score} size={80} />
                      <span className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
                        Suitability
                      </span>
                      <span className="border border-line bg-ivory px-2 py-0.5 font-mono text-[10px] text-ink-soft">
                        Rank {index + 1}
                      </span>
                    </div>

                    {/* Info */}
                    <div className="flex-1">
                      <div className="flex items-start justify-between">
                        <div>
                          <Link
                            href={`/varieties/${rec.variety_id}`}
                            className="font-display text-xl font-medium text-ink transition-colors hover:text-primary-700"
                          >
                            {rec.name}
                          </Link>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-ink-mute">
                            <span className="border border-line bg-ivory px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-soft">
                              {rec.crop_type}
                            </span>
                            <ClassificationBadge
                              varietyClass={rec.variety_class}
                              note={rec.classification_note}
                              compact
                            />
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={13} />
                              {rec.origin_state}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          {rec.evidence_status && (
                            <EvidenceStatusBadge
                              status={rec.evidence_status}
                              label={rec.evidence_status_label}
                              compact
                            />
                          )}
                          <div className="flex items-center gap-1">
                            <Shield size={12} className="text-ink-mute/70" />
                            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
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
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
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
                      <div className="mt-4 border-l-2 border-primary-700 bg-ivory p-4">
                        <h4 className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
                          Why this variety
                        </h4>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{rec.match_reasoning}</p>
                      </div>

                      {/* Evidence & trust card */}
                      {rec.evidence_card ? (
                        <details className="group mt-3 border border-line bg-bone">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft transition-colors hover:text-ink">
                            <span>
                              Evidence &amp; trust chain —{" "}
                              {rec.evidence_status_label || "Unknown"}
                            </span>
                            <ChevronRight
                              size={13}
                              className="transition-transform group-open:rotate-90"
                            />
                          </summary>
                          <div className="px-4 pb-4">
                            <EvidenceTrustCard card={rec.evidence_card} showVariety={false} />
                          </div>
                        </details>
                      ) : (
                        (rec.evidence_sources?.length ?? 0) > 0 && (
                          <div className="mt-3 border border-line bg-bone p-4">
                            <h4 className="font-mono text-[9px] uppercase tracking-label text-ink-mute">Evidence</h4>
                            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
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
                              className="inline-flex items-center gap-1 border border-earth-300/60 bg-earth-50 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-earth-900"
                            >
                              <AlertTriangle size={10} />
                              {gap}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-4">
                        <Link
                          href={`/varieties/${rec.variety_id}`}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:text-primary-700"
                        >
                          View full record
                          <ChevronRight size={14} />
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
