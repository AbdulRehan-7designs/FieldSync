"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Columns3,
  MapPin,
  Plus,
  Search,
  Sprout,
  X,
} from "lucide-react";
import {
  CropVariety,
  MapDataResponse,
  VarietyDetailResponse,
} from "@/types";
import { fetchMapData, fetchVarieties, fetchVariety } from "@/lib/api";

const STRESS_KEYS = ["drought", "flood", "salinity", "heat", "cold"] as const;
const MAX_COLUMNS = 3;

interface RegionRow {
  id: string;
  name: string;
  state?: string | null;
  district?: string | null;
  climate_zone?: string | null;
  primary_stress?: string | null;
  secondary_stresses?: string[];
  avg_rainfall_mm?: number | null;
  avg_temperature_c?: number | null;
  vulnerability_score?: number | null;
  soil_types?: string[];
  matched_variety_count?: number | null;
  research_priority?: boolean | null;
}

function dash(value: React.ReactNode): React.ReactNode {
  if (value === null || value === undefined || value === "") {
    return <span className="text-gray-400">Not documented</span>;
  }
  return value;
}

function ToleranceCell({ value }: { value?: number | null }) {
  if (value === null || value === undefined) return dash(null);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-gray-100">
        <span
          className="block h-full rounded-full bg-primary-500"
          style={{ width: `${(value / 5) * 100}%` }}
        />
      </span>
      <span className="text-xs font-semibold tabular-nums text-gray-700">
        {value}/5
      </span>
    </span>
  );
}

