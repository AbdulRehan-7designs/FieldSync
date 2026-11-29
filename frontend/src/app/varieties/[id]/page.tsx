"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  MapPin,
  Calendar,
  Droplets,
  Clock,
  Sprout,
  BookOpen,
  Shield,
  ExternalLink,
  AlertTriangle,
  Warehouse,
  Columns3,
  FileWarning,
  Map as MapIcon,
  Target,
} from "lucide-react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  ClimateRegion,
  CropVariety,
  EvidenceCard,
  SeedBank,
  VarietyDetailResponse,
  VarietySuitabilityResponse,
} from "@/types";
import { fetchVariety, fetchSeedBanks, fetchVarietySuitability } from "@/lib/api";
import ToleranceBadge from "@/components/ToleranceBadge";
import ClassificationBadge from "@/components/ClassificationBadge";
import EvidenceTrustCard from "@/components/EvidenceTrustCard";

const SuitabilityMap = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="h-[380px] w-full animate-pulse rounded-2xl bg-gray-200" />
  ),
});

const FIT_COLORS = {
  eligible: "#047857",
  below: "#d97706",
  undocumented: "#cbd5e1",
};

const FIT_LEGEND = [
  { label: "Clears evidence bar", color: FIT_COLORS.eligible },
  { label: "Documented, below bar", color: FIT_COLORS.below },
  { label: "No stress evidence", color: FIT_COLORS.undocumented },
];

function getLocalName(v: CropVariety): string | null {
  if (Array.isArray(v.local_names)) return v.local_names[0] ?? null;
  if (typeof v.local_names === "string") return v.local_names;
  return null;
}

function getConfidenceLabel(v: CropVariety | string | null | undefined): string {
  const raw = typeof v === "string" ? v : (v as CropVariety)?.data_confidence;
  if (!raw) return "Unknown";
  return String(raw);
}

function getConfidenceColor(label: string): string {
  const l = label.toLowerCase();
  if (l === "high") return "text-emerald-600 bg-emerald-50 border-emerald-200";
  if (l === "medium" || l === "inferred")
    return "text-amber-600 bg-amber-50 border-amber-200";
  return "text-red-600 bg-red-50 border-red-200";
}

