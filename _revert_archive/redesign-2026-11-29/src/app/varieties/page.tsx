"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Search,
  SlidersHorizontal,
  Grid3X3,
  List,
  ChevronLeft,
  ChevronRight,
  X,
  Filter,
} from "lucide-react";
import { CropVariety, VarietyFilters, PaginatedResponse } from "@/types";
import { fetchVarieties } from "@/lib/api";
import VarietyCard from "@/components/VarietyCard";
import { SkeletonCard } from "@/components/Skeletons";

const CROP_TYPES = [
  "Rice", "Wheat", "Sorghum", "Millet", "Maize", "Potato",
  "Sugarcane", "Cotton", "Pulse", "Oilseed", "Vegetable", "Fruit",
];

const SEASONS = ["Kharif", "Rabi", "Zaid", "Year-round"];
const SOIL_TYPES = [
  "Sandy Loam", "Clay Loam", "Black Cotton", "Red Laterite",
  "Alluvial", "Saline Clay", "Loamy",
];

const STRESS_TYPES = ["drought", "flood", "salinity", "heat", "cold"];

const VARIETY_CLASSES = [
  { value: "traditional", label: "Traditional / landrace" },
  { value: "released", label: "Released cultivar" },
  { value: "unclassified", label: "Unclassified" },
] as const;

