"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardList, Radar, Search } from "lucide-react";
import type { GapAnalysis } from "@/types";
import { fetchGaps } from "@/lib/api";
import GapRadarPanel from "@/components/GapRadarPanel";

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
    <div className="shell py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-8">
        <div>
          <p className="eyebrow">Evidence · Coverage</p>
          <h1 className="section-title mt-4">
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
          className="inline-flex items-center gap-2 border border-line bg-white px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink/40"
        >
          <ClipboardList size={14} /> Generate report
        </Link>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          load(filters);
        }}
        className="border border-line bg-white p-6"
      >
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="data-label mb-2 block">State (optional)</label>
            <select
              className="input-field"
              value={filters.state}
              onChange={(event) => setFilters((f) => ({ ...f, state: event.target.value }))}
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
            <label className="data-label mb-2 block">District</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Barmer"
              value={filters.district}
              onChange={(event) => setFilters((f) => ({ ...f, district: event.target.value }))}
            />
          </div>
          <div>
            <label className="data-label mb-2 block">Crop</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Rice, Sorghum"
              value={filters.crop_type}
              onChange={(event) => setFilters((f) => ({ ...f, crop_type: event.target.value }))}
            />
          </div>
          <div>
            <label className="data-label mb-2 block">Reference stress</label>
            <select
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
          <div role="alert" className="flex items-start gap-3 border border-earth-300/60 bg-earth-50 p-5">
            <AlertTriangle size={19} className="mt-0.5 flex-shrink-0 text-earth-600" />
            <div>
              <h3 className="font-display text-base text-earth-900">Gap analysis unavailable</h3>
              <p className="mt-1 text-sm text-earth-900/80">{error}</p>
            </div>
          </div>
        )}

        {loading && !analysis && (
          <div className="space-y-4">
            <div className="border border-line bg-white p-5">
              <div className="skeleton h-3 w-24" />
              <div className="mt-3 skeleton h-5 w-72" />
              <div className="mt-3 skeleton h-3 w-full" />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="border border-line bg-white p-4">
                  <div className="skeleton h-4 w-48" />
                  <div className="mt-3 skeleton h-3 w-full" />
                  <div className="mt-2 skeleton h-3 w-4/5" />
                  <div className="mt-4 skeleton h-3 w-32" />
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && !error && analysis && <GapRadarPanel analysis={analysis} />}

        {!loading && !error && !analysis && (
          <div className="flex flex-col items-center border border-dashed border-line py-16">
            <Radar size={36} className="mb-4 text-ink-mute/50" />
            <h3 className="font-display text-lg text-ink">No gap analysis loaded</h3>
          </div>
        )}
      </div>
    </div>
  );
}