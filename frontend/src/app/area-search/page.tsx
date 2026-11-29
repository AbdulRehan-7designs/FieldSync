"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  PenLine, Trash2, Info, Sprout, Thermometer, Wheat,
  MapPin, ChevronRight, AlertTriangle, BarChart3,
  Lightbulb, Layers, CheckCircle2, X, Landmark,
} from "lucide-react";
import { ClimateRegion, MapDataResponse, SeedBank } from "@/types";
import { fetchMapData } from "@/lib/api";
import { getStressColor } from "@/components/StressIcon";

const PolygonDrawMap = dynamic(() => import("@/components/PolygonDrawMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-xl bg-gray-100">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
        <p className="mt-4 text-sm text-gray-500">Loading map…</p>
      </div>
    </div>
  ),
});

function extractRegions(data: MapDataResponse): ClimateRegion[] {
  return data.regions.features.map((f) => ({
    ...f.properties,
    id: f.properties.id as string,
    name: f.properties.name as string,
    state: f.properties.state as string,
    district: f.properties.district as string,
    latitude: f.geometry.coordinates[1],
    longitude: f.geometry.coordinates[0],
    primary_stress: f.properties.primary_stress as string,
    secondary_stresses: f.properties.secondary_stresses as string[],
    climate_zone: f.properties.climate_zone as string,
    vulnerability_score: f.properties.vulnerability_score as number | undefined,
    matched_variety_count: (f.properties.matched_variety_count as number | undefined) ?? 0,
    catalogued_varieties_in_state: (f.properties.catalogued_varieties_in_state as number | undefined) ?? 0,
    research_priority: Boolean(f.properties.research_priority),
  }));
}

function extractSeedBanks(data: MapDataResponse): SeedBank[] {
  return data.seed_banks.features.map((f) => ({
    ...f.properties,
    id: f.properties.id as string,
    name: f.properties.name as string,
    state: f.properties.state as string,
    district: f.properties.district as string,
    latitude: f.geometry.coordinates[1],
    longitude: f.geometry.coordinates[0],
  }));
}

/* ── Helpers ── */
function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce((acc, item) => {
    const k = key(item);
    (acc[k] = acc[k] ?? []).push(item);
    return acc;
  }, {} as Record<string, T[]>);
}

function StressChip({ stress, count }: { stress: string; count: number }) {
  const color = getStressColor(stress);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
      style={{ borderColor: color + "40", background: color + "12", color }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {stress.charAt(0).toUpperCase() + stress.slice(1)} · {count}
    </span>
  );
}

