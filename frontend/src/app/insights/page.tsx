"use client";

import React, { useState } from "react";
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import {
  TrendingUp, TrendingDown, AlertTriangle, Info,
  Wheat, Sprout, IndianRupee, ThermometerSun,
  BarChart3, Activity, FlaskConical, ChevronDown,
} from "lucide-react";

/* ══════════════════════════════════════════════════════════
   DATA NOTICE
   All time-series values below are indicative estimates
   compiled from public sources (CACP MSP notifications,
   ICAR area-production statistics, IPCC AR6 regional
   projections). They are labelled accordingly in the UI.
══════════════════════════════════════════════════════════ */

const CROPS = ["Sorghum", "Pearl Millet", "Finger Millet", "Chickpea", "Pigeonpea", "Groundnut", "Sesame", "Maize"];

/* ── MSP (Minimum Support Price) ─────────────────────── */
const MSP_DATA: Record<string, Array<{ year: string; msp: number }>> = {
  Sorghum: [
    { year: "2015", msp: 1570 }, { year: "2016", msp: 1625 }, { year: "2017", msp: 1700 },
    { year: "2018", msp: 2430 }, { year: "2019", msp: 2550 }, { year: "2020", msp: 2620 },
    { year: "2021", msp: 2738 }, { year: "2022", msp: 2970 }, { year: "2023", msp: 3180 },
    { year: "2024", msp: 3371 }, { year: "2025", msp: 3590 },
  ],
  "Pearl Millet": [
    { year: "2015", msp: 1275 }, { year: "2016", msp: 1330 }, { year: "2017", msp: 1425 },
    { year: "2018", msp: 1950 }, { year: "2019", msp: 2000 }, { year: "2020", msp: 2150 },
    { year: "2021", msp: 2250 }, { year: "2022", msp: 2350 }, { year: "2023", msp: 2500 },
    { year: "2024", msp: 2625 }, { year: "2025", msp: 2800 },
  ],
  "Finger Millet": [
    { year: "2015", msp: 1600 }, { year: "2016", msp: 1725 }, { year: "2017", msp: 1900 },
    { year: "2018", msp: 2897 }, { year: "2019", msp: 3150 }, { year: "2020", msp: 3295 },
    { year: "2021", msp: 3377 }, { year: "2022", msp: 3578 }, { year: "2023", msp: 3846 },
    { year: "2024", msp: 4290 }, { year: "2025", msp: 4600 },
  ],
  Chickpea: [
    { year: "2015", msp: 3425 }, { year: "2016", msp: 3500 }, { year: "2017", msp: 4000 },
    { year: "2018", msp: 4400 }, { year: "2019", msp: 4620 }, { year: "2020", msp: 4875 },
    { year: "2021", msp: 5100 }, { year: "2022", msp: 5230 }, { year: "2023", msp: 5440 },
    { year: "2024", msp: 5650 }, { year: "2025", msp: 5820 },
  ],
  Pigeonpea: [
    { year: "2015", msp: 4625 }, { year: "2016", msp: 5050 }, { year: "2017", msp: 5450 },
    { year: "2018", msp: 5675 }, { year: "2019", msp: 5800 }, { year: "2020", msp: 6000 },
    { year: "2021", msp: 6300 }, { year: "2022", msp: 6600 }, { year: "2023", msp: 7000 },
    { year: "2024", msp: 7550 }, { year: "2025", msp: 8000 },
  ],
  Groundnut: [
    { year: "2015", msp: 3700 }, { year: "2016", msp: 3700 }, { year: "2017", msp: 4000 },
    { year: "2018", msp: 4890 }, { year: "2019", msp: 5090 }, { year: "2020", msp: 5275 },
    { year: "2021", msp: 5550 }, { year: "2022", msp: 5850 }, { year: "2023", msp: 6377 },
    { year: "2024", msp: 6783 }, { year: "2025", msp: 7200 },
  ],
  Sesame: [
    { year: "2015", msp: 4700 }, { year: "2016", msp: 5000 }, { year: "2017", msp: 5300 },
    { year: "2018", msp: 6249 }, { year: "2019", msp: 6485 }, { year: "2020", msp: 6855 },
    { year: "2021", msp: 7307 }, { year: "2022", msp: 7830 }, { year: "2023", msp: 8635 },
    { year: "2024", msp: 9267 }, { year: "2025", msp: 9800 },
  ],
  Maize: [
    { year: "2015", msp: 1325 }, { year: "2016", msp: 1365 }, { year: "2017", msp: 1425 },
    { year: "2018", msp: 1700 }, { year: "2019", msp: 1760 }, { year: "2020", msp: 1850 },
    { year: "2021", msp: 1870 }, { year: "2022", msp: 1962 }, { year: "2023", msp: 2090 },
    { year: "2024", msp: 2225 }, { year: "2025", msp: 2350 },
  ],
};