export default function VarietiesPage() {
  const [varieties, setVarieties] = useState<CropVariety[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [showFilters, setShowFilters] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [filters, setFilters] = useState<VarietyFilters>({
    search: "",
    crop_type: [],
    stress_type: "",
    min_tolerance: 1,
    season: "",
    soil_type: "",
    variety_class: "",
    page: 1,
    per_page: 12,
  });

  const loadVarieties = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res: PaginatedResponse<CropVariety> = await fetchVarieties(filters);
      setVarieties(res.items);
      setTotalPages(res.total_pages);
      setTotal(res.total);
    } catch (error) {
      console.error("Failed to load variety records", error);
      setVarieties([]);
      setTotalPages(1);
      setTotal(0);
      setLoadError(
        "Verified variety records could not be loaded. Unverified sample records are not shown."
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadVarieties();
  }, [loadVarieties]);

  const toggleCropType = (crop: string) => {
    setFilters((prev) => {
      const current = prev.crop_type || [];
      const updated = current.includes(crop)
        ? current.filter((c) => c !== crop)
        : [...current, crop];
      return { ...prev, crop_type: updated, page: 1 };
    });
  };

  const clearFilters = () => {
    setFilters({
      search: "",
      crop_type: [],
      stress_type: "",
      min_tolerance: 1,
      season: "",
      soil_type: "",
      variety_class: "",
      page: 1,
      per_page: 12,
    });
  };

  const hasActiveFilters =
    (filters.crop_type?.length || 0) > 0 ||
    filters.season ||
    filters.soil_type ||
    filters.stress_type ||
    filters.variety_class ||
    (filters.min_tolerance || 1) > 1;

  return (
    <div className="shell py-10">
      {/* Header */}
      <div className="mb-8 border-b border-line pb-8">
        <p className="eyebrow">Data · Seed catalogue</p>
        <h1 className="section-title mt-4">
          Explore <span className="gradient-text">Varieties</span>
        </h1>
        <p className="section-subtitle">
          Search and filter through India&apos;s traditional crop varieties by
          type, tolerance, season, and more.
        </p>
      </div>

      {/* Search Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={17}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute"
          />
          <input
            type="text"
            placeholder="Search by name, crop type, or origin..."
            className="input-field pl-11"
            value={filters.search}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
            }
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`chip ${showFilters || hasActiveFilters ? "chip-active" : ""}`}
          >
            <SlidersHorizontal size={14} />
            Filters
            {hasActiveFilters && (
              <span className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-earth-500 text-[9px] font-semibold text-bone">
                !
              </span>
            )}
          </button>
          <button
            onClick={() => setLayout("grid")}
            aria-label="Grid layout"
            className={`rounded-[2px] border p-3 transition-colors ${
              layout === "grid"
                ? "border-ink bg-ink text-bone"
                : "border-line bg-white text-ink-mute hover:border-ink/30"
            }`}
          >
            <Grid3X3 size={16} />
          </button>
          <button
            onClick={() => setLayout("list")}
            aria-label="List layout"
            className={`rounded-[2px] border p-3 transition-colors ${
              layout === "list"
                ? "border-ink bg-ink text-bone"
                : "border-line bg-white text-ink-mute hover:border-ink/30"
            }`}
          >
            <List size={16} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-8 md:flex-row">
        {/* Filters Sidebar */}
        {showFilters && (
          <aside className="w-full flex-shrink-0 md:w-72">
            <div className="sticky top-24 space-y-6 border border-line bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-lg font-medium text-ink">
                  <Filter size={15} className="text-ink-mute" />
                  Filters
                </h3>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="flex items-center gap-1 text-[11px] font-medium text-earth-700 transition-colors hover:text-earth-900"
                  >
                    <X size={12} />
                    Clear All
                  </button>
                )}
              </div>

              {/* Variety Class */}
              <div>
                <h4 className="data-label mb-3">
                  Germplasm Type
                </h4>
                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 rounded-[2px] p-1.5 text-sm transition-colors hover:bg-ivory">
                    <input
                      type="radio"
                      name="variety_class"
                      checked={!filters.variety_class}
                      onChange={() =>
                        setFilters((prev) => ({
                          ...prev,
                          variety_class: "",
                          page: 1,
                        }))
                      }
                      className="h-4 w-4 accent-primary-700"
                    />
                    <span className="text-ink-soft">All germplasm</span>
                  </label>
                  {VARIETY_CLASSES.map((c) => (
                    <label
                      key={c.value}
                      className="flex cursor-pointer items-center gap-2 rounded-[2px] p-1.5 text-sm transition-colors hover:bg-ivory"
                    >
                      <input
                        type="radio"
                        name="variety_class"
                        checked={filters.variety_class === c.value}
                        onChange={() =>
                          setFilters((prev) => ({
                            ...prev,
                            variety_class: c.value,
                            page: 1,
                          }))
                        }
                        className="h-4 w-4 accent-primary-700"
                      />
                      <span className="text-ink-soft">{c.label}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-ink-mute">
                  Traditional landraces are separated from formally released
                  cultivars so conservation decisions are not conflated with
                  seed-system adoption.
                </p>
              </div>

              {/* Crop Type */}
              <div>
                <h4 className="data-label mb-3">
                  Crop Type
                </h4>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {CROP_TYPES.map((crop) => (
                    <label
                      key={crop}
                      className="flex cursor-pointer items-center gap-2 rounded-[2px] p-1.5 text-sm transition-colors hover:bg-ivory"
                    >
                      <input
                        type="checkbox"
                        checked={filters.crop_type?.includes(crop) || false}
                        onChange={() => toggleCropType(crop)}
                        className="h-4 w-4 rounded-[2px] border-line accent-primary-700"
                      />
                      <span className="text-ink-soft">{crop}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Stress Type */}
              <div>
                <h4 className="data-label mb-3">
                  Stress Tolerance
                </h4>
                <select
                  className="input-field py-2 text-sm"
                  value={filters.stress_type}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      stress_type: e.target.value,
                      page: 1,
                    }))
                  }
                >
                  <option value="">All Stresses</option>
                  {STRESS_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </select>

                {filters.stress_type && (
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs text-ink-mute">
                        Min Tolerance
                      </span>
                      <span className="text-xs font-bold text-primary-600">
                        {filters.min_tolerance || 1}/5
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={filters.min_tolerance || 1}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          min_tolerance: Number(e.target.value),
                          page: 1,
                        }))
                      }
                      className="w-full accent-primary-600"
                    />
                  </div>
                )}
              </div>

              {/* Season */}
              <div>
                <h4 className="data-label mb-3">
                  Season
                </h4>
                <select
                  className="input-field py-2 text-sm"
                  value={filters.season}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      season: e.target.value,
                      page: 1,
                    }))
                  }
                >
                  <option value="">All Seasons</option>
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Soil Type */}
              <div>
                <h4 className="data-label mb-3">
                  Soil Type
                </h4>
                <select
                  className="input-field py-2 text-sm"
                  value={filters.soil_type}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      soil_type: e.target.value,
                      page: 1,
                    }))
                  }
                >
                  <option value="">All Soils</option>
                  {SOIL_TYPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </aside>
        )}

        {/* Results */}
        <div className="flex-1">
          <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
            <p className="font-mono text-[10px] uppercase tracking-label text-ink-mute">
              {loading ? "Reading catalogue…" : `${total.toLocaleString("en-IN")} varieties found`}
            </p>
          </div>

          {loading ? (
            <div
              className={`grid gap-5 ${
                layout === "grid"
                  ? "sm:grid-cols-2 lg:grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {Array.from({ length: 6 }).map((_, i) =>
                layout === "grid" ? (
                  <SkeletonCard key={i} />
                ) : (
                  <div key={i} className="border-b border-line py-5">
                    <div className="skeleton h-4 w-40" />
                    <div className="mt-2 skeleton h-3 w-24" />
                  </div>
                )
              )}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="border border-earth-300/60 bg-earth-50 px-6 py-10 text-center"
            >
              <h3 className="font-display text-lg text-earth-900">
                Variety records unavailable
              </h3>
              <p className="mt-2 text-sm text-earth-900/80">{loadError}</p>
            </div>
          ) : varieties.length === 0 ? (
            <div className="flex flex-col items-center justify-center border border-dashed border-line py-20">
              <Search size={32} className="mb-4 text-ink-mute/50" />
              <h3 className="font-display text-lg text-ink">No varieties found</h3>
              <p className="mt-2 text-sm text-ink-mute">
                Try adjusting your filters or search terms.
              </p>
              <button onClick={clearFilters} className="btn-primary mt-5">
                Clear filters
              </button>
            </div>
          ) : (
            <div
              className={`grid ${
                layout === "grid"
                  ? "gap-5 sm:grid-cols-2 lg:grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {varieties.map((v) => (
                <VarietyCard key={String(v.id)} variety={v} layout={layout} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <button
                disabled={filters.page === 1}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    page: (prev.page || 1) - 1,
                  }))
                }
                className="inline-flex items-center gap-1 border border-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft transition-colors hover:border-ink/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              {Array.from({ length: Math.min(totalPages, 7) }).map((_, i) => {
                const page = i + 1;
                return (
                  <button
                    key={page}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, page }))
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-[2px] font-mono text-xs transition-colors ${
                      filters.page === page
                        ? "bg-ink text-bone"
                        : "border border-line text-ink-soft hover:border-ink/40 hover:text-ink"
                    }`}
                  >
                    {page}
                  </button>
                );
              })}
              <button
                disabled={filters.page === totalPages}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    page: (prev.page || 1) + 1,
                  }))
                }
                className="inline-flex items-center gap-1 border border-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft transition-colors hover:border-ink/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
