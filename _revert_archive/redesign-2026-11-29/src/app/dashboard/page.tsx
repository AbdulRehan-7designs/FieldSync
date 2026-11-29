"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Sprout, Map, Link2, Shield, AlertTriangle, Leaf, FlaskConical, HelpCircle } from "lucide-react";
import { StatsData, SeedBank } from "@/types";
import { fetchStats, fetchSeedBanks } from "@/lib/api";
import { SkeletonChart, SkeletonMap } from "@/components/Skeletons";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => <SkeletonMap height={350} />,
});

const COLORS = [
  "#2f5a3f", "#4b7356", "#6b8f6d", "#8fab8c", "#b3c5ab",
  "#8a6f45", "#a8895a", "#c2a676", "#c4762b", "#3f6c7a",
  "#6e6e93", "#a4502a",
];

const STRESS_COLORS: Record<string, string> = {
  drought: "#a4502a",
  flood: "#3f6c7a",
  salinity: "#6f8f86",
  heat: "#c4762b",
  cold: "#6e6e93",
};

const QUALITY_COLORS = ["#2f5a3f", "#6b8f6d", "#c4762b", "#b3ab9b"];

const AXIS_TICK = { fontSize: 11, fill: "#8a8577", fontFamily: "IBM Plex Mono, monospace" };
const GRID_STROKE = "#e4ddce";
const TOOLTIP = {
  contentStyle: {
    borderRadius: 2,
    border: "1px solid #e4ddce",
    background: "#faf7f0",
    boxShadow: "none",
    fontSize: 11,
    fontFamily: "IBM Plex Mono, monospace",
    color: "#1c1b17",
  },
  itemStyle: { color: "#1c1b17" },
  labelStyle: { color: "#8a8577", textTransform: "uppercase" as const, letterSpacing: "0.08em" },
};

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
      <div className="shell py-10">
        <div className="mb-8 border-b border-line pb-8">
          <p className="eyebrow">Metrics</p>
          <h1 className="section-title mt-4">
            Analytics <span className="gradient-text">Dashboard</span>
          </h1>
        </div>
        <div
          role="alert"
          className="border border-earth-300/60 bg-earth-50 px-6 py-10 text-center"
        >
          <AlertTriangle size={28} className="mx-auto mb-3 text-earth-600" />
          <h2 className="font-display text-lg text-earth-900">
            Analytics unavailable
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-earth-900/80">{loadError}</p>
        </div>
      </div>
    );
  }

  if (loading || !stats) {
    return (
      <div className="shell py-10">
        <div className="mb-8 border-b border-line pb-8">
          <div className="skeleton h-3 w-20" />
          <div className="mt-4 skeleton h-10 w-72" />
        </div>
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-5">
              <div className="skeleton h-3 w-24" />
              <div className="mt-4 skeleton h-8 w-28" />
            </div>
          ))}
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="border border-line bg-white p-6">
              <div className="skeleton h-5 w-52" />
              <div className="mt-2 skeleton h-3 w-40" />
              <div className="mt-4">
                <SkeletonChart height={288} />
              </div>
            </div>
          ))}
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

  const toleranceBarData = stats.top_stress_tolerant_varieties.slice(0, 10).map((v) => ({
    name: v.name.length > 15 ? v.name.slice(0, 15) + "…" : v.name,
    Drought: v.stress_tolerances.drought || 0,
    Flood: v.stress_tolerances.flood || 0,
    Salinity: v.stress_tolerances.salinity || 0,
    Heat: v.stress_tolerances.heat || 0,
    Cold: v.stress_tolerances.cold || 0,
  }));

  const statCards = [
    { label: "Total varieties", value: stats.total_varieties.toLocaleString("en-IN"), icon: Sprout },
    { label: "Climate regions", value: stats.total_regions.toLocaleString("en-IN"), icon: Map },
    { label: "Evidence-qualified matches", value: stats.total_matches.toLocaleString("en-IN"), icon: Link2 },
    { label: "Records with cited evidence", value: `${evidenceCoverage}%`, icon: Shield },
  ];

  const classChips = [
    { label: "Traditional landraces", count: classCounts.Traditional ?? 0, icon: Leaf, cls: "border-earth-300/70 bg-earth-50 text-earth-800" },
    { label: "Released cultivars", count: classCounts.Released ?? 0, icon: FlaskConical, cls: "border-[#CBD8DB] bg-[#EEF3F3] text-[#3F5E63]" },
    { label: "Unclassified", count: classCounts.Unclassified ?? 0, icon: HelpCircle, cls: "border-line bg-ivory text-ink-mute" },
  ];

  return (
    <div className="shell py-10">
      <div className="mb-8 border-b border-line pb-8">
        <p className="eyebrow">Metrics · Catalogue</p>
        <h1 className="section-title mt-4">
          Analytics <span className="gradient-text">Dashboard</span>
        </h1>
        <p className="section-subtitle">
          Overview of India&apos;s traditional seed variety database and climate region mapping.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="mb-8 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="data-label">{card.label}</p>
                <Icon size={15} className="text-primary-600" />
              </div>
              <p className="mt-3 font-display text-3xl tabular-nums text-ink">{card.value}</p>
              <p className="mt-3 border-t border-line/70 pt-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
                Live from the catalogue API
              </p>
            </div>
          );
        })}
      </div>

      {/* Germplasm composition */}
      <div className="mb-8 flex flex-wrap items-center gap-2.5">
        <span className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
          Germplasm composition
        </span>
        {classChips.map((chip) => {
          const Icon = chip.icon;
          return (
            <span
              key={chip.label}
              className={`inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.08em] ${chip.cls}`}
            >
              <Icon size={10} />
              {chip.label}: {chip.count}
            </span>
          );
        })}
        <span className="text-xs text-ink-mute">
          Traditional landraces and released cultivars are tracked separately.
        </span>
      </div>

      {/* Charts Row 1 */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {/* Varieties by Crop Type */}
        <div className="border border-line bg-white p-6">
          <p className="data-label">Composition</p>
          <h2 className="mt-1.5 font-display text-lg font-medium text-ink">Varieties by crop type</h2>
          <p className="mt-1 text-sm text-ink-mute">Distribution across major crop categories</p>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cropChartData} layout="vertical">
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} horizontal={false} />
                <XAxis type="number" tick={AXIS_TICK} axisLine={{ stroke: GRID_STROKE }} tickLine={false} />
                <YAxis type="category" dataKey="crop_type" width={84} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip {...TOOLTIP} />
                <Bar dataKey="count" barSize={11}>
                  {cropChartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Regions by Stress */}
        <div className="border border-line bg-white p-6">
          <p className="data-label">Geography</p>
          <h2 className="mt-1.5 font-display text-lg font-medium text-ink">Regions by primary stress</h2>
          <p className="mt-1 text-sm text-ink-mute">Climate stress distribution across mapped regions</p>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stressChartData}
                  cx="50%" cy="50%"
                  innerRadius={62} outerRadius={98}
                  paddingAngle={2} dataKey="count" nameKey="stress"
                  label={({ stress, percent }: { stress: string; percent: number }) =>
                    `${stress} ${(percent * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {stressChartData.map((entry) => (
                    <Cell key={entry.stress} fill={STRESS_COLORS[entry.stress] || "#8a8577"} />
                  ))}
                </Pie>
                <Tooltip {...TOOLTIP} />
                <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11, fontFamily: "IBM Plex Mono, monospace", textTransform: "uppercase", letterSpacing: "0.08em" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        {/* Top Tolerant */}
        <div className="border border-line bg-white p-6">
          <p className="data-label">Trait evidence</p>
          <h2 className="mt-1.5 font-display text-lg font-medium text-ink">Top stress-tolerant varieties</h2>
          <p className="mt-1 text-sm text-ink-mute">Stacked tolerance scores across stress types</p>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={toleranceBarData} layout="vertical">
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} horizontal={false} />
                <XAxis type="number" domain={[0, 25]} tick={AXIS_TICK} axisLine={{ stroke: GRID_STROKE }} tickLine={false} />
                <YAxis type="category" dataKey="name" width={112} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip {...TOOLTIP} />
                <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 10, fontFamily: "IBM Plex Mono, monospace", textTransform: "uppercase", letterSpacing: "0.08em" }} />
                <Bar dataKey="Drought" stackId="a" fill="#a4502a" />
                <Bar dataKey="Flood" stackId="a" fill="#3f6c7a" />
                <Bar dataKey="Salinity" stackId="a" fill="#6f8f86" />
                <Bar dataKey="Heat" stackId="a" fill="#c4762b" />
                <Bar dataKey="Cold" stackId="a" fill="#6e6e93" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Data Quality */}
        <div className="border border-line bg-white p-6">
          <p className="data-label">Provenance</p>
          <h2 className="mt-1.5 font-display text-lg font-medium text-ink">Data quality distribution</h2>
          <p className="mt-1 text-sm text-ink-mute">Confidence levels across all catalogued varieties</p>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={qualityDistribution}
                  cx="50%" cy="50%"
                  innerRadius={70} outerRadius={106}
                  paddingAngle={2} dataKey="value" nameKey="label"
                >
                  {qualityDistribution.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={QUALITY_COLORS[index % QUALITY_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip {...TOOLTIP} />
                <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11, fontFamily: "IBM Plex Mono, monospace", textTransform: "uppercase", letterSpacing: "0.08em" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-px border border-line bg-line">
            {qualityDistribution.map((q, i) => (
              <div key={q.label} className="flex items-center gap-2 bg-bone p-2">
                <span className="h-2 w-2" style={{ backgroundColor: QUALITY_COLORS[i] }} />
                <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-mute">{q.label}</span>
                <span className="ml-auto font-mono text-[10px] tabular-nums text-ink-soft">{q.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Seed Banks Map */}
      <div className="border border-line bg-white p-6">
        <p className="data-label">Conservation</p>
        <h2 className="mt-1.5 font-display text-lg font-medium text-ink">Seed banks &amp; gene repositories</h2>
        <p className="mt-1 text-sm text-ink-mute">Major seed conservation institutions across India</p>
        {seedBankError ? (
          <div className="mt-4 flex items-start gap-3 border border-earth-300/60 bg-earth-50 p-4">
            <AlertTriangle size={17} className="mt-0.5 flex-shrink-0 text-earth-600" />
            <p className="text-sm text-earth-900/85">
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
            <div className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {seedBanks.map((bank) => (
                <div key={String(bank.id)} className="bg-bone p-3 transition-colors hover:bg-ivory">
                  <p className="text-sm font-medium text-ink">{bank.name}</p>
                  <p className="text-xs text-ink-mute">{bank.district}, {bank.state}</p>
                  <p className="mt-1.5 font-mono text-[10px] tabular-nums text-earth-700">
                    {(bank.varieties_count || 0).toLocaleString("en-IN")} accessions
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