export default function AreaSearchPage() {
  const [allRegions, setAllRegions] = useState<ClimateRegion[]>([]);
  const [allSeedBanks, setAllSeedBanks] = useState<SeedBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drawMode, setDrawMode] = useState(false);
  const [vertexCount, setVertexCount] = useState(0);
  const [finishTrigger, setFinishTrigger] = useState(0);
  const [clearTrigger, setClearTrigger] = useState(0);
  const [matched, setMatched] = useState<ClimateRegion[] | null>(null);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    fetchMapData()
      .then((d) => {
        setAllRegions(extractRegions(d));
        setAllSeedBanks(extractSeedBanks(d));
      })
      .catch(() => setError("Map data could not be loaded. No substitute data is shown."))
      .finally(() => setLoading(false));
  }, []);

  /* Seed banks inside the polygon bbox (approximate) */
  const matchedSeedBanks =
    matched && allSeedBanks.filter((b) =>
      matched.some((r) => r.state === b.state)
    );

  /* Stress breakdown */
  const stressCounts = matched
    ? Object.entries(groupBy(matched, (r) => r.primary_stress || "unknown"))
        .sort((a, b) => b[1].length - a[1].length)
    : [];

  /* State breakdown */
  const stateCounts = matched
    ? Object.entries(groupBy(matched, (r) => r.state ?? "Unknown"))
        .sort((a, b) => b[1].length - a[1].length)
    : [];

  /* Variety estimate */
  const totalVarieties = matched
    ? matched.reduce((s, r) => s + (r.matched_variety_count ?? 0), 0)
    : 0;

  const avgVulnerability = matched?.length
    ? (matched.reduce((s, r) => s + (r.vulnerability_score ?? 5), 0) / matched.length).toFixed(1)
    : null;

  /* Build query for downstream pages */
  const topState = stateCounts[0]?.[0] ?? "";
  const topStress = stressCounts[0]?.[0] ?? "";
  const recQuery = new URLSearchParams({ state: topState, stress_type: topStress }).toString();
  const intercropQuery = new URLSearchParams({ state: topState, stress_type: topStress }).toString();

  function handleStartDraw() {
    setClearTrigger((c) => c + 1);
    setVertexCount(0);
    setMatched(null);
    setHasDrawn(false);
    setDrawMode(true);
  }

  function handleClear() {
    setClearTrigger((c) => c + 1);
    setVertexCount(0);
    setDrawMode(false);
    setMatched(null);
    setHasDrawn(false);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Header */}
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700">
          <PenLine size={14} />
          Polygon Area Search
        </div>
        <h1 className="section-title">
          Draw an area, get <span className="gradient-text">instant insights</span>
        </h1>
        <p className="section-subtitle max-w-3xl">
          Mark any region on the map — a district, farming zone or river basin —
          and FieldSync will instantly tell you the climate stresses, traditional
          varieties, seed banks, and actionable recommendations for that area.
        </p>
      </div>

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {!drawMode && !hasDrawn && (
          <button
            onClick={handleStartDraw}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-violet-200 transition-all hover:bg-violet-700 hover:-translate-y-0.5"
          >
            <PenLine size={16} />
            Draw Area
          </button>
        )}
        {drawMode && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-700">
              <PenLine size={15} />
              {vertexCount < 3
                ? `Click map to place points (${vertexCount}/3 min)`
                : `${vertexCount} points placed · Click first dot, double-click, or click Finish`}
            </span>
            {vertexCount >= 3 && (
              <button
                onClick={() => setFinishTrigger((f) => f + 1)}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-violet-200 transition-all hover:bg-violet-700"
              >
                <CheckCircle2 size={15} /> Finish &amp; Analyze
              </button>
            )}
            <button
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              <X size={15} /> Cancel
            </button>
          </div>
        )}
        {hasDrawn && !drawMode && (
          <div className="flex items-center gap-3">
            <button
              onClick={handleStartDraw}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-violet-200 transition-all hover:bg-violet-700"
            >
              <PenLine size={16} /> Draw New Area
            </button>
            <button
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              <Trash2 size={15} /> Clear
            </button>
          </div>
        )}

        {/* Instruction pill */}
        {!drawMode && !hasDrawn && (
          <span className="flex items-center gap-2 text-xs text-gray-400">
            <Info size={13} />
            Click &quot;Draw Area&quot; then trace any polygon on the map
          </span>
        )}
      </div>

      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <AlertTriangle size={18} className="mt-0.5 text-amber-500 flex-shrink-0" />
          <p className="text-sm text-amber-800">{error}</p>
        </div>
      )}

      {/* Map + Results layout */}
      <div className="grid gap-6 lg:grid-cols-5">

        {/* Map (wider) */}
        <div className="lg:col-span-3">
          <div className={`relative overflow-hidden rounded-2xl border-2 shadow-sm transition-all ${
            drawMode ? "border-violet-400 shadow-violet-100" : "border-gray-200"
          }`}>
            {loading ? (
              <div className="flex h-[520px] items-center justify-center bg-gray-50">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
              </div>
            ) : (
              <PolygonDrawMap
                regions={allRegions}
                drawMode={drawMode}
                finishTrigger={finishTrigger}
                clearTrigger={clearTrigger}
                onVertexCountChange={setVertexCount}
                height="520px"
                onPolygonResult={(regions) => {
                  setMatched(regions);
                  setHasDrawn(true);
                  setDrawMode(false);
                }}
              />
            )}
            {/* Legend overlay */}
            <div className="absolute bottom-3 left-3 z-[1000] rounded-xl bg-white/90 px-3 py-2 shadow text-xs backdrop-blur-sm">
              {[
                { label: "Drought", color: "#ef4444" }, { label: "Flood", color: "#3b82f6" },
                { label: "Heat", color: "#f97316" }, { label: "Salinity", color: "#06b6d4" },
                { label: "Cold", color: "#a855f7" },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-1.5 mb-0.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-white shadow-sm" style={{ background: s.color }} />
                  <span className="text-gray-600">{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Results panel */}
        <div className="lg:col-span-2">
          {!hasDrawn ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50 p-8 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-50">
                <PenLine size={28} className="text-violet-500" />
              </div>
              <h3 className="font-display text-lg font-bold text-gray-700">Draw a polygon</h3>
              <p className="mt-2 text-sm text-gray-400 max-w-xs">
                Click "Draw Area" and trace your farm, district or region. Double-click to finish and see all insights.
              </p>
            </div>
          ) : matched && matched.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-200 bg-amber-50 p-8 text-center min-h-[300px]">
              <AlertTriangle size={32} className="mb-3 text-amber-400" />
              <h3 className="font-bold text-amber-800">No catalogued regions found</h3>
              <p className="mt-1 text-sm text-amber-700">
                The drawn polygon doesn't overlap any catalogued climate regions. Try a larger area over central India.
              </p>
            </div>
          ) : matched ? (
            <div className="space-y-4 overflow-y-auto max-h-[560px] pr-1">

              {/* Summary card */}
              <div className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
                <h2 className="font-display text-lg font-bold text-violet-900 mb-3 flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-violet-600" />
                  Area Summary
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Regions found", value: matched.length, icon: MapPin },
                    { label: "States covered", value: stateCounts.length, icon: Sprout },
                    { label: "Matched varieties", value: totalVarieties, icon: Wheat },
                    { label: "Avg vulnerability", value: avgVulnerability ? `${avgVulnerability}/10` : "N/A", icon: Thermometer },
                  ].map(({ label, value, icon: Icon }) => (
                    <div key={label} className="rounded-xl bg-white p-3 shadow-sm">
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
                        <Icon size={12} /> {label}
                      </div>
                      <p className="text-xl font-bold text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stress breakdown */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2 text-sm">
                  <Thermometer size={15} className="text-orange-500" />
                  Climate Stress Breakdown
                </h3>
                <div className="flex flex-wrap gap-2">
                  {stressCounts.map(([stress, regions]) => (
                    <StressChip key={stress} stress={stress} count={regions.length} />
                  ))}
                </div>
                {/* Visual bars */}
                <div className="mt-3 space-y-2">
                  {stressCounts.map(([stress, regions]) => {
                    const pct = Math.round((regions.length / matched.length) * 100);
                    const color = getStressColor(stress);
                    return (
                      <div key={stress}>
                        <div className="flex justify-between text-xs text-gray-500 mb-0.5">
                          <span>{stress.charAt(0).toUpperCase() + stress.slice(1)}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-gray-100">
                          <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* States */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2 text-sm">
                  <MapPin size={15} className="text-primary-600" />
                  States in Selected Area
                </h3>
                <div className="space-y-2">
                  {stateCounts.map(([state, regions]) => (
                    <div key={state} className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-700">{state}</span>
                      <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-700">
                        {regions.length} region{regions.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Nearby seed banks */}
              {matchedSeedBanks && matchedSeedBanks.length > 0 && (
                <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                  <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2 text-sm">
                    <Landmark size={15} className="text-earth-600" />
                    Seed Banks in These States
                  </h3>
                  <div className="space-y-2">
                    {matchedSeedBanks.slice(0, 5).map((b) => (
                      <div key={b.id} className="text-xs">
                        <p className="font-semibold text-gray-800">{b.name}</p>
                        <p className="text-gray-400">{b.district}, {b.state}</p>
                      </div>
                    ))}
                    {matchedSeedBanks.length > 5 && (
                      <Link href="/seed-banks" className="text-xs font-semibold text-primary-600 hover:underline">
                        +{matchedSeedBanks.length - 5} more →
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* Action links */}
              <div className="rounded-2xl border border-gray-100 bg-gradient-to-br from-primary-50 to-leaf-50 p-5">
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2 text-sm">
                  <BarChart3 size={15} className="text-primary-600" />
                  Actions for this area
                </h3>
                <div className="space-y-2">
                  <Link
                    href={`/recommend?${recQuery}`}
                    className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm hover:shadow-md transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <Lightbulb size={15} className="text-amber-500" />
                      Get variety recommendations
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </Link>
                  <Link
                    href={`/intercrop?${intercropQuery}`}
                    className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm hover:shadow-md transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <Layers size={15} className="text-leaf-600" />
                      Plan intercrop mix
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </Link>
                  <Link
                    href={`/insights`}
                    className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm hover:shadow-md transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <BarChart3 size={15} className="text-violet-600" />
                      View crop price &amp; trend insights
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </Link>
                  <Link
                    href={`/gaps?${recQuery}`}
                    className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm hover:shadow-md transition-all"
                  >
                    <span className="flex items-center gap-2">
                      <Sprout size={15} className="text-primary-600" />
                      Biodiversity gap radar
                    </span>
                    <ChevronRight size={15} className="text-gray-400" />
                  </Link>
                </div>
              </div>

              {/* Region list */}
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2 text-sm">
                  <MapPin size={15} className="text-gray-500" />
                  Catalogued Regions ({matched.length})
                </h3>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {matched.map((r) => {
                    const color = getStressColor(r.primary_stress || "");
                    return (
                      <div key={String(r.id)} className="flex items-center gap-3 py-1">
                        <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: color }} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-gray-800">{r.name}</p>
                          <p className="truncate text-[11px] text-gray-400">{r.district}, {r.state}</p>
                        </div>
                        <span className="text-[10px] font-bold uppercase" style={{ color }}>
                          {r.primary_stress}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