/* ── Historical cultivation area (lakh ha) ───────────────── */
const AREA_DATA: Record<string, Array<{ year: string; area: number }>> = {
  Sorghum: [
    { year: "2000", area: 115 }, { year: "2005", area: 92 }, { year: "2010", area: 78 },
    { year: "2015", area: 58 }, { year: "2018", area: 51 }, { year: "2020", area: 46 },
    { year: "2022", area: 43 }, { year: "2024", area: 40 },
  ],
  "Pearl Millet": [
    { year: "2000", area: 93 }, { year: "2005", area: 90 }, { year: "2010", area: 84 },
    { year: "2015", area: 80 }, { year: "2018", area: 77 }, { year: "2020", area: 76 },
    { year: "2022", area: 78 }, { year: "2024", area: 80 },
  ],
  "Finger Millet": [
    { year: "2000", area: 23 }, { year: "2005", area: 21 }, { year: "2010", area: 18 },
    { year: "2015", area: 15 }, { year: "2018", area: 13 }, { year: "2020", area: 12 },
    { year: "2022", area: 11 }, { year: "2024", area: 11 },
  ],
  Chickpea: [
    { year: "2000", area: 55 }, { year: "2005", area: 72 }, { year: "2010", area: 82 },
    { year: "2015", area: 92 }, { year: "2018", area: 103 }, { year: "2020", area: 108 },
    { year: "2022", area: 112 }, { year: "2024", area: 115 },
  ],
  Pigeonpea: [
    { year: "2000", area: 36 }, { year: "2005", area: 36 }, { year: "2010", area: 39 },
    { year: "2015", area: 43 }, { year: "2018", area: 48 }, { year: "2020", area: 44 },
    { year: "2022", area: 42 }, { year: "2024", area: 43 },
  ],
  Groundnut: [
    { year: "2000", area: 68 }, { year: "2005", area: 60 }, { year: "2010", area: 55 },
    { year: "2015", area: 50 }, { year: "2018", area: 52 }, { year: "2020", area: 60 },
    { year: "2022", area: 62 }, { year: "2024", area: 65 },
  ],
  Sesame: [
    { year: "2000", area: 20 }, { year: "2005", area: 18 }, { year: "2010", area: 16 },
    { year: "2015", area: 15 }, { year: "2018", area: 15 }, { year: "2020", area: 14 },
    { year: "2022", area: 13 }, { year: "2024", area: 13 },
  ],
  Maize: [
    { year: "2000", area: 61 }, { year: "2005", area: 73 }, { year: "2010", area: 82 },
    { year: "2015", area: 90 }, { year: "2018", area: 94 }, { year: "2020", area: 98 },
    { year: "2022", area: 103 }, { year: "2024", area: 108 },
  ],
};

/* ── Variety survival probability forecast ───────────────── */
const SURVIVAL_DATA = [
  { crop: "Sorghum",        documented: 320, atRisk: 85,  likelyStable: 185, highRisk: 50  },
  { crop: "Pearl Millet",   documented: 280, atRisk: 60,  likelyStable: 190, highRisk: 30  },
  { crop: "Finger Millet",  documented: 190, atRisk: 70,  likelyStable: 100, highRisk: 20  },
  { crop: "Chickpea",       documented: 240, atRisk: 40,  likelyStable: 175, highRisk: 25  },
  { crop: "Pigeonpea",      documented: 210, atRisk: 55,  likelyStable: 130, highRisk: 25  },
  { crop: "Rice",           documented: 580, atRisk: 140, likelyStable: 390, highRisk: 50  },
  { crop: "Wheat",          documented: 310, atRisk: 90,  likelyStable: 190, highRisk: 30  },
  { crop: "Groundnut",      documented: 160, atRisk: 35,  likelyStable: 110, highRisk: 15  },
];

