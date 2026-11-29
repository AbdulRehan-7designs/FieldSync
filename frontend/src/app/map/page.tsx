"use client";

import React, { useEffect, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Search,
  ChevronRight,
  Layers,
  Info,
  AlertTriangle,
  Warehouse,
  Flag,
  Flame,
} from "lucide-react";
import { ClimateRegion, MapDataResponse, SeedBank } from "@/types";
import { fetchMapData } from "@/lib/api";
import StressIcon, { getStressColor } from "@/components/StressIcon";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[600px] items-center justify-center rounded-xl bg-gray-100">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
        <p className="mt-4 text-sm text-gray-500">Loading map...</p>
      </div>
    </div>
  ),
});

/** Convert GeoJSON features to flat ClimateRegion-like objects */
function extractRegionsFromGeoJSON(mapData: MapDataResponse): ClimateRegion[] {
  return mapData.regions.features.map((f) => ({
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
    catalogued_varieties_in_state:
      (f.properties.catalogued_varieties_in_state as number | undefined) ?? 0,
    research_priority: Boolean(f.properties.research_priority),
  }));
}

function extractSeedBanksFromGeoJSON(mapData: MapDataResponse): SeedBank[] {
  return mapData.seed_banks.features.map((f) => ({
    ...f.properties,
    id: f.properties.id as string,
    name: f.properties.name as string,
    state: f.properties.state as string,
    district: f.properties.district as string,
    latitude: f.geometry.coordinates[1],
    longitude: f.geometry.coordinates[0],
  }));
}

