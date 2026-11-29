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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="section-title">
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
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            placeholder="Search by name, crop type, or origin..."
            aria-label="Search varieties by name, crop type, or origin"
            className="input-field pl-12"
            value={filters.search}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
            }
          />
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            aria-controls="variety-filters"
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
              showFilters
                ? "border-primary-300 bg-primary-50 text-primary-700"
                : "border-gray-300 text-gray-600 hover:border-primary-300"
            }`}
          >
            <SlidersHorizontal size={16} />
            Filters
            {hasActiveFilters && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-500 text-xs text-white">
                !
              </span>
            )}
          </button>
          <button
            onClick={() => setLayout("grid")}
            aria-label="Grid view"
            aria-pressed={layout === "grid"}
            className={`rounded-xl border p-3 transition-all ${
              layout === "grid"
                ? "border-primary-300 bg-primary-50 text-primary-700"
                : "border-gray-300 text-gray-400 hover:text-gray-600"
            }`}
          >
            <Grid3X3 size={18} />
          </button>
          <button
            onClick={() => setLayout("list")}
            aria-label="List view"
            aria-pressed={layout === "list"}
            className={`rounded-xl border p-3 transition-all ${
              layout === "list"
                ? "border-primary-300 bg-primary-50 text-primary-700"
                : "border-gray-300 text-gray-400 hover:text-gray-600"
            }`}
          >
            <List size={18} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-8 md:flex-row">
        {/* Filters Sidebar */}
        {showFilters && (
          <aside id="variety-filters" className="w-full flex-shrink-0 md:w-72">
            <div className="sticky top-24 space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-semibold text-gray-900">
                  <Filter size={16} />
                  Filters
                </h3>
                {hasActiveFilters && (
                  <button
                    onClick={clearFilters}
                    className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                  >
                    <X size={12} />
                    Clear All
                  </button>
                )}
              </div>

              {/* Variety Class */}
              <div>
                <h4 className="mb-3 text-sm font-semibold text-gray-700">
                  Germplasm Type
                </h4>
                <div className="space-y-1.5">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-sm transition-colors hover:bg-gray-50">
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
                      className="h-4 w-4 border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-gray-700">All germplasm</span>
                  </label>
                  {VARIETY_CLASSES.map((c) => (
                    <label
                      key={c.value}
                      className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-sm transition-colors hover:bg-gray-50"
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
                        className="h-4 w-4 border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-gray-700">{c.label}</span>
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-gray-400">
                  Traditional landraces are separated from formally released
                  cultivars so conservation decisions are not conflated with
                  seed-system adoption.
                </p>
              </div>

              {/* Crop Type */}
              <div>
                <h4 className="mb-3 text-sm font-semibold text-gray-700">
                  Crop Type
                </h4>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {CROP_TYPES.map((crop) => (
                    <label
                      key={crop}
                      className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-sm transition-colors hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={filters.crop_type?.includes(crop) || false}
                        onChange={() => toggleCropType(crop)}
                        className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-gray-700">{crop}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Stress Type */}
              <div>
                <h4 className="mb-3 text-sm font-semibold text-gray-700">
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
                      <span className="text-xs text-gray-600">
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
                <h4 className="mb-3 text-sm font-semibold text-gray-700">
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
                <h4 className="mb-3 text-sm font-semibold text-gray-700">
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
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm text-gray-500">
              {loading ? "Loading..." : `${total} varieties found`}
            </p>
          </div>

          {loading ? (
            <div
              className={`grid gap-6 ${
                layout === "grid"
                  ? "sm:grid-cols-2 lg:grid-cols-3"
                  : "grid-cols-1"
              }`}
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className={`animate-pulse rounded-2xl bg-gray-200 ${
                    layout === "grid" ? "h-80" : "h-24"
                  }`}
                />
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center"
            >
              <h3 className="text-lg font-semibold text-amber-900">
                Variety records unavailable
              </h3>
              <p className="mt-2 text-amber-800">{loadError}</p>
            </div>
          ) : varieties.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 py-20">
              <Search size={48} className="mb-4 text-gray-300" />
              <h3 className="text-lg font-semibold text-gray-600">
                No varieties found
              </h3>
              <p className="mt-2 text-gray-400">
                Try adjusting your filters or search terms.
              </p>
              <button onClick={clearFilters} className="btn-primary mt-4">
                Clear Filters
              </button>
            </div>
          ) : (
            <div
              className={`grid gap-6 ${
                layout === "grid"
                  ? "sm:grid-cols-2 lg:grid-cols-3"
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
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 transition-all hover:border-primary-300 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-40"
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
                    className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm font-medium transition-all ${
                      filters.page === page
                        ? "bg-primary-600 text-white shadow-md shadow-primary-200"
                        : "border border-gray-300 text-gray-600 hover:border-primary-300 hover:text-primary-700"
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
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 transition-all hover:border-primary-300 hover:text-primary-700 disabled:cursor-not-allowed disabled:opacity-40"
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