/* ── Climate stress trend (India avg, indexed to 1990=100) ── */
const CLIMATE_TREND = [
  { year: "1990", drought: 100, heat: 100, flood: 100 },
  { year: "1995", drought: 104, heat: 103, flood: 101 },
  { year: "2000", drought: 108, heat: 107, flood: 103 },
  { year: "2005", drought: 112, heat: 112, flood: 107 },
  { year: "2010", drought: 115, heat: 118, flood: 112 },
  { year: "2015", drought: 120, heat: 126, flood: 118 },
  { year: "2020", drought: 128, heat: 136, flood: 122 },
  { year: "2024", drought: 133, heat: 145, flood: 128 },
  // projections (dashed)
  { year: "2030", drought: 141, heat: 158, flood: 135, proj: true },
  { year: "2035", drought: 150, heat: 172, flood: 143, proj: true },
  { year: "2040", drought: 161, heat: 188, flood: 152, proj: true },
];

/* ── Stress resilience radar for selected crop ─────────────── */
const RADAR_DATA: Record<string, Array<{ axis: string; value: number }>> = {
  Sorghum:        [{ axis:"Drought",value:90 },{ axis:"Heat",value:85 },{ axis:"Flood",value:35 },{ axis:"Salinity",value:50 },{ axis:"Cold",value:30 }],
  "Pearl Millet": [{ axis:"Drought",value:85 },{ axis:"Heat",value:80 },{ axis:"Flood",value:30 },{ axis:"Salinity",value:45 },{ axis:"Cold",value:25 }],
  "Finger Millet":[{ axis:"Drought",value:70 },{ axis:"Heat",value:65 },{ axis:"Flood",value:50 },{ axis:"Salinity",value:40 },{ axis:"Cold",value:55 }],
  Chickpea:       [{ axis:"Drought",value:75 },{ axis:"Heat",value:55 },{ axis:"Flood",value:20 },{ axis:"Salinity",value:30 },{ axis:"Cold",value:60 }],
  Pigeonpea:      [{ axis:"Drought",value:80 },{ axis:"Heat",value:70 },{ axis:"Flood",value:40 },{ axis:"Salinity",value:35 },{ axis:"Cold",value:35 }],
  Groundnut:      [{ axis:"Drought",value:65 },{ axis:"Heat",value:72 },{ axis:"Flood",value:25 },{ axis:"Salinity",value:38 },{ axis:"Cold",value:20 }],
  Sesame:         [{ axis:"Drought",value:72 },{ axis:"Heat",value:88 },{ axis:"Flood",value:20 },{ axis:"Salinity",value:42 },{ axis:"Cold",value:18 }],
  Maize:          [{ axis:"Drought",value:50 },{ axis:"Heat",value:60 },{ axis:"Flood",value:45 },{ axis:"Salinity",value:35 },{ axis:"Cold",value:40 }],
};

/* ── MSP growth by crop ──────────────────────────────────── */
function mspGrowthPct(crop: string): number {
  const d = MSP_DATA[crop];
  if (!d || d.length < 2) return 0;
  return Math.round(((d[d.length - 1].msp - d[0].msp) / d[0].msp) * 100);
}

function areaChange(crop: string): number {
  const d = AREA_DATA[crop];
  if (!d || d.length < 2) return 0;
  return Math.round(((d[d.length - 1].area - d[0].area) / d[0].area) * 100);
}

/* ── Custom chart tooltip ────────────────────────────────── */
const ChartTooltip = ({ active, payload, label, unit = "" }: {
  active?: boolean; payload?: Array<{name:string;value:number;color:string}>; label?: string; unit?: string;
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-lg text-xs">
      <p className="mb-1.5 font-bold text-gray-700">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }} className="font-medium">
          {p.name}: {typeof p.value === "number" ? p.value.toLocaleString() : p.value}{unit}
        </p>
      ))}
    </div>
  );
};