function ComparisonTable({
  columns,
  rows,
}: {
  columns: { key: string; title: string; subtitle?: string }[];
  rows: { label: string; values: React.ReactNode[] }[];
}) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-white pb-3 pr-4 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Attribute
            </th>
            {columns.map((col) => (
              <th key={col.key} className="min-w-[150px] pb-3 pr-4 align-top">
                <span className="block font-display text-base font-bold text-gray-900">
                  {col.title}
                </span>
                {col.subtitle && (
                  <span className="mt-0.5 block text-xs font-normal text-gray-500">
                    {col.subtitle}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th
                scope="row"
                className="sticky left-0 z-10 border-t border-gray-100 bg-white py-2.5 pr-4 align-top text-xs font-semibold uppercase tracking-wide text-gray-500"
              >
                {row.label}
              </th>
              {row.values.map((value, index) => (
                <td
                  key={index}
                  className="border-t border-gray-100 py-2.5 pr-4 align-top text-gray-800"
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SelectorPanel({
  label,
  placeholder,
  query,
  onQueryChange,
  loading,
  options,
  onAdd,
  onRemove,
  selected,
  disabled,
}: {
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  loading: boolean;
  options: { id: string; title: string; subtitle: string }[];
  onAdd: (id: string, title: string) => void;
  onRemove: (id: string, title: string) => void;
  selected: { id: string; title: string }[];
  disabled: boolean;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-gray-800">{label}</p>
      <div className="relative mt-3">
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
        />
        <input
          type="text"
          value={query}
          disabled={disabled}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={placeholder}
          className="input-field pl-9 disabled:cursor-not-allowed disabled:bg-gray-50"
        />
        {(query.length >= 2 || loading) && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
            {loading ? (
              <p className="px-3 py-2 text-xs text-gray-500">Searching…</p>
            ) : options.length === 0 ? (
              <p className="px-3 py-2 text-xs text-gray-500">
                No matching records.
              </p>
            ) : (
              options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onAdd(option.id, option.title)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-primary-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-800">
                      {option.title}
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {option.subtitle}
                    </span>
                  </span>
                  <Plus size={14} className="flex-shrink-0 text-primary-600" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {selected.length === 0 && (
          <span className="text-xs text-gray-400">
            Nothing selected yet. Add up to {MAX_COLUMNS}.
          </span>
        )}
        {selected.map((item) => (
          <span
            key={item.id}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700"
          >
            <span className="truncate">{item.title}</span>
            <button
              type="button"
              onClick={() => onRemove(item.id, item.title)}
              aria-label={`Remove ${item.title}`}
              className="flex-shrink-0 rounded-full p-0.5 hover:bg-primary-100"
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Comparing {selected.length} of {MAX_COLUMNS}.
      </p>
    </div>
  );
}

export default function ComparePage() {
  const [tab, setTab] = useState<"varieties" | "regions">("varieties");

  /* ---------- Variety comparison state ---------- */
  const [varietyQuery, setVarietyQuery] = useState("");
  const [varietyOptions, setVarietyOptions] = useState<CropVariety[]>([]);
  const [varietySearching, setVarietySearching] = useState(false);
  const [selectedVarietyIds, setSelectedVarietyIds] = useState<string[]>([]);
  const [varietyTitles, setVarietyTitles] = useState<Record<string, string>>({});
  const [varietyDetails, setVarietyDetails] = useState<
    Record<string, VarietyDetailResponse>
  >({});
  const [varietyFailures, setVarietyFailures] = useState<Record<string, boolean>>(
    {}
  );

  /* ---------- Region comparison state ---------- */
  const [mapData, setMapData] = useState<MapDataResponse | null>(null);
  const [mapError, setMapError] = useState(false);
  const [regionQuery, setRegionQuery] = useState("");
  const [selectedRegionIds, setSelectedRegionIds] = useState<string[]>([]);

  const loadVariety = async (id: string) => {
    try {
      const detail = await fetchVariety(id);
      setVarietyDetails((prev) => ({ ...prev, [id]: detail }));
      if (detail.variety?.name) {
        setVarietyTitles((prev) => ({ ...prev, [id]: detail.variety.name }));
      }
    } catch {
      setVarietyFailures((prev) => ({ ...prev, [id]: true }));
    }
  };

  const addVariety = (id: string, title: string) => {
    if (selectedVarietyIds.includes(id)) return;
    if (selectedVarietyIds.length >= MAX_COLUMNS) return;
    setSelectedVarietyIds((prev) => [...prev, id]);
    setVarietyTitles((prev) => ({ ...prev, [id]: prev[id] || title }));
    if (!varietyDetails[id] && !varietyFailures[id]) void loadVariety(id);
    setVarietyQuery("");
    setVarietyOptions([]);
  };

  const removeVariety = (id: string) => {
    setSelectedVarietyIds((prev) => prev.filter((item) => item !== id));
  };

  const addRegion = (id: string) => {
    if (selectedRegionIds.includes(id)) return;
    if (selectedRegionIds.length >= MAX_COLUMNS) return;
    setSelectedRegionIds((prev) => [...prev, id]);
    setRegionQuery("");
  };

  const removeRegion = (id: string) => {
    setSelectedRegionIds((prev) => prev.filter((item) => item !== id));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "regions") setTab("regions");
    const deepLinks = params.getAll("variety").filter(Boolean).slice(0, MAX_COLUMNS);
    if (deepLinks.length > 0) {
      setSelectedVarietyIds(deepLinks);
      deepLinks.forEach((id) => {
        void loadVariety(id);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab !== "varieties") return;
    const q = varietyQuery.trim();
    if (q.length < 2) {
      setVarietyOptions([]);
      setVarietySearching(false);
      return;
    }
    setVarietySearching(true);
    const handle = setTimeout(async () => {
      try {
        const res = await fetchVarieties({ search: q, per_page: 6 });
        setVarietyOptions(res.items);
      } catch {
        setVarietyOptions([]);
      } finally {
        setVarietySearching(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [varietyQuery, tab]);

  useEffect(() => {
    if (tab !== "regions" || mapData || mapError) return;
    fetchMapData()
      .then(setMapData)
      .catch(() => setMapError(true));
  }, [tab, mapData, mapError]);

  const regionRows: RegionRow[] = useMemo(() => {
    const features = mapData?.regions?.features ?? [];
    return features.map((feature) => {
      const p = feature.properties as Record<string, unknown>;
      return {
        id: String(p.id ?? ""),
        name: String(p.name ?? p.district ?? p.state ?? "Unknown region"),
        state: (p.state as string) ?? null,
        district: (p.district as string) ?? null,
        climate_zone: (p.climate_zone as string) ?? null,
        primary_stress: (p.primary_stress as string) ?? null,
        secondary_stresses: Array.isArray(p.secondary_stresses)
          ? (p.secondary_stresses as string[])
          : [],
        avg_rainfall_mm: typeof p.avg_rainfall_mm === "number" ? p.avg_rainfall_mm : null,
        avg_temperature_c:
          typeof p.avg_temperature_c === "number" ? p.avg_temperature_c : null,
        vulnerability_score:
          typeof p.vulnerability_score === "number" ? p.vulnerability_score : null,
        soil_types: Array.isArray(p.soil_types) ? (p.soil_types as string[]) : [],
        matched_variety_count:
          typeof p.matched_variety_count === "number"
            ? p.matched_variety_count
            : null,
        research_priority: Boolean(p.research_priority),
      };
    });
  }, [mapData]);

  const regionMatches = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return regionRows
      .filter((region) =>
        [region.name, region.district, region.state]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [regionQuery, regionRows]);

  const selectedRegions = selectedRegionIds
    .map((id) => regionRows.find((region) => region.id === id))
    .filter((region): region is RegionRow => Boolean(region));

  const selectedVarieties = selectedVarietyIds
    .map((id) => ({ id, detail: varietyDetails[id], failed: varietyFailures[id] }))
    .filter((item) => item.detail || item.failed);

  const varietyColumns = selectedVarietyIds.map((id) => {
    const detail = varietyDetails[id];
    return {
      key: id,
      title: detail?.variety?.name || "Loading record…",
      subtitle: detail?.variety?.crop_type || "",
    };
  });

  const varietyRows: { label: string; values: React.ReactNode[] }[] =
    selectedVarietyIds.length === 0
      ? []
      : [
          {
            label: "Conservation class",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              return v ? dash(v.variety_class || null) : "…";
            }),
          },
          {
            label: "Origin",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              if (!v) return "…";
              const parts = [v.origin_district, v.origin_state].filter(Boolean);
              return dash(parts.length ? parts.join(", ") : null);
            }),
          },
          {
            label: "Maturity",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              if (!v) return "…";
              return dash(v.maturity_days ? `${v.maturity_days} days` : null);
            }),
          },
          {
            label: "Water requirement",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              return v ? dash(v.water_requirement || null) : "…";
            }),
          },
          {
            label: "Soil preference",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              if (!v) return "…";
              const soils = Array.isArray(v.soil_type_preference)
                ? v.soil_type_preference
                : [];
              return dash(soils.length ? soils.join(", ") : null);
            }),
          },
          {
            label: "Growing season",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              if (!v) return "…";
              const seasons = v.season
                ? v.season
                : Array.isArray(v.growing_seasons)
                  ? v.growing_seasons.join(", ")
                  : (v.growing_seasons as string | null);
              return dash(seasons || null);
            }),
          },
          {
            label: "Yield potential",
            values: selectedVarietyIds.map((id) => {
              const v = varietyDetails[id]?.variety;
              return v ? dash(v.yield_potential || null) : "…";
            }),
          },
          ...STRESS_KEYS.map((stress) => ({
            label: `${stress.charAt(0).toUpperCase() + stress.slice(1)} tolerance`,
            values: selectedVarietyIds.map((id) => {
              const detail = varietyDetails[id];
              return (
                <ToleranceCell
                  key={id}
                  value={detail?.stress_tolerances?.[stress] ?? null}
                />
              );
            }),
          })),
          {
            label: "Data confidence",
            values: selectedVarietyIds.map((id) => {
              const detail = varietyDetails[id];
              const label = detail?.data_confidence || detail?.variety?.data_confidence;
              return dash(label ? String(label) : null);
            }),
          },
          {
            label: "Evidence cards",
            values: selectedVarietyIds.map((id) => {
              const cards = varietyDetails[id]?.evidence_cards ?? [];
              if (cards.length === 0) return dash(null);
              const counts = cards.reduce<Record<string, number>>((acc, card) => {
                acc[card.status] = (acc[card.status] || 0) + 1;
                return acc;
              }, {});
              return (
                <span className="text-xs leading-relaxed">
                  {Object.entries(counts)
                    .map(([status, count]) => `${count} ${status}`)
                    .join(" · ")}
                </span>
              );
            }),
          },
          {
            label: "Cited sources",
            values: selectedVarietyIds.map((id) => {
              const sources = varietyDetails[id]?.evidence_sources ?? [];
              return dash(sources.length ? `${sources.length} reference(s)` : null);
            }),
          },
          {
            label: "Record",
            values: selectedVarietyIds.map((id) => {
              if (varietyFailures[id]) {
                return (
                  <span className="text-xs text-amber-700">
                    Record could not be loaded
                  </span>
                );
              }
              if (!varietyDetails[id]) {
                return <span className="text-xs text-gray-400">Loading…</span>;
              }
              return (
                <Link
                  href={`/varieties/${id}`}
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  Open variety record
                </Link>
              );
            }),
          },
        ];

  const regionColumns = selectedRegions.map((region) => ({
    key: region.id,
    title: region.name,
    subtitle: [region.district, region.state].filter(Boolean).join(", "),
  }));

  const regionTableRows: { label: string; values: React.ReactNode[] }[] =
    selectedRegions.length === 0
      ? []
      : [
          {
            label: "Agro-climatic zone",
            values: selectedRegions.map((r) => dash(r.climate_zone)),
          },
          {
            label: "Primary stress",
            values: selectedRegions.map((r) =>
              r.primary_stress ? (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold capitalize text-amber-700">
                  {r.primary_stress}
                </span>
              ) : (
                dash(null)
              )
            ),
          },
          {
            label: "Secondary stresses",
            values: selectedRegions.map((r) =>
              r.secondary_stresses && r.secondary_stresses.length ? (
                <span className="capitalize">
                  {r.secondary_stresses.join(", ")}
                </span>
              ) : (
                dash(null)
              )
            ),
          },
          {
            label: "Rainfall",
            values: selectedRegions.map((r) =>
              dash(
                r.avg_rainfall_mm != null ? `${r.avg_rainfall_mm} mm / year` : null
              )
            ),
          },
          {
            label: "Temperature",
            values: selectedRegions.map((r) =>
              dash(r.avg_temperature_c != null ? `${r.avg_temperature_c} °C` : null)
            ),
          },
          {
            label: "Vulnerability",
            values: selectedRegions.map((r) =>
              dash(
                r.vulnerability_score != null
                  ? `${r.vulnerability_score} / 10`
                  : null
              )
            ),
          },
          {
            label: "Dominant soils",
            values: selectedRegions.map((r) =>
              dash(r.soil_types && r.soil_types.length ? r.soil_types.join(", ") : null)
            ),
          },
          {
            label: "Matched varieties",
            values: selectedRegions.map((r) =>
              dash(
                r.matched_variety_count != null
                  ? r.matched_variety_count.toLocaleString("en-IN")
                  : null
              )
            ),
          },
          {
            label: "Documentation priority",
            values: selectedRegions.map((r) =>
              r.research_priority ? (
                <span
                  className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700"
                  title={`Fewer than two catalogued varieties recorded in ${r.state}; documentation priority`}
                >
                  Priority
                </span>
              ) : (
                <span className="text-xs text-gray-500">Adequate coverage</span>
              )
            ),
          },
          {
            label: "Actions",
            values: selectedRegions.map((r) => {
              const href = `/recommend?state=${encodeURIComponent(
                r.state || ""
              )}&district=${encodeURIComponent(
                r.district || r.name
              )}&stress_type=${encodeURIComponent(r.primary_stress || "")}`;
              return (
                <Link
                  key={r.id}
                  href={href}
                  className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                  Get matches
                </Link>
              );
            }),
          },
        ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="section-title">
          Compare <span className="gradient-text">Side by Side</span>
        </h1>
        <p className="section-subtitle">
          Put up to three varieties or three regions next to each other. Every
          figure comes from the catalogue record — missing fields stay marked as
          undocumented rather than filled in.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("varieties")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
            tab === "varieties"
              ? "bg-primary-100 text-primary-700"
              : "text-gray-500 hover:bg-gray-100"
          }`}
        >
          <Sprout size={16} />
          Varieties
        </button>
        <button
          type="button"
          onClick={() => setTab("regions")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
            tab === "regions"
              ? "bg-primary-100 text-primary-700"
              : "text-gray-500 hover:bg-gray-100"
          }`}
        >
          <MapPin size={16} />
          Regions
        </button>
      </div>

      {tab === "varieties" ? (
        <>
          <SelectorPanel
            label="Add varieties"
            placeholder="Search by name, crop or local name…"
            query={varietyQuery}
            onQueryChange={setVarietyQuery}
            loading={varietySearching}
            disabled={selectedVarietyIds.length >= MAX_COLUMNS}
            options={varietyOptions
              .filter((v) => !selectedVarietyIds.includes(String(v.id)))
              .map((v) => ({
                id: String(v.id),
                title: v.name,
                subtitle: [v.crop_type, v.origin_state].filter(Boolean).join(" · "),
              }))}
            onAdd={addVariety}
            onRemove={removeVariety}
            selected={selectedVarietyIds.map((id) => ({
              id,
              title: varietyTitles[id] || "Selected variety",
            }))}
          />

          {selectedVarietyIds.length === 0 ? (
            <div className="mt-6 flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-300 py-16">
              <Columns3 size={44} className="mb-3 text-gray-300" />
              <h2 className="text-lg font-semibold text-gray-600">
                Pick two or three varieties
              </h2>
              <p className="mt-1 max-w-md px-6 text-center text-sm text-gray-400">
                Compare passport fields, stress tolerances and evidence depth.
              </p>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <ComparisonTable columns={varietyColumns} rows={varietyRows} />
              <p className="mt-3 flex items-start gap-1.5 text-xs text-gray-500">
                <ArrowLeftRight size={12} className="mt-0.5 flex-shrink-0" />
                Tolerance scores are the documented 1–5 ratings. &quot;Not
                documented&quot; means the catalogue has no adequate rating —
                not that the trait is absent in the field.
              </p>
            </div>
          )}

          {selectedVarieties.some((item) => item.failed) && (
            <p className="mt-3 text-xs text-amber-700">
              One or more selected records could not be loaded from the verified
              database and are shown as unavailable.
            </p>
          )}
        </>
      ) : (
        <>
          <SelectorPanel
            label="Add regions"
            placeholder="Search by district, region or state…"
            query={regionQuery}
            onQueryChange={setRegionQuery}
            loading={false}
            disabled={selectedRegionIds.length >= MAX_COLUMNS || !mapData}
            options={regionMatches
              .filter((r) => !selectedRegionIds.includes(r.id))
              .map((r) => ({
                id: r.id,
                title: r.name,
                subtitle: [r.district, r.state].filter(Boolean).join(", "),
              }))}
            onAdd={addRegion}
            onRemove={removeRegion}
            selected={selectedRegions.map((r) => ({ id: r.id, title: r.name }))}
          />

          {mapError ? (
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              Region catalogue could not be loaded, so no comparison is shown.
            </div>
          ) : !mapData ? (
            <div className="mt-6 h-56 animate-pulse rounded-2xl bg-gray-200" />
          ) : selectedRegionIds.length === 0 ? (
            <div className="mt-6 flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-300 py-16">
              <MapPin size={44} className="mb-3 text-gray-300" />
              <h2 className="text-lg font-semibold text-gray-600">
                Pick two or three regions
              </h2>
              <p className="mt-1 max-w-md px-6 text-center text-sm text-gray-400">
                Compare stress profiles, climate figures and documentation depth.
              </p>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <ComparisonTable columns={regionColumns} rows={regionTableRows} />
              <p className="mt-3 text-xs text-gray-500">
                Region rainfall and temperature are catalogued regional values;
                the Region page and Decision Report join the IMD district
                normals and subdivision series for the full profile.
                &quot;Documentation priority&quot; flags states with fewer than
                two catalogued varieties — a research gap, not an absence of
                local biodiversity.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}