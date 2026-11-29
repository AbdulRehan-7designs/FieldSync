"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Sprout, Map, Link2, Shield, AlertTriangle, Leaf, FlaskConical, HelpCircle } from "lucide-react";
import { StatsData, SeedBank } from "@/types";
import { fetchStats, fetchSeedBanks } from "@/lib/api";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] items-center justify-center rounded-xl bg-gray-100">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600" />
    </div>
  ),
});

const COLORS = [
  "#059669", "#10b981", "#34d399", "#6ee7b7", "#a7f3d0",
  "#a16e2d", "#c4883a", "#d4a564", "#f97316", "#3b82f6",
  "#8b5cf6", "#ec4899",
];

const STRESS_COLORS: Record<string, string> = {
  drought: "#ef4444",
  flood: "#3b82f6",
  salinity: "#06b6d4",
  heat: "#f97316",
  cold: "#a855f7",
};

const QUALITY_COLORS = ["#059669", "#10b981", "#fbbf24", "#ef4444"];

export default function DashboardPage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [seedBanks, setSeedBanks] = useState<SeedBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seedBankError, setSeedBankError] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchStats()
        .then(setStats)
        .catch(() => {
          setLoadError(
            "The analytics API could not be reached. Headline figures are withheld rather than filled with placeholder data."
          );
        }),
      fetchSeedBanks()
        .then(setSeedBanks)
        .catch(() => setSeedBankError(true)),
    ]).finally(() => setLoading(false));
  }, []);

  if (loadError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="section-title">
            Analytics <span className="gradient-text">Dashboard</span>
          </h1>
        </div>
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center"
        >
          <AlertTriangle size={32} className="mx-auto mb-3 text-amber-500" />
          <h2 className="text-lg font-semibold text-amber-900">
            Analytics unavailable
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-amber-800">{loadError}</p>
        </div>
      </div>
    );
  }

  if (loading || !stats) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-8">
          <div className="h-8 w-48 rounded-lg bg-gray-200" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-gray-200" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-80 rounded-2xl bg-gray-200" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* Transform backend dict → array for charts */
  const cropChartData = Object.entries(stats.varieties_by_crop_type).map(
    ([crop_type, count]) => ({ crop_type: crop_type.charAt(0).toUpperCase() + crop_type.slice(1), count })
  );

  const stressChartData = Object.entries(stats.regions_by_primary_stress).map(
    ([stress, count]) => ({ stress, count })
  );

  /* Data quality (server-computed confidence buckets) */
  const dq = stats.data_quality_metrics;
  const evidenceCoverage = Math.round(stats.evidence_coverage_pct ?? 0);
  const classCounts = stats.variety_classes || {};

  const qualityDistribution = [
    { label: "High", value: dq.high_confidence_count },
    { label: "Medium", value: dq.medium_confidence_count },
    { label: "Low", value: dq.low_confidence_count },
    { label: "Unspecified", value: dq.unspecified_count },
  ];

  const topBanks = [...seedBanks]
    .sort((a, b) => (b.varieties_count || 0) - (a.varieties_count || 0))
    .slice(0, 8);

  const toleranceBarData = stats.top_stress_tolerant_varieties.slice(0, 10).map((v) => ({
    name: v.name.length > 15 ? v.name.slice(0, 15) + "…" : v.name,
    Drought: v.stress_tolerances.drought || 0,
    Flood: v.stress_tolerances.flood || 0,
    Salinity: v.stress_tolerances.salinity || 0,
    Heat: v.stress_tolerances.heat || 0,
    Cold: v.stress_tolerances.cold || 0,
  }));

  const statCards = [
    { label: "Total Varieties", value: stats.total_varieties.toLocaleString(), icon: Sprout, color: "text-primary-600", bg: "bg-primary-50" },
    { label: "Climate Regions", value: stats.total_regions.toLocaleString(), icon: Map, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Evidence-Qualified Matches", value: stats.total_matches.toLocaleString(), icon: Link2, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "Records With Cited Evidence", value: `${evidenceCoverage}%`, icon: Shield, color: "text-emerald-600", bg: "bg-emerald-50" },
  ];

  const classChips = [
    { label: "Traditional landraces", count: classCounts.Traditional ?? 0, icon: Leaf, cls: "bg-earth-50 text-earth-700 border-earth-200" },
    { label: "Released cultivars", count: classCounts.Released ?? 0, icon: FlaskConical, cls: "bg-blue-50 text-blue-700 border-blue-200" },
    { label: "Unclassified", count: classCounts.Unclassified ?? 0, icon: HelpCircle, cls: "bg-gray-100 text-gray-600 border-gray-200" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="section-title">
          Analytics <span className="gradient-text">Dashboard</span>
        </h1>
        <p className="section-subtitle">
          Overview of India&apos;s traditional seed variety database and climate region mapping.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="mb-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="stat-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{card.label}</p>
                  <p className="mt-2 text-3xl font-bold text-gray-900">{card.value}</p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${card.bg}`}>
                  <Icon size={24} className={card.color} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1 text-xs text-gray-500">
                <span>Live from the catalogue API</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Germplasm composition */}
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-gray-500">
          Germplasm composition:
        </span>
        {classChips.map((chip) => {
          const Icon = chip.icon;
          return (
            <span
              key={chip.label}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${chip.cls}`}
            >
              <Icon size={12} />
              {chip.label}: {chip.count}
            </span>
          );
        })}
        <span className="text-xs text-gray-400">
          Traditional landraces and released cultivars are tracked separately.
        </span>
      </div>

      {/* Charts Row 1 */}
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        {/* Varieties by Crop Type */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-gray-900">Varieties by Crop Type</h2>
          <p className="mt-1 text-sm text-gray-500">Distribution across major crop categories</p>
          <div
            role="img"
            aria-label={`Bar chart of varieties by crop type: ${cropChartData
              .map((row) => `${row.crop_type} ${row.count.toLocaleString()}`)
              .join(", ")}.`}
            className="mt-4 h-72"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cropChartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis type="number" tick={{ fontSize: 12, fill: "#9ca3af" }} />
                <YAxis type="category" dataKey="crop_type" width={80} tick={{ fontSize: 12, fill: "#374151" }} />
                <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }} />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {cropChartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Regions by Stress */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-gray-900">Regions by Primary Stress</h2>
          <p className="mt-1 text-sm text-gray-500">Climate stress distribution across mapped regions</p>
          <div
            role="img"
            aria-label={`Donut chart of regions by primary stress: ${stressChartData
              .map((row) => `${row.stress} ${row.count}`)
              .join(", ")}.`}
            className="mt-4 h-72"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stressChartData}
                  cx="50%" cy="50%"
                  innerRadius={60} outerRadius={100}
                  paddingAngle={3} dataKey="count" nameKey="stress"
                  label={({ stress, percent }: { stress: string; percent: number }) =>
                    `${stress} ${(percent * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {stressChartData.map((entry) => (
                    <Cell key={entry.stress} fill={STRESS_COLORS[entry.stress] || "#6b7280"} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        {/* Top Tolerant */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-gray-900">Top Stress-Tolerant Varieties</h2>
          <p className="mt-1 text-sm text-gray-500">Stacked tolerance scores across stress types</p>
          <div
            role="img"
            aria-label={`Stacked bar chart of the top stress-tolerant varieties: ${toleranceBarData
              .map((row) => row.name)
              .join(", ")}.`}
            className="mt-4 h-80"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={toleranceBarData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis type="number" domain={[0, 25]} tick={{ fontSize: 11, fill: "#9ca3af" }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "#374151" }} />
                <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="Drought" stackId="a" fill="#ef4444" radius={0} />
                <Bar dataKey="Flood" stackId="a" fill="#3b82f6" radius={0} />
                <Bar dataKey="Salinity" stackId="a" fill="#06b6d4" radius={0} />
                <Bar dataKey="Heat" stackId="a" fill="#f97316" radius={0} />
                <Bar dataKey="Cold" stackId="a" fill="#a855f7" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Data Quality */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="font-display text-lg font-bold text-gray-900">Data Quality Distribution</h2>
          <p className="mt-1 text-sm text-gray-500">Confidence levels across all catalogued varieties</p>
          <div
            role="img"
            aria-label={`Donut chart of data quality distribution: ${qualityDistribution
              .map((row) => `${row.label} ${row.value.toLocaleString()}`)
              .join(", ")}.`}
            className="mt-4 h-80"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={qualityDistribution}
                  cx="50%" cy="50%"
                  innerRadius={70} outerRadius={110}
                  paddingAngle={4} dataKey="value" nameKey="label"
                >
                  {qualityDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={QUALITY_COLORS[index % QUALITY_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e5e7eb", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {qualityDistribution.map((q, i) => (
              <div key={q.label} className="flex items-center gap-2 rounded-lg bg-gray-50 p-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: QUALITY_COLORS[i] }} />
                <span className="text-xs text-gray-600">{q.label}</span>
                <span className="ml-auto text-xs font-bold text-gray-800">{q.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Seed Banks Map */}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-gray-900">Seed Banks & Gene Repositories</h2>
          <Link
            href="/seed-banks"
            className="text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            View all {seedBanks.length.toLocaleString()} institutions
          </Link>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Major seed conservation institutions across India
          {seedBanks.length > topBanks.length
            ? ` — showing the ${topBanks.length} largest by reported accessions.`
            : "."}
        </p>
        {seedBankError ? (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle size={18} className="mt-0.5 flex-shrink-0 text-amber-500" />
            <p className="text-sm text-amber-800">
              Seed-bank locations could not be loaded, so none are plotted. A
              partial or placeholder repository list is not shown.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4">
              <MapComponent
                seedBanks={seedBanks}
                center={[22.5, 82.5]}
                zoom={5}
                height="350px"
                showLegend={false}
                mini
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {topBanks.map((bank) => (
                <div key={String(bank.id)} className="rounded-xl bg-gray-50 p-3 transition-colors hover:bg-earth-50">
                  <p className="text-sm font-semibold text-gray-800">{bank.name}</p>
                  <p className="text-xs text-gray-500">{bank.district}, {bank.state}</p>
                  <p className="mt-1 text-xs font-bold text-earth-600">
                    {(bank.varieties_count || 0).toLocaleString()} accessions
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
