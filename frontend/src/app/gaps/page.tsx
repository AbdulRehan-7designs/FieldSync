"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardList, Radar, Search } from "lucide-react";
import type { GapAnalysis } from "@/types";
import { fetchGaps } from "@/lib/api";
import GapRadarPanel from "@/components/GapRadarPanel";
import DistrictSelect from "@/components/DistrictSelect";

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Jammu and Kashmir",
];

const STRESS_TYPES = ["drought", "flood", "salinity", "heat", "cold"];

interface GapFilters {
  state: string;
  district: string;
  crop_type: string;
  stress_type: string;
}

export default function GapsPage() {
  const [filters, setFilters] = useState<GapFilters>({
    state: "",
    district: "",
    crop_type: "",
    stress_type: "",
  });
  const [analysis, setAnalysis] = useState<GapAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(active: GapFilters) {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchGaps({
        state: active.state || undefined,
        district: active.district || undefined,
        crop_type: active.crop_type || undefined,
        stress_type: active.stress_type || undefined,
      });
      setAnalysis(result);
    } catch {
      setAnalysis(null);
      setError(
        "The gap analysis service is unreachable right now. No substitute gap data is shown because unsourced findings would not be auditable."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const initial: GapFilters = {
      state: q.get("state") || "",
      district: q.get("district") || "",
      crop_type: q.get("crop_type") || "",
      stress_type: q.get("stress_type") || "",
    };
    setFilters(initial);
    load(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reportQuery = new URLSearchParams();
  if (filters.state) reportQuery.set("state", filters.state);
  if (filters.district) reportQuery.set("district", filters.district);
  if (filters.crop_type) reportQuery.set("crop_type", filters.crop_type);
  if (filters.stress_type) reportQuery.set("stress_type", filters.stress_type);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="section-title">
            Biodiversity <span className="gradient-text">Gap Radar</span>
          </h1>
          <p className="section-subtitle">
            What the catalogue does not yet know: missing trait evidence, incomplete provenance,
            sparse crops and under-documented regions. Gaps are computed from recorded fields —
            no estimates are invented to fill them.
          </p>
        </div>
        <Link
          href={`/report?${reportQuery.toString()}`}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <ClipboardList size={16} /> Generate report
        </Link>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          load(filters);
        }}
        className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="gap-state" className="mb-2 block text-sm font-semibold text-gray-700">State (optional)</label>
            <select
              id="gap-state"
              className="input-field"
              value={filters.state}
              onChange={(event) => setFilters((f) => ({ ...f, state: event.target.value, district: "" }))}
            >
              <option value="">All India</option>
              {STATES.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="gap-district" className="mb-2 block text-sm font-semibold text-gray-700">District</label>
            <DistrictSelect
              id="gap-district"
              className="input-field"
              state={filters.state}
              value={filters.district}
              onChange={(district) => setFilters((f) => ({ ...f, district }))}
              allLabel="All districts"
            />
          </div>
          <div>
            <label htmlFor="gap-crop" className="mb-2 block text-sm font-semibold text-gray-700">Crop</label>
            <input
              id="gap-crop"
              type="text"
              className="input-field"
              placeholder="e.g., Rice, Sorghum"
              value={filters.crop_type}
              onChange={(event) => setFilters((f) => ({ ...f, crop_type: event.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="gap-stress" className="mb-2 block text-sm font-semibold text-gray-700">Reference stress</label>
            <select
              id="gap-stress"
              className="input-field"
              value={filters.stress_type}
              onChange={(event) => setFilters((f) => ({ ...f, stress_type: event.target.value }))}
            >
              <option value="">Use region stress</option>
              {STRESS_TYPES.map((stress) => (
                <option key={stress} value={stress}>
                  {stress.charAt(0).toUpperCase() + stress.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" className="btn-primary mt-5" disabled={loading}>
          {loading ? (
            <>
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Analysing gaps...
            </>
          ) : (
            <>
              <Search size={18} /> Run gap analysis
            </>
          )}
        </button>
      </form>

      <div className="mt-8">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5">
            <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-red-500" />
            <div>
              <h3 className="font-semibold text-red-900">Gap analysis unavailable</h3>
              <p className="mt-1 text-sm text-red-800">{error}</p>
            </div>
          </div>
        )}

        {loading && !analysis && (
          <div className="space-y-4">
            <div className="h-32 animate-pulse rounded-2xl bg-gray-200" />
            <div className="grid gap-3 lg:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-40 animate-pulse rounded-2xl bg-gray-200" />
              ))}
            </div>
          </div>
        )}

        {!loading && !error && analysis && <GapRadarPanel analysis={analysis} />}

        {!loading && !error && !analysis && (
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-300 py-16">
            <Radar size={48} className="mb-4 text-gray-300" />
            <h3 className="text-lg font-semibold text-gray-600">No gap analysis loaded</h3>
          </div>
        )}
      </div>
    </div>
  );
}