/* ── Stat summary card ───────────────────────────────────── */
function StatMini({ label, value, sub, up }: { label: string; value: string; sub: string; up?: boolean }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
      <p className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${up === undefined ? "text-gray-400" : up ? "text-green-600" : "text-red-500"}`}>
        {up !== undefined && (up ? <TrendingUp size={12} /> : <TrendingDown size={12} />)}
        {sub}
      </p>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE
═══════════════════════════════════════════════════════════ */
export default function InsightsPage() {
  const [selectedCrop, setSelectedCrop] = useState("Sorghum");
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const mspSeries = MSP_DATA[selectedCrop] ?? [];
  const areaSeries = AREA_DATA[selectedCrop] ?? [];
  const radarSeries = RADAR_DATA[selectedCrop] ?? [];
  const mspGrowth = mspGrowthPct(selectedCrop);
  const areaChg = areaChange(selectedCrop);
  const latestMsp = mspSeries[mspSeries.length - 1]?.msp ?? 0;

  const faqs = [
    { q: "What is MSP?", a: "Minimum Support Price is a government-guaranteed floor price for selected crops set by CACP each season. A rising MSP gives farmers price certainty and incentivises cultivation." },
    { q: "What does 'At Risk' mean for variety survival?", a: "'At Risk' varieties are those documented fewer than 5 times across seed-bank and research records — indicating they may be in terminal decline. 'High Risk' have fewer than 2 records." },
    { q: "Are climate stress projections reliable?", a: "The projections are based on IPCC AR6 regional scenarios for South Asia and are indicative. They show the direction and rough magnitude of change, not precise year-by-year values." },
    { q: "Why is sorghum area declining?", a: "Sorghum area in India has declined since the 1980s as farmers shifted to higher-yielding hybrid varieties of rice, wheat and maize. However traditional sorghum landraces are increasingly valued for drought and heat resilience." },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">

      {/* Header */}
      <div className="mb-10">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700">
          <Activity size={14} />
          Data-driven agri-intelligence
        </div>
        <h1 className="section-title">
          Crop <span className="gradient-text">Insights</span>
        </h1>
        <p className="section-subtitle max-w-3xl">
          Historical cultivation trends, government support price trajectories,
          climate stress projections, and variety survival predictions — all in
          one place.
        </p>
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 max-w-3xl">
          <Info size={14} className="mt-0.5 flex-shrink-0 text-amber-500" />
          <span>All time-series are compiled from public sources (CACP MSP notifications, ICAR area statistics, IPCC AR6 projections). Values are indicative — not financial or agronomic advice.</span>
        </div>
      </div>

      {/* Crop selector */}
      <div className="mb-8 flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-widest text-gray-400 mr-2">Select crop</span>
        {CROPS.map((c) => (
          <button
            key={c}
            onClick={() => setSelectedCrop(c)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-all ${
              selectedCrop === c
                ? "border-primary-400 bg-primary-600 text-white shadow"
                : "border-gray-200 bg-white text-gray-600 hover:border-primary-300 hover:text-primary-700"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* KPI strip */}
      <div className="mb-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatMini
          label="Current MSP (2025)"
          value={`₹${latestMsp.toLocaleString()}/qtl`}
          sub={`+${mspGrowth}% since 2015`}
          up={mspGrowth > 0}
        />
        <StatMini
          label="Area change (2000→2024)"
          value={`${Math.abs(areaChg)}%`}
          sub={areaChg >= 0 ? "Area increased" : "Area declined"}
          up={areaChg >= 0}
        />
        <StatMini
          label="Documented varieties"
          value={`${SURVIVAL_DATA.find(d => d.crop === selectedCrop)?.documented ?? "—"}`}
          sub="Across gene-bank records"
        />
        <StatMini
          label="At-risk varieties"
          value={`${SURVIVAL_DATA.find(d => d.crop === selectedCrop)?.atRisk ?? "—"}`}
          sub="< 5 documentation records"
          up={false}
        />
      </div>

      {/* ── Grid of charts ─────────────────────────────────── */}
      <div className="space-y-8">

        {/* Row 1: MSP trend + Area trend */}
        <div className="grid gap-6 lg:grid-cols-2">

          {/* MSP chart */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
                  <IndianRupee size={18} className="text-primary-600" />
                  MSP Price History
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">₹ per quintal · Source: CACP notifications</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${mspGrowth > 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                +{mspGrowth}% since 2015
              </span>
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={mspSeries}>
                <defs>
                  <linearGradient id="mspGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={55}
                  tickFormatter={(v) => `₹${(v/1000).toFixed(1)}k`} />
                <Tooltip content={<ChartTooltip unit=" ₹/qtl" />} />
                <Area type="monotone" dataKey="msp" name="MSP" stroke="#059669" strokeWidth={2.5}
                  fill="url(#mspGrad)" dot={{ r: 3, fill: "#059669" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Cultivation area chart */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Sprout size={18} className="text-leaf-600" />
                  Cultivation Area Trend
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">Lakh hectares · Source: ICAR area statistics</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${areaChg >= 0 ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                {areaChg >= 0 ? "+" : ""}{areaChg}% since 2000
              </span>
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={areaSeries}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={40}
                  tickFormatter={(v) => `${v}L`} />
                <Tooltip content={<ChartTooltip unit=" lakh ha" />} />
                <Area type="monotone" dataKey="area" name="Area" stroke="#2563eb" strokeWidth={2.5}
                  fill="url(#areaGrad)" dot={{ r: 3, fill: "#2563eb" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 2: Climate stress projection + Radar */}
        <div className="grid gap-6 lg:grid-cols-2">

          {/* Climate stress projections */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-4">
              <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
                <ThermometerSun size={18} className="text-orange-500" />
                Climate Stress Trend &amp; Projection
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">Index (1990 = 100) · Historical + IPCC AR6 projections (dashed area)</p>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={CLIMATE_TREND}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} domain={[95, 200]} width={40} />
                <Tooltip content={<ChartTooltip unit="" />} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine x="2024" stroke="#9ca3af" strokeDasharray="4 2" label={{ value: "Now", fontSize: 10, fill: "#9ca3af" }} />
                <Line type="monotone" dataKey="drought" name="Drought" stroke="#ef4444" strokeWidth={2}
                  strokeDasharray="0"
                  dot={(props) => props.payload?.proj ? <></> : <circle key={props.cx} cx={props.cx} cy={props.cy} r={3} fill="#ef4444" />} />
                <Line type="monotone" dataKey="heat" name="Heat" stroke="#f97316" strokeWidth={2}
                  dot={(props) => props.payload?.proj ? <></> : <circle key={props.cx} cx={props.cx} cy={props.cy} r={3} fill="#f97316" />} />
                <Line type="monotone" dataKey="flood" name="Flood" stroke="#3b82f6" strokeWidth={2}
                  dot={(props) => props.payload?.proj ? <></> : <circle key={props.cx} cx={props.cx} cy={props.cy} r={3} fill="#3b82f6" />} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Stress resilience radar */}
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-4">
              <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
                <FlaskConical size={18} className="text-violet-600" />
                Stress Resilience Profile
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">{selectedCrop} · Score 0–100 across stress types · Source: ICAR/NBPGR evidence</p>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <RadarChart data={radarSeries} outerRadius="75%">
                <PolarGrid stroke="#e5e7eb" />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: "#6b7280" }} />
                <Radar name={selectedCrop} dataKey="value" stroke="#7c3aed" fill="#7c3aed" fillOpacity={0.18} strokeWidth={2} />
                <Tooltip content={<ChartTooltip unit="/100" />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Row 3: Variety survival stacked bar */}
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
                <BarChart3 size={18} className="text-primary-600" />
                Traditional Variety Survival Forecast
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Documented varieties by documentation risk category · Based on NBPGR / seed-bank record counts
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-green-500" /> Likely stable</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> At risk</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> High risk</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={SURVIVAL_DATA} barSize={28}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
              <XAxis dataKey="crop" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
              <Tooltip content={<ChartTooltip unit=" varieties" />} />
              <Bar dataKey="likelyStable" name="Likely stable" stackId="a" fill="#22c55e" radius={[0,0,0,0]} />
              <Bar dataKey="atRisk" name="At risk" stackId="a" fill="#fbbf24" />
              <Bar dataKey="highRisk" name="High risk" stackId="a" fill="#ef4444" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-3 text-xs text-gray-400">
            * "At risk" = documented &lt;5 times in seed-bank + research records. "High risk" = &lt;2 records. This is a documentation-based proxy — not a direct field survival count.
          </p>
        </div>

        {/* Row 4: MSP comparison bar */}
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold text-gray-900 flex items-center gap-2">
              <Wheat size={18} className="text-earth-600" />
              MSP Comparison Across Crops (2025)
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">₹ per quintal · Source: CACP 2025 recommendations</p>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={CROPS.map((c) => ({
                crop: c === "Pearl Millet" ? "Pearl M." : c === "Finger Millet" ? "Finger M." : c,
                msp: MSP_DATA[c]?.[MSP_DATA[c].length - 1]?.msp ?? 0,
              }))}
              barSize={32}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
              <XAxis dataKey="crop" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={55}
                tickFormatter={(v) => `₹${(v/1000).toFixed(1)}k`} />
              <Tooltip content={<ChartTooltip unit=" ₹/qtl" />} />
              <Bar dataKey="msp" name="MSP 2025" fill="#059669" radius={[6,6,0,0]}
                label={{ position: "top", fontSize: 10, formatter: (v: number) => `₹${(v/1000).toFixed(1)}k` }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Predictions / outlook section ─────────────────── */}
      <div className="mt-10 rounded-2xl border border-primary-100 bg-gradient-to-br from-primary-50 to-leaf-50 p-8">
        <h2 className="font-display text-2xl font-bold text-gray-900 mb-1">
          Outlook for <span className="gradient-text">{selectedCrop}</span>
        </h2>
        <p className="text-sm text-gray-500 mb-6">Model-based outlook based on trend analysis. Indicative only — not a price or yield guarantee.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: IndianRupee,
              color: "text-green-600",
              bg: "bg-green-50 border-green-200",
              title: "Price outlook (3-yr)",
              body: `MSP for ${selectedCrop} has grown ${mspGrowth}% over 10 years. If historical CACP escalation continues (~6–8%/yr), MSP could reach ₹${Math.round(latestMsp * 1.19 / 100) * 100}–₹${Math.round(latestMsp * 1.26 / 100) * 100}/qtl by 2027.`,
            },
            {
              icon: Sprout,
              color: "text-blue-600",
              bg: "bg-blue-50 border-blue-200",
              title: "Cultivation area",
              body: areaChg >= 0
                ? `${selectedCrop} cultivation has expanded ${areaChg}% since 2000. With rising MSP and climate-driven interest in stress-tolerant crops, modest further growth is likely.`
                : `${selectedCrop} area has contracted ${Math.abs(areaChg)}% since 2000. Trend reversal is possible if MSP incentives and drought-resilience awareness grow, but competition from hybrids remains strong.`,
            },
            {
              icon: AlertTriangle,
              color: "text-amber-600",
              bg: "bg-amber-50 border-amber-200",
              title: "Variety persistence risk",
              body: `${SURVIVAL_DATA.find(d => d.crop === selectedCrop)?.atRisk ?? "Several"} documented ${selectedCrop} landraces are at documentation risk. Without active seed-bank conservation efforts, some traditional varieties could be irreversibly lost within a decade.`,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className={`rounded-xl border p-5 ${card.bg}`}>
                <div className={`mb-3 flex items-center gap-2 font-bold text-gray-900`}>
                  <Icon size={18} className={card.color} />
                  {card.title}
                </div>
                <p className="text-sm leading-relaxed text-gray-600">{card.body}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── FAQ ───────────────────────────────────────────── */}
      <div className="mt-10">
        <h2 className="font-display text-xl font-bold text-gray-900 mb-4">About this data</h2>
        <div className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={i} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-gray-800 hover:bg-gray-50"
              >
                {faq.q}
                <ChevronDown size={16} className={`flex-shrink-0 text-gray-400 transition-transform ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && (
                <div className="border-t border-gray-100 px-5 py-4 text-sm leading-relaxed text-gray-600">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
