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
} from "lucide-react";
import { ClimateRegion, MapDataResponse, SeedBank } from "@/types";
import { fetchMapData } from "@/lib/api";
import StressIcon, { getStressColor } from "@/components/StressIcon";
import { SkeletonMap } from "@/components/Skeletons";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => <SkeletonMap height={600} />,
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
    <div className="shell py-10">
      <div className="mb-10 border-b border-line pb-8">
        <p className="eyebrow">Climate</p>
        <h1 className="section-title mt-4">
          Climate <span className="gradient-text">Stress Map</span>
        </h1>
        <p className="section-subtitle">
          Explore climate-stressed regions across India and discover which
          traditional varieties can thrive there.
        </p>
      </div>

      {/* Stress Filter Chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          onClick={() => setStressFilter(null)}
          className={`chip ${!stressFilter ? "chip-active" : ""}`}
        >
          <Layers size={13} />
          All districts ({regions.length})
        </button>
        {Object.entries(stressCounts).map(([stress, count]) => (
          <button
            key={stress}
            onClick={() =>
              setStressFilter(stressFilter === stress ? null : stress)
            }
            className={`chip ${stressFilter === stress ? "chip-active" : ""}`}
          >
            <StressIcon stress={stress} size={13} />
            {stress.charAt(0).toUpperCase() + stress.slice(1)} ({count})
          </button>
        ))}
      </div>

      {/* Layer toggles */}
      <div className="mb-8 flex flex-wrap items-center gap-2">
        <span className="mr-1 font-mono text-[9px] uppercase tracking-label text-ink-mute">
          Map layers
        </span>
        <button
          onClick={() => setShowSeedBanks((v) => !v)}
          className={`chip ${showSeedBanks ? "chip-warm" : ""}`}
        >
          <Warehouse size={13} />
          Seed banks ({seedBanks.length})
        </button>
        <button
          onClick={() => setShowPriorityOnly((v) => !v)}
          className={`chip ${showPriorityOnly ? "chip-warm" : ""}`}
        >
          <Flag size={13} />
          Research priority only
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-6 flex flex-col gap-3 border border-earth-300/60 bg-earth-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-earth-600" />
            <div>
              <h3 className="font-display text-base text-earth-900">Map data unavailable</h3>
              <p className="mt-1 text-sm text-earth-900/80">{error}</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-6">
        {/* Map */}
        <div className="flex-1">
          {loading ? (
            <SkeletonMap height={600} />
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
            />
          )}
        </div>

        {/* Side Panel */}
        <aside className="hidden w-80 flex-shrink-0 lg:block">
          <div className="sticky top-24 border border-line bg-white">
            <div className="border-b border-line p-4">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute"
                />
                <input
                  type="text"
                  placeholder="Search regions..."
                  className="w-full rounded-[2px] border border-line bg-bone py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-mute/70 focus:border-ink/50 focus:outline-none"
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
                  className={`flex w-full items-start gap-3 border-b border-line/60 p-4 text-left transition-colors hover:bg-ivory ${
                    selectedRegion?.id === region.id ? "bg-ivory" : ""
                  }`}
                >
                  <div
                    className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full"
                    style={{
                      backgroundColor: getStressColor(region.primary_stress || ""),
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {region.name}
                    </p>
                    <p className="truncate text-xs text-ink-mute">
                      {region.district}, {region.state}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em]"
                        style={{
                          backgroundColor:
                            getStressColor(region.primary_stress || "") + "12",
                          color: getStressColor(region.primary_stress || ""),
                          borderColor:
                            getStressColor(region.primary_stress || "") + "40",
                        }}
                      >
                        {region.primary_stress || ""}
                      </span>
                      {region.research_priority && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border border-earth-300/70 bg-earth-50 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-earth-800"
                          title={`${region.catalogued_varieties_in_state ?? 0} catalogued varieties recorded in ${region.state}; documentation priority`}
                        >
                          <Flag size={8} />
                          Priority
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    size={14}
                    className="mt-1 flex-shrink-0 text-ink-mute/50"
                  />
                </button>
              ))}
              {filteredRegions.length === 0 && (
                <div className="p-8 text-center">
                  <Info size={20} className="mx-auto mb-2 text-ink-mute/50" />
                  <p className="text-sm text-ink-mute">No regions match</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Selected Region Details */}
      {selectedRegion && (
        <div className="mt-6 animate-rise-in border border-line bg-white p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3">
                <StressIcon stress={selectedRegion.primary_stress || ""} size={20} />
                <h2 className="font-display text-2xl font-medium text-ink">
                  {selectedRegion.name}
                </h2>
              </div>
              <p className="mt-1 text-sm text-ink-mute">
                {selectedRegion.district}, {selectedRegion.state}
              </p>
            </div>
            <button
              onClick={() => setSelectedRegion(null)}
              aria-label="Close region details"
              className="rounded-[2px] border border-line px-2.5 py-1 text-ink-mute transition-colors hover:border-ink/40 hover:text-ink"
            >
              ✕
            </button>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">{selectedRegion.description}</p>
          <div className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
            <div className="bg-bone p-4">
              <p className="data-label">Avg rainfall</p>
              <p className="mt-1 font-mono text-lg tabular-nums text-ink">
                {selectedRegion.avg_rainfall_mm ?? "N/A"}
                {selectedRegion.avg_rainfall_mm != null && <span className="text-xs text-ink-mute"> mm</span>}
              </p>
            </div>
            <div className="bg-bone p-4">
              <p className="data-label">Avg temperature</p>
              <p className="mt-1 font-mono text-lg tabular-nums text-ink">
                {selectedRegion.avg_temperature_c ?? "N/A"}
                {selectedRegion.avg_temperature_c != null && <span className="text-xs text-ink-mute"> °C</span>}
              </p>
            </div>
            <div className="bg-bone p-4">
              <p className="data-label">Soil type</p>
              <p className="mt-1 text-sm leading-snug text-ink">
                {Array.isArray(selectedRegion.soil_types)
                  ? selectedRegion.soil_types.slice(0, 3).join(", ")
                  : "N/A"}
              </p>
            </div>
            <div className="bg-bone p-4">
              <p className="data-label">Climate zone</p>
              <p className="mt-1 text-sm text-ink">
                {selectedRegion.climate_zone || "N/A"}
              </p>
            </div>
          </div>
          <div className="mt-4 border border-line bg-bone p-4">
            <p className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
              Documented biodiversity · {selectedRegion.state}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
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