export default function MapPage() {
  const [regions, setRegions] = useState<ClimateRegion[]>([]);
  const [seedBanks, setSeedBanks] = useState<SeedBank[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<ClimateRegion | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [stressFilter, setStressFilter] = useState<string | null>(null);
  const [showPriorityOnly, setShowPriorityOnly] = useState(false);
  const [showSeedBanks, setShowSeedBanks] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMapData()
      .then((data) => {
        setRegions(extractRegionsFromGeoJSON(data));
        setSeedBanks(extractSeedBanksFromGeoJSON(data));
      })
      .catch(() => {
        setError(
          "Live region data could not be loaded. No sample regions are substituted because unsourced locations would misrepresent the catalogue."
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredRegions = regions.filter((r) => {
    const matchesSearch =
      !searchQuery ||
      (r.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.state || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.district || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStress = !stressFilter || r.primary_stress === stressFilter;
    const matchesPriority = !showPriorityOnly || r.research_priority;
    return matchesSearch && matchesStress && matchesPriority;
  });

  const handleRegionClick = useCallback((region: ClimateRegion) => {
    setSelectedRegion(region);
  }, []);

  const stressCounts = regions.reduce(
    (acc, r) => {
      const s = r.primary_stress || "unknown";
      acc[s] = (acc[s] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="section-title">
          Climate <span className="gradient-text">Stress Map</span>
        </h1>
        <p className="section-subtitle">
          Explore climate-stressed regions across India and discover which
          traditional varieties can thrive there.
        </p>
      </div>

      {/* Stress Filter Chips */}
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => setStressFilter(null)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
            !stressFilter
              ? "border-primary-300 bg-primary-50 text-primary-700"
              : "border-gray-300 text-gray-600 hover:border-gray-400"
          }`}
        >
          <Layers size={14} />
          All ({regions.length})
        </button>
        {Object.entries(stressCounts).map(([stress, count]) => (
          <button
            key={stress}
            onClick={() =>
              setStressFilter(stressFilter === stress ? null : stress)
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
              stressFilter === stress
                ? "border-primary-300 bg-primary-50 text-primary-700"
                : "border-gray-300 text-gray-600 hover:border-gray-400"
            }`}
          >
            <StressIcon stress={stress} size={14} />
            {stress.charAt(0).toUpperCase() + stress.slice(1)} ({count})
          </button>
        ))}
      </div>

      {/* Layer toggles */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
          Map layers
        </span>
        <button
          onClick={() => setShowSeedBanks((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
            showSeedBanks
              ? "border-earth-300 bg-earth-50 text-earth-700"
              : "border-gray-300 text-gray-500 hover:border-gray-400"
          }`}
        >
          <Warehouse size={14} />
          Seed banks ({seedBanks.length})
        </button>
        <button
          onClick={() => setShowPriorityOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
            showPriorityOnly
              ? "border-red-300 bg-red-50 text-red-700"
              : "border-gray-300 text-gray-500 hover:border-gray-400"
          }`}
        >
          <Flag size={14} />
          Research priority only
        </button>

        {/* ── Heatmap toggle switch ── */}
        <div className="ml-auto flex items-center gap-3 rounded-full border border-gray-200 bg-gray-50 px-4 py-2 shadow-sm">
          <Flame size={14} className={showHeatmap ? "text-orange-500" : "text-gray-400"} />
          <span className="text-sm font-semibold text-gray-700">Heatmap</span>
          <button
            role="switch"
            aria-checked={showHeatmap}
            onClick={() => setShowHeatmap((v) => !v)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
              showHeatmap ? "bg-orange-500" : "bg-gray-200"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                showHeatmap ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
          <span className={`text-xs font-medium ${showHeatmap ? "text-orange-600" : "text-gray-400"}`}>
            {showHeatmap ? "ON" : "OFF"}
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-amber-500" />
          <div>
            <h3 className="font-semibold text-amber-900">Map data unavailable</h3>
            <p className="mt-1 text-sm text-amber-800">{error}</p>
          </div>
        </div>
      )}

      <div className="flex gap-6">
        {/* Map */}
        <div className="flex-1">
          {loading ? (
            <div className="flex h-[600px] items-center justify-center rounded-xl bg-gray-100">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
            </div>
          ) : (
            <MapComponent
              regions={filteredRegions}
              seedBanks={showSeedBanks ? seedBanks.filter((b) => !searchQuery || (b.state || "").toLowerCase().includes(searchQuery.toLowerCase())) : []}
              center={[22.5, 82.5]}
              zoom={5}
              height="600px"
              onRegionClick={handleRegionClick}
              selectedRegionId={selectedRegion ? String(selectedRegion.id) : null}
              showLegend
              showHeatmap={showHeatmap}
            />
          )}
        </div>

        {/* Side Panel */}
        <aside className="hidden w-80 flex-shrink-0 lg:block">
          <div className="sticky top-24 rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-200 p-4">
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  placeholder="Search regions..."
                  className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="max-h-[500px] overflow-y-auto">
              {filteredRegions.map((region) => (
                <button
                  key={String(region.id)}
                  onClick={() => setSelectedRegion(region)}
                  className={`flex w-full items-start gap-3 border-b border-gray-100 p-4 text-left transition-all hover:bg-primary-50 ${
                    selectedRegion?.id === region.id ? "bg-primary-50" : ""
                  }`}
                >
                  <div
                    className="mt-1 h-3 w-3 flex-shrink-0 rounded-full"
                    style={{
                      backgroundColor: getStressColor(region.primary_stress || ""),
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900">
                      {region.name}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {region.district}, {region.state}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor:
                            getStressColor(region.primary_stress || "") + "15",
                          color: getStressColor(region.primary_stress || ""),
                        }}
                      >
                        {(region.primary_stress || "").toUpperCase()}
                      </span>
                      {region.research_priority && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600"
                          title={`${region.catalogued_varieties_in_state ?? 0} catalogued varieties recorded in ${region.state}; documentation priority`}
                        >
                          <Flag size={9} />
                          DOCUMENTATION PRIORITY
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    size={14}
                    className="mt-1 flex-shrink-0 text-gray-300"
                  />
                </button>
              ))}
              {filteredRegions.length === 0 && (
                <div className="p-8 text-center">
                  <Info size={24} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-sm text-gray-500">No regions match</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Selected Region Details */}
      {selectedRegion && (
        <div className="mt-6 animate-slide-up rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3">
                <StressIcon stress={selectedRegion.primary_stress || ""} size={24} withLabel />
                <h2 className="font-display text-2xl font-bold text-gray-900">
                  {selectedRegion.name}
                </h2>
              </div>
              <p className="mt-1 text-gray-500">
                {selectedRegion.district}, {selectedRegion.state}
              </p>
            </div>
            <button
              onClick={() => setSelectedRegion(null)}
              aria-label="Close region details"
              className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              ✕
            </button>
          </div>
          <p className="mt-4 text-gray-600">{selectedRegion.description}</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Avg Rainfall</p>
              <p className="text-lg font-bold text-gray-800">
                {selectedRegion.avg_rainfall_mm ?? "N/A"}mm
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Avg Temperature</p>
              <p className="text-lg font-bold text-gray-800">
                {selectedRegion.avg_temperature_c ?? "N/A"}°C
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Soil Type</p>
              <p className="text-lg font-bold text-gray-800">
                {Array.isArray(selectedRegion.soil_types)
                  ? selectedRegion.soil_types.join(", ")
                  : "N/A"}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Climate Zone</p>
              <p className="text-lg font-bold text-gray-800">
                {selectedRegion.climate_zone || "N/A"}
              </p>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Documented biodiversity · {selectedRegion.state}
            </p>
            <p className="mt-1 text-sm text-gray-700">
              {selectedRegion.catalogued_varieties_in_state ?? 0} catalogued varieties in the
              state, {selectedRegion.matched_variety_count ?? 0} matched to this region.
              {selectedRegion.research_priority
                ? " Fewer than two state records: treated as a documentation priority, not as an absence of local biodiversity."
                : " Documentation coverage is above the sparse threshold for this state."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