function normalizeName(value: string | null | undefined): string {
  return (value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function VarietyDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [variety, setVariety] = useState<CropVariety | null>(null);
  const [stressTolerances, setStressTolerances] = useState<Record<string, number>>({});
  const [evidenceSources, setEvidenceSources] = useState<string[]>([]);
  const [evidenceCards, setEvidenceCards] = useState<EvidenceCard[]>([]);
  const [confidenceLabel, setConfidenceLabel] = useState<string>("Unknown");
  const [seedBanks, setSeedBanks] = useState<SeedBank[]>([]);
  const [suitability, setSuitability] =
    useState<VarietySuitabilityResponse | null>(null);
  const [suitabilityFailed, setSuitabilityFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const detail: VarietyDetailResponse = await fetchVariety(id);
        if (cancelled) return;
        setVariety(detail.variety);
        setStressTolerances(detail.stress_tolerances || {});
        setEvidenceSources(detail.evidence_sources || []);
        setEvidenceCards(detail.evidence_cards || []);
        setConfidenceLabel(detail.data_confidence || getConfidenceLabel(detail.variety));
      } catch {
        if (cancelled) return;
        setVariety(null);
        setError(
          "This variety record could not be loaded from the verified database."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
      try {
        const banks = await fetchSeedBanks();
        if (!cancelled) setSeedBanks(banks);
      } catch {
        /* sourcing list is supplementary; ignore */
      }
      try {
        const fit = await fetchVarietySuitability(id);
        if (!cancelled) setSuitability(fit);
      } catch {
        if (!cancelled) setSuitabilityFailed(true);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-8">
          <div className="h-8 w-32 rounded-lg bg-gray-200" />
          <div className="h-64 rounded-2xl bg-gray-200" />
          <div className="grid gap-6 md:grid-cols-2">
            <div className="h-80 rounded-2xl bg-gray-200" />
            <div className="h-80 rounded-2xl bg-gray-200" />
          </div>
        </div>
      </div>
    );
  }

  if (!variety) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/varieties"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition-colors hover:text-primary-600"
        >
          <ArrowLeft size={16} />
          Back to Varieties
        </Link>
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center"
        >
          <AlertTriangle size={32} className="mx-auto mb-3 text-amber-500" />
          <h1 className="text-lg font-semibold text-amber-900">
            Variety record unavailable
          </h1>
          <p className="mt-2 text-amber-800">
            {error || "This variety could not be loaded."}
          </p>
          <p className="mx-auto mt-4 max-w-md text-sm text-amber-700">
            Unverified sample profiles are deliberately not shown. Try the
            catalogue again or pick another record.
          </p>
        </div>
      </div>
    );
  }

  const radarData = [
    { trait: "Drought", value: stressTolerances.drought || variety.drought_tolerance || 0, fullMark: 5 },
    { trait: "Flood", value: stressTolerances.flood || variety.flood_tolerance || 0, fullMark: 5 },
    { trait: "Salinity", value: stressTolerances.salinity || variety.salinity_tolerance || 0, fullMark: 5 },
    { trait: "Heat", value: stressTolerances.heat || variety.heat_tolerance || 0, fullMark: 5 },
    { trait: "Cold", value: stressTolerances.cold || variety.cold_tolerance || 0, fullMark: 5 },
    { trait: "Pest", value: stressTolerances.pest || variety.pest_resistance || 0, fullMark: 5 },
  ];

  const confidenceColor = getConfidenceColor(confidenceLabel);
  const displayConfidence =
    confidenceLabel.charAt(0).toUpperCase() + confidenceLabel.slice(1);
  const localName = getLocalName(variety);

  const originState = normalizeName(variety.origin_state);
  const originBanks = originState
    ? seedBanks.filter((b) => normalizeName(b.state) === originState)
    : [];

  const details = [
    { label: "Origin", value: `${variety.origin_district || ""}${variety.origin_district ? ", " : ""}${variety.origin_state || ""}`, icon: MapPin },
    { label: "Maturity", value: variety.maturity_days ? `${variety.maturity_days} days` : "N/A", icon: Clock },
    { label: "Water Requirement", value: variety.water_requirement || "N/A", icon: Droplets },
    { label: "Soil Preference", value: variety.soil_type_preference?.join(", ") || "N/A", icon: Sprout },
    { label: "Season", value: variety.season || (Array.isArray(variety.growing_seasons) ? variety.growing_seasons.join(", ") : String(variety.growing_seasons || "N/A")), icon: Calendar },
    { label: "Yield", value: variety.yield_potential || "N/A", icon: Sprout },
  ];

  const sourceRefs = evidenceSources.length > 0
    ? evidenceSources
    : variety.source_reference
      ? [variety.source_reference]
      : [];

  const fitRegions: ClimateRegion[] = (suitability?.regions ?? [])
    .filter((r) => r.latitude != null && r.longitude != null)
    .map((r) => ({
      id: r.region_id,
      name: r.name,
      state: r.state,
      district: r.district,
      latitude: r.latitude,
      longitude: r.longitude,
      primary_stress: r.primary_stress,
      secondary_stresses: r.secondary_stresses,
      vulnerability_score: r.vulnerability_score,
      avg_rainfall_mm: r.avg_rainfall_mm,
    }));

  const fitOverrides: Record<string, { color: string; badge: string }> = {};
  for (const r of suitability?.regions ?? []) {
    const color = r.eligible
      ? FIT_COLORS.eligible
      : r.documented
        ? FIT_COLORS.below
        : FIT_COLORS.undocumented;
    const stress = (r.primary_stress || "").toUpperCase();
    fitOverrides[String(r.region_id)] = {
      color,
      badge: r.documented
        ? `${Math.round(r.suitability_score)}/100 · ${stress}`
        : "No stress evidence",
    };
  }

  const topFits = (suitability?.regions ?? []).filter((r) => r.eligible).slice(0, 8);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Back button */}
      <Link
        href="/varieties"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition-colors hover:text-primary-600"
      >
        <ArrowLeft size={16} />
        Back to Varieties
      </Link>

      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-700 via-primary-600 to-leaf-600 p-8 text-white shadow-xl md:p-12">
        <div className="relative z-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-sm font-medium backdrop-blur-sm">
                {variety.crop_type}
              </span>
              <div className="mt-3">
                <ClassificationBadge
                  varietyClass={variety.variety_class}
                  note={variety.classification_note}
                />
              </div>
              <h1 className="mt-4 font-display text-4xl font-bold md:text-5xl">
                {variety.name}
              </h1>
              {localName && localName !== variety.name && (
                <p className="mt-2 text-xl text-primary-200 italic">
                  {localName}
                </p>
              )}
              <p className="mt-2 flex items-center gap-1 text-primary-200">
                <MapPin size={16} />
                {variety.origin_district ? `${variety.origin_district}, ` : ""}{variety.origin_state}
              </p>
            </div>
            <div
              className={`rounded-xl border px-4 py-2 backdrop-blur-sm ${confidenceColor}`}
            >
              <div className="flex items-center gap-2">
                <Shield size={16} />
                <span className="text-sm font-bold">
                  Data Confidence: {displayConfidence}
                </span>
              </div>
            </div>
          </div>
          <p className="mt-6 max-w-3xl text-primary-100 leading-relaxed">
            {variety.description}
          </p>
          {variety.classification_note && (
            <p className="mt-3 max-w-3xl border-l-2 border-white/30 pl-3 text-sm text-primary-200/90">
              Classification: {variety.classification_note}
            </p>
          )}
        </div>
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-white/5 blur-3xl" />
        <div className="absolute right-20 bottom-10 opacity-10">
          <Sprout size={160} />
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        {/* Radar Chart */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-xl font-bold text-gray-900">
            Tolerance Profile
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Stress tolerance scores (1–5 scale)
          </p>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="75%">
                <PolarGrid stroke="#e5e7eb" />
                <PolarAngleAxis
                  dataKey="trait"
                  tick={{ fill: "#374151", fontSize: 13, fontWeight: 600 }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 5]}
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                />
                <Radar
                  name="Tolerance"
                  dataKey="value"
                  stroke="#059669"
                  fill="#10b981"
                  fillOpacity={0.3}
                  strokeWidth={2}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #e5e7eb",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {radarData.map((d) => (
              <ToleranceBadge key={d.trait} label={d.trait} value={d.value} />
            ))}
          </div>
        </div>

        {/* Details Grid */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-gray-900">
              Variety Details
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {details.map((d) => {
                const Icon = d.icon;
                return (
                  <div
                    key={d.label}
                    className="rounded-xl bg-gray-50 p-4 transition-colors hover:bg-primary-50"
                  >
                    <div className="mb-2 flex items-center gap-2 text-gray-400">
                      <Icon size={16} />
                      <span className="text-xs font-medium uppercase tracking-wider">
                        {d.label}
                      </span>
                    </div>
                    <p className="font-semibold text-gray-800">{d.value}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Nutrition Info */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-bold text-gray-900">
              Nutrition Information
            </h2>
            <p className="mt-3 text-gray-600 leading-relaxed">
              {variety.nutritional_highlights || "No nutrition data available."}
            </p>
          </div>
        </div>
      </div>

      {/* Region suitability */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-gray-900">
              <MapIcon size={20} className="text-primary-600" />
              Where This Variety Fits
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Every catalogued region is scored with the same engine used for
              recommendations. A region only clears the bar when this variety
              has documented stress evidence there and the regional cropping
              pattern supports its crop.
            </p>
          </div>
          <Link
            href={`/compare?tab=varieties&variety=${variety.id}`}
            className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <Columns3 size={14} /> Compare varieties
          </Link>
        </div>

        {suitabilityFailed ? (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Region suitability could not be computed right now. No placeholder
            map is shown.
          </div>
        ) : !suitability ? (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-200" />
              ))}
            </div>
            <div className="h-[380px] animate-pulse rounded-2xl bg-gray-200" />
          </div>
        ) : (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-gray-50 p-4">
                <div className="flex items-center gap-2 text-gray-400">
                  <Target size={14} />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Regions clearing the bar
                  </span>
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-gray-900">
                  {suitability.eligible_regions}
                  <span className="ml-1 text-sm font-medium text-gray-500">
                    / {suitability.total_regions}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 p-4">
                <div className="flex items-center gap-2 text-gray-400">
                  <Shield size={14} />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Documented stress evidence
                  </span>
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-gray-900">
                  {suitability.documented_regions}
                  <span className="ml-1 text-sm font-medium text-gray-500">
                    regions
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 p-4">
                <div className="flex items-center gap-2 text-gray-400">
                  <FileWarning size={14} />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Evidence threshold
                  </span>
                </div>
                <p className="mt-1 font-display text-2xl font-bold text-gray-900">
                  ≥ {Math.round(suitability.minimum_score)}
                  <span className="ml-0.5 text-sm font-medium text-gray-500">
                    /100
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-4">
              <SuitabilityMap
                regions={fitRegions}
                regionOverrides={fitOverrides}
                center={[22.5, 82.5]}
                zoom={5}
                height="380px"
                showLegend
                legendTitle="Suitability"
                legendItems={FIT_LEGEND}
              />
            </div>

            {topFits.length > 0 ? (
              <div className="mt-5">
                <h3 className="text-sm font-semibold text-gray-900">
                  Top eligible regions
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {topFits.map((r) => (
                    <Link
                      key={String(r.region_id)}
                      href={`/recommend?state=${encodeURIComponent(
                        r.state || ""
                      )}&district=${encodeURIComponent(
                        r.district || r.name || ""
                      )}&stress_type=${encodeURIComponent(
                        r.primary_stress || ""
                      )}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 px-4 py-2.5 transition-colors hover:border-primary-200 hover:bg-primary-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-gray-800">
                          {r.name}
                        </span>
                        <span className="block truncate text-xs text-gray-500">
                          {[r.district, r.state].filter(Boolean).join(", ")}
                        </span>
                      </span>
                      <span className="flex-shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-bold text-primary-700">
                        {Math.round(r.suitability_score)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                  <FileWarning size={16} />
                  No region clears the evidence bar for this variety yet.
                </p>
                <p className="mt-1 text-sm text-amber-800">
                  The map still shows where stress evidence exists and which
                  regions score below the threshold. Absence of a match
                  reflects missing documentation, not proof the variety cannot
                  grow there.
                </p>
              </div>
            )}

            <p className="mt-4 text-xs text-gray-500">
              Trait scores sourced from {evidenceSources.length} cited
              reference{evidenceSources.length === 1 ? "" : "s"} on this
              record. Grey regions have no documented tolerance for their
              primary stress.
            </p>
          </>
        )}
      </div>

      {/* Trait evidence cards */}
      {evidenceCards.length > 0 && (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-gray-900">
            <Shield size={20} className="text-primary-600" />
            Evidence &amp; Trust Cards
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Verified, Reported, Inferred and Unknown are distinct. Unknown means the catalogue has
            no adequate information — not that the trait is absent in the field.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {evidenceCards.map((card) => (
              <EvidenceTrustCard key={card.trait_key} card={card} showVariety={false} />
            ))}
          </div>
        </div>
      )}

      {/* Evidence / Sources */}
      {sourceRefs.length > 0 && (
        <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-gray-900">
            <BookOpen size={20} className="text-primary-600" />
            Evidence & Sources
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sourceRefs.map((ref, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-xl bg-gray-50 p-4"
              >
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-primary-100 text-xs font-bold text-primary-700">
                  {i + 1}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800">{ref}</p>
                  <span className="text-xs text-gray-400">
                    Cited reference on record
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-gray-500">
            <ExternalLink size={12} className="mt-0.5 flex-shrink-0" />
            References are catalogued as text; confirm the primary publication
            before citing or using this record in a breeding decision.
          </p>
        </div>
      )}

      {/* Sourcing */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-gray-900">
          <Warehouse size={20} className="text-earth-600" />
          Where to Source
        </h2>
        {originBanks.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {originBanks.map((bank) => (
              <a
                key={String(bank.id)}
                href={bank.website || undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl border border-gray-100 bg-gray-50 p-4 transition-colors hover:border-primary-200 hover:bg-primary-50"
              >
                <p className="text-sm font-semibold text-gray-800">
                  {bank.name}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {bank.organization}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {bank.district}, {bank.state}
                </p>
                {bank.website && (
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary-600">
                    <ExternalLink size={10} />
                    Visit institution
                  </span>
                )}
              </a>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-medium text-amber-900">
              Sourcing gap: no collaborating seed bank is registered in{" "}
              {variety.origin_state || "this state"} yet.
            </p>
            <p className="mt-1 text-sm text-amber-800">
              Gene-bank material for this accession can typically be requested
              from NBPGR (New Delhi) under a material transfer agreement; verify
              availability and phytosanitary terms before procurement.
            </p>
            <a
              href="https://nbpgr.ernet.in"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-800"
            >
              NBPGR gene bank
              <ExternalLink size={12} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
