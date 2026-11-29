"use client";

import React, { useEffect, useState } from "react";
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
import { CropVariety, EvidenceCard, SeedBank, VarietyDetailResponse } from "@/types";
import { fetchVariety, fetchSeedBanks } from "@/lib/api";
import ToleranceBadge from "@/components/ToleranceBadge";
import ClassificationBadge from "@/components/ClassificationBadge";
import EvidenceTrustCard from "@/components/EvidenceTrustCard";
import { SkeletonProfile, SkeletonText } from "@/components/Skeletons";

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
  if (l === "high")
    return "border-[#8faf93]/40 bg-[#8faf93]/10 text-[#d3e2d3]";
  if (l === "medium" || l === "inferred")
    return "border-[#d3b583]/40 bg-[#d3b583]/10 text-[#e8d8b6]";
  return "border-bone/20 bg-bone/5 text-bone/60";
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
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="shell py-10">
        <div className="mb-6 skeleton h-3 w-32" />
        <div className="hero-section p-8 md:p-12">
          <div className="skeleton-dark h-3 w-24" />
          <div className="mt-4 skeleton-dark h-10 w-2/3" />
          <div className="mt-4 skeleton-dark h-3 w-1/2" />
          <div className="mt-6 space-y-2">
            <SkeletonText lines={2} className="max-w-3xl opacity-40" />
          </div>
        </div>
        <SkeletonProfile className="mt-10" />
      </div>
    );
  }

  if (!variety) {
    return (
      <div className="shell py-10">
        <Link
          href="/varieties"
          className="mb-6 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-mute transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} />
          Back to Varieties
        </Link>
        <div
          role="alert"
          className="border border-earth-300/60 bg-earth-50 px-6 py-10 text-center"
        >
          <AlertTriangle size={28} className="mx-auto mb-3 text-earth-600" />
          <h1 className="font-display text-lg text-earth-900">
            Variety record unavailable
          </h1>
          <p className="mt-2 text-sm text-earth-900/85">
            {error || "This variety could not be loaded."}
          </p>
          <p className="mx-auto mt-4 max-w-md text-sm text-earth-900/70">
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

  return (
    <div className="shell py-10">
      {/* Back button */}
      <Link
        href="/varieties"
        className="mb-6 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-mute transition-colors hover:text-ink"
      >
        <ArrowLeft size={14} />
        Back to Varieties
      </Link>

      {/* Hero */}
      <div className="hero-section p-8 md:p-12">
        <div className="relative z-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 border border-bone/25 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-bone/70">
                {variety.crop_type}
              </span>
              <div className="mt-3">
                <ClassificationBadge
                  varietyClass={variety.variety_class}
                  note={variety.classification_note}
                />
              </div>
              <h1 className="mt-4 font-display text-4xl font-medium tracking-[-0.02em] text-bone md:text-5xl">
                {variety.name}
              </h1>
              {localName && localName !== variety.name && (
                <p className="mt-2 font-display text-xl italic text-bone/55">
                  {localName}
                </p>
              )}
              <p className="mt-2 flex items-center gap-1.5 text-sm text-bone/55">
                <MapPin size={14} />
                {variety.origin_district ? `${variety.origin_district}, ` : ""}{variety.origin_state}
              </p>
            </div>
            <div
              className={`border px-3 py-1.5 backdrop-blur-sm ${confidenceColor}`}
            >
              <div className="flex items-center gap-2">
                <Shield size={13} />
                <span className="font-mono text-[9px] uppercase tracking-[0.1em]">
                  Data confidence: {displayConfidence}
                </span>
              </div>
            </div>
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-bone/70">
            {variety.description}
          </p>
          {variety.classification_note && (
            <p className="mt-3 max-w-3xl border-l-2 border-bone/20 pl-3 text-xs leading-relaxed text-bone/50">
              Classification: {variety.classification_note}
            </p>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Radar Chart */}
        <div className="border border-line bg-white p-6">
          <p className="data-label">Trait evidence</p>
          <h2 className="mt-1.5 font-display text-xl font-medium text-ink">
            Tolerance profile
          </h2>
          <p className="mt-1 text-sm text-ink-mute">
            Stress tolerance scores (1–5 scale)
          </p>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="75%">
                <PolarGrid stroke="#e4ddce" />
                <PolarAngleAxis
                  dataKey="trait"
                  tick={{ fill: "#4a4a40", fontSize: 11, fontFamily: "IBM Plex Mono, monospace" }}
                />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 5]}
                  tick={{ fill: "#8a8577", fontSize: 10, fontFamily: "IBM Plex Mono, monospace" }}
                />
                <Radar
                  name="Tolerance"
                  dataKey="value"
                  stroke="#2f5a3f"
                  fill="#6b8f6d"
                  fillOpacity={0.22}
                  strokeWidth={1.5}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 2,
                    border: "1px solid #e4ddce",
                    background: "#faf7f0",
                    boxShadow: "none",
                    fontSize: 11,
                    fontFamily: "IBM Plex Mono, monospace",
                    color: "#1c1b17",
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 space-y-1.5 border-t border-line pt-4">
            {radarData.map((d) => (
              <ToleranceBadge key={d.trait} label={d.trait} value={d.value} />
            ))}
          </div>
        </div>

        {/* Details Grid */}
        <div className="space-y-6">
          <div className="border border-line bg-white p-6">
            <p className="data-label">Passport</p>
            <h2 className="mt-1.5 font-display text-xl font-medium text-ink">
              Variety details
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-px border border-line bg-line">
              {details.map((d) => {
                const Icon = d.icon;
                return (
                  <div
                    key={d.label}
                    className="bg-bone p-4 transition-colors hover:bg-ivory"
                  >
                    <div className="mb-2 flex items-center gap-1.5 text-ink-mute">
                      <Icon size={13} />
                      <span className="font-mono text-[9px] uppercase tracking-[0.1em]">
                        {d.label}
                      </span>
                    </div>
                    <p className="text-sm font-medium leading-snug text-ink">{d.value}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Nutrition Info */}
          <div className="border border-line bg-white p-6">
            <p className="data-label">Composition</p>
            <h2 className="mt-1.5 font-display text-xl font-medium text-ink">
              Nutrition information
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              {variety.nutritional_highlights || "No nutrition data available."}
            </p>
          </div>
        </div>
      </div>

      {/* Trait evidence cards */}
      {evidenceCards.length > 0 && (
        <div className="mt-6 border border-line bg-white p-6">
          <div className="flex items-center gap-2">
            <Shield size={17} className="text-primary-600" />
            <h2 className="font-display text-xl font-medium text-ink">
              Evidence &amp; trust cards
            </h2>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-mute">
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
        <div className="mt-6 border border-line bg-white p-6">
          <div className="flex items-center gap-2">
            <BookOpen size={17} className="text-primary-600" />
            <h2 className="font-display text-xl font-medium text-ink">
              Evidence &amp; sources
            </h2>
          </div>
          <div className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {sourceRefs.map((ref, i) => (
              <div
                key={i}
                className="flex items-start gap-3 bg-bone p-4"
              >
                <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center border border-line bg-ivory font-mono text-[10px] text-ink-soft">
                  {i + 1}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug text-ink">{ref}</p>
                  <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-mute">
                    Cited reference on record
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-mute">
            <ExternalLink size={12} className="mt-0.5 flex-shrink-0" />
            References are catalogued as text; confirm the primary publication
            before citing or using this record in a breeding decision.
          </p>
        </div>
      )}

      {/* Sourcing */}
      <div className="mt-6 border border-line bg-white p-6">
        <div className="flex items-center gap-2">
          <Warehouse size={17} className="text-earth-600" />
          <h2 className="font-display text-xl font-medium text-ink">
            Where to source
          </h2>
        </div>
        {originBanks.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {originBanks.map((bank) => (
              <a
                key={String(bank.id)}
                href={bank.website || undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-line bg-bone p-4 transition-colors hover:border-ink/30 hover:bg-ivory"
              >
                <p className="text-sm font-medium text-ink">
                  {bank.name}
                </p>
                <p className="mt-0.5 text-xs text-ink-mute">
                  {bank.organization}
                </p>
                <p className="mt-1 text-xs text-ink-mute">
                  {bank.district}, {bank.state}
                </p>
                {bank.website && (
                  <span className="mt-2 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-primary-700">
                    <ExternalLink size={10} />
                    Visit institution
                  </span>
                )}
              </a>
            ))}
          </div>
        ) : (
          <div className="mt-4 border border-earth-300/60 bg-earth-50 p-4">
            <p className="text-sm font-medium text-earth-900">
              Sourcing gap: no collaborating seed bank is registered in{" "}
              {variety.origin_state || "this state"} yet.
            </p>
            <p className="mt-1 text-sm leading-relaxed text-earth-900/80">
              Gene-bank material for this accession can typically be requested
              from NBPGR (New Delhi) under a material transfer agreement; verify
              availability and phytosanitary terms before procurement.
            </p>
            <a
              href="https://nbpgr.ernet.in"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-earth-900 underline-offset-4 hover:underline"
            >
              NBPGR gene bank
              <ExternalLink size={11} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}