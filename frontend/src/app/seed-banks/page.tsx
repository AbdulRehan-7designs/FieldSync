"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ChevronRight,
  FlaskConical,
  Search,
  Sprout,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type {
  ConservationAction,
  ConservationPriorityItem,
  ConservationPriorityResponse,
  SeedBank,
} from "@/types";
import { fetchConservationPriority, fetchSeedBanks } from "@/lib/api";

const SeedBankMap = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="h-[380px] w-full animate-pulse rounded-2xl bg-gray-200" />
  ),
});

const ACTION_META: Record<
  ConservationAction,
  { label: string; badge: string; icon: LucideIcon }
> = {
  conserve: {
    label: "Conserve",
    badge: "bg-earth-100 text-earth-700",
    icon: Archive,
  },
  multiply: {
    label: "Multiply",
    badge: "bg-primary-100 text-primary-700",
    icon: Sprout,
  },
  prioritize: {
    label: "Prioritize",
    badge: "bg-slate-100 text-slate-700",
    icon: FlaskConical,
  },
};

const ACTION_COLORS: Record<ConservationAction, string> = {
  conserve: "#a16e2d",
  multiply: "#059669",
  prioritize: "#64748b",
};

const STRESS_LABEL: Record<string, string> = {
  drought: "Drought",
  flood: "Flood",
  salinity: "Salinity",
  heat: "Heat",
  cold: "Cold",
};

const STRESS_COLORS: Record<string, string> = {
  drought: "#ef4444",
  flood: "#3b82f6",
  salinity: "#06b6d4",
  heat: "#f97316",
  cold: "#a855f7",
};

const CONFIDENCE_META: Record<string, { label: string; color: string }> = {
  high: { label: "High confidence", color: "#059669" },
  medium: { label: "Medium confidence", color: "#fbbf24" },
  low: { label: "Low confidence", color: "#f97316" },
  unspecified: { label: "Unspecified", color: "#d1d5db" },
};

const CONFIDENCE_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };

const TOOLTIP_STYLE = {
  borderRadius: "12px",
  border: "1px solid #e5e7eb",
  boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
  fontSize: 12,
};

type QueueSort = "score" | "tolerance" | "confidence";

interface CoveragePoint {
  state: string;
  varieties: number;
  banks: number;
  strong: number;
  gap: boolean;
}

function displayCrop(crop: string) {
  const label = crop.charAt(0).toUpperCase() + crop.slice(1);
  return label.length > 16 ? label.slice(0, 15) + "…" : label;
}

function externalSource(reference?: string | null) {
  if (!reference) return null;
  return /^modeled\b/i.test(reference.trim()) ? null : reference;
}

function ActionBadge({ action }: { action: ConservationAction }) {
  const meta = ACTION_META[action];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
    >
      <Icon size={11} />
      {meta.label}
    </span>
  );
}

function CoverageTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: CoveragePoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 text-xs shadow-lg">
      <p className="font-semibold text-gray-900">{row.state}</p>
      <p className="mt-1 text-gray-600">
        {row.varieties.toLocaleString()} varieties · {row.banks} banks ·{" "}
        {row.strong.toLocaleString()} with strong tolerance
      </p>
      <p className={row.gap ? "mt-1 text-amber-700" : "mt-1 text-primary-700"}>
        {row.gap
          ? "No registered institution in this state"
          : "Registered institution present"}
      </p>
      <p className="mt-1 text-gray-400">Click to open the gap analysis</p>
    </div>
  );
}

export default function SeedBanksPage() {
  const router = useRouter();
  const queueRef = useRef<HTMLDivElement | null>(null);
  const directoryRef = useRef<HTMLDivElement | null>(null);

  const [banks, setBanks] = useState<SeedBank[]>([]);
  const [bankError, setBankError] = useState(false);
  const [report, setReport] = useState<ConservationPriorityResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<ConservationAction | "all">("all");
  const [cropFilter, setCropFilter] = useState<string | null>(null);
  const [tabItems, setTabItems] = useState<ConservationPriorityItem[] | null>(null);
  const [tabTotal, setTabTotal] = useState<number | null>(null);
  const [tabLoading, setTabLoading] = useState(false);
  const [tabError, setTabError] = useState(false);
  const [sortMode, setSortMode] = useState<QueueSort>("score");
  const [bankQuery, setBankQuery] = useState("");

  useEffect(() => {
    Promise.all([
      fetchConservationPriority({ limit: 60 })
        .then(setReport)
        .catch(() =>
          setError(
            "Conservation priority could not be computed right now. No substitute ranking is shown."
          )
        ),
      fetchSeedBanks()
        .then(setBanks)
        .catch(() => setBankError(true)),
    ]).finally(() => setLoading(false));
  }, []);

  async function loadQueue(next: ConservationAction | "all", crop: string | null) {
    setTab(next);
    setCropFilter(crop);
    setTabError(false);
    if (next === "all" && !crop) {
      setTabItems(null);
      setTabTotal(null);
      return;
    }
    setTabLoading(true);
    try {
      const result = await fetchConservationPriority({
        action: next === "all" ? undefined : next,
        crop_type: crop ?? undefined,
        limit: 60,
      });
      setTabItems(result.priorities);
      setTabTotal(result.total_priorities);
    } catch {
      setTabItems([]);
      setTabTotal(0);
      setTabError(true);
    } finally {
      setTabLoading(false);
    }
  }

  function scrollToQueue() {
    queueRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function filterCrop(crop: string) {
    if (crop === "Other") return;
    loadQueue(tab, crop);
    scrollToQueue();
  }

  function focusState(state: string) {
    setBankQuery(state);
    directoryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const summary = report?.summary;
  const items = tabItems ?? report?.priorities ?? [];
  const total = tabTotal ?? report?.total_priorities ?? 0;

  const sortedItems = useMemo(() => {
    const list = [...items];
    if (sortMode === "tolerance") {
      list.sort(
        (a, b) =>
          (b.max_tolerance ?? 0) - (a.max_tolerance ?? 0) ||
          b.priority_score - a.priority_score
      );
    } else if (sortMode === "confidence") {
      list.sort(
        (a, b) =>
          (CONFIDENCE_RANK[(b.data_confidence || "").toLowerCase()] ?? 0) -
            (CONFIDENCE_RANK[(a.data_confidence || "").toLowerCase()] ?? 0) ||
          b.priority_score - a.priority_score
      );
    } else {
      list.sort((a, b) => b.priority_score - a.priority_score);
    }
    return list;
  }, [items, sortMode]);

  const mixData = useMemo(() => {
    if (!summary) return [];
    return [
      {
        key: "conserve" as const,
        name: "Conserve",
        value: summary.conserve,
        color: ACTION_COLORS.conserve,
      },
      {
        key: "multiply" as const,
        name: "Multiply",
        value: summary.multiply,
        color: ACTION_COLORS.multiply,
      },
      {
        key: "prioritize" as const,
        name: "Prioritize",
        value: summary.prioritize,
        color: ACTION_COLORS.prioritize,
      },
      {
        key: "unsupported" as const,
        name: "Insufficient data",
        value: summary.unsupported,
        color: "#d1d5db",
      },
    ];
  }, [summary]);

  const stressData = useMemo(
    () =>
      (report?.insights.strongest_stress ?? []).map((row) => ({
        stress: row.stress,
        label: STRESS_LABEL[row.stress] || displayCrop(row.stress),
        varieties: row.varieties,
        color: STRESS_COLORS[row.stress] || "#6b7280",
      })),
    [report]
  );

  const coverageChart = useMemo<CoveragePoint[]>(() => {
    const rows = report?.state_coverage ?? [];
    const toPoint = (row: (typeof rows)[number]): CoveragePoint => ({
      state: row.state,
      varieties: row.catalogue_varieties,
      banks: row.seed_banks,
      strong: row.strong_tolerance_varieties,
      gap: row.coverage_gap,
    });
    const gaps = rows
      .filter((row) => row.coverage_gap)
      .sort((a, b) => b.catalogue_varieties - a.catalogue_varieties);
    const covered = rows
      .filter((row) => !row.coverage_gap)
      .sort((a, b) => b.catalogue_varieties - a.catalogue_varieties)
      .slice(0, 9);
    return [...gaps, ...covered].slice(0, 12).map(toPoint);
  }, [report]);

  const cropChart = useMemo(
    () =>
      (report?.insights.action_by_crop ?? []).map((row) => ({
        crop: row.crop,
        label: displayCrop(row.crop),
        conserve: row.conserve,
        multiply: row.multiply,
        prioritize: row.prioritize,
      })),
    [report]
  );

  const scoreBands = report?.insights.score_bands ?? [];
  const confidenceMix = report?.insights.confidence_mix ?? {};
  const confidenceTotal = Object.values(confidenceMix).reduce(
    (sum, value) => sum + value,
    0
  );

  const filteredBanks = useMemo(() => {
    const needle = bankQuery.trim().toLowerCase();
    const list = needle
      ? banks.filter((bank) =>
          [bank.name, bank.organization, bank.state, bank.district]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(needle))
        )
      : banks;
    return [...list].sort(
      (a, b) => (b.varieties_count || 0) - (a.varieties_count || 0)
    );
  }, [banks, bankQuery]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="section-title">
            Seed Bank <span className="gradient-text">Intelligence</span>
          </h1>
          <p className="section-subtitle">
            Which varieties should be conserved, multiplied, or prioritized. The
            queue and every chart are computed from recorded stress tolerances,
            origin states and the registered institution network — nothing is
            inferred beyond those fields.
          </p>
        </div>
        <Link
          href="/map"
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Open climate map <ArrowRight size={16} />
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5"
        >
          <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-amber-500" />
          <div>
            <h3 className="font-semibold text-amber-900">
              Conservation queue unavailable
            </h3>
            <p className="mt-1 text-sm text-amber-800">{error}</p>
          </div>
        </div>
      ) : loading || !summary ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-gray-200" />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-80 animate-pulse rounded-2xl bg-gray-200" />
            <div className="h-80 animate-pulse rounded-2xl bg-gray-200" />
          </div>
          <div className="h-[380px] animate-pulse rounded-2xl bg-gray-200" />
        </div>
      ) : (
        <div className="animate-slide-up space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-gray-400">
                <Warehouse size={14} />
                <span className="text-xs font-medium uppercase tracking-wider">
                  Seed banks
                </span>
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-gray-900">
                {summary.total_seed_banks.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {summary.states_with_seed_bank} states with a registered
                institution
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-gray-400">
                <Archive size={14} />
                <span className="text-xs font-medium uppercase tracking-wider">
                  To conserve
                </span>
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-gray-900">
                {summary.conserve.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Strong adaptation, no bank in the origin state
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-gray-400">
                <Sprout size={14} />
                <span className="text-xs font-medium uppercase tracking-wider">
                  To multiply
                </span>
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-gray-900">
                {summary.multiply.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Strong adaptation with a bank in the origin state
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-gray-400">
                <FlaskConical size={14} />
                <span className="text-xs font-medium uppercase tracking-wider">
                  To prioritize
                </span>
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-gray-900">
                {summary.prioritize.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Needs stronger evidence or a confirmed origin
              </p>
            </div>
          </div>

          {/* Interactive insight charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Conservation mix
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Click a slice or a legend row to filter the queue below.
              </p>
              <div
                role="img"
                aria-label={`Conservation mix across ${summary.total_varieties.toLocaleString()} varieties: ${summary.conserve.toLocaleString()} to conserve, ${summary.multiply.toLocaleString()} to multiply, ${summary.prioritize.toLocaleString()} to prioritize, ${summary.unsupported.toLocaleString()} with insufficient data.`}
                className="relative mt-2 h-64"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={mixData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={95}
                      paddingAngle={2}
                      onClick={(entry: { key?: ConservationAction; payload?: { key?: ConservationAction } }) => {
                        const key = entry?.key ?? entry?.payload?.key;
                        if (
                          key === "conserve" ||
                          key === "multiply" ||
                          key === "prioritize"
                        ) {
                          loadQueue(key, cropFilter);
                          scrollToQueue();
                        }
                      }}
                    >
                      {mixData.map((row) => (
                        <Cell key={row.key} fill={row.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-bold text-gray-900">
                    {summary.total_varieties.toLocaleString()}
                  </span>
                  <span className="text-xs text-gray-500">varieties assessed</span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {mixData.map((row) =>
                  row.key === "unsupported" ? (
                    <div
                      key={row.key}
                      className="flex items-center gap-2 rounded-lg bg-gray-50 px-2.5 py-1.5"
                      title="No tolerance and no origin state recorded; no action can be assigned"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="text-xs text-gray-600">{row.name}</span>
                      <span className="ml-auto text-xs font-bold text-gray-800">
                        {row.value.toLocaleString()}
                      </span>
                    </div>
                  ) : (
                    <button
                      key={row.key}
                      onClick={() => {
                        loadQueue(row.key as ConservationAction, cropFilter);
                        scrollToQueue();
                      }}
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-gray-100 ${
                        tab === row.key ? "bg-primary-50" : "bg-gray-50"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="text-xs text-gray-600">{row.name}</span>
                      <span className="ml-auto text-xs font-bold text-gray-800">
                        {row.value.toLocaleString()}
                      </span>
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Strongest documented stress
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                The stress each variety is most strongly documented against, by
                its highest recorded tolerance.
              </p>
              <div
                role="img"
                aria-label={`Bar chart of the strongest documented stress per variety: ${stressData
                  .map((row) => `${row.label} ${row.varieties.toLocaleString()}`)
                  .join(", ")}.`}
                className="mt-4 h-64"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stressData} layout="vertical">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#f3f4f6"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#9ca3af" }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={80}
                      tick={{ fontSize: 12, fill: "#374151" }}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="varieties" radius={[0, 6, 6, 0]}>
                      {stressData.map((row) => (
                        <Cell key={row.stress} fill={row.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-xs text-gray-400">
                Varieties with no documented tolerance are excluded from this
                chart; they stay visible in the queue as prioritize items.
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Varieties by origin state
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Coverage-gap states are pinned to the top, followed by the
                largest origin states. Amber states have no registered
                institution.
              </p>
              <div
                role="img"
                aria-label={`Bar chart of varieties by origin state: ${coverageChart
                  .map(
                    (row) =>
                      `${row.state} ${row.varieties.toLocaleString()} varieties${
                        row.gap ? " (coverage gap)" : ""
                      }`
                  )
                  .join("; ")}.`}
                className="mt-4 h-80"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageChart} layout="vertical">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#f3f4f6"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#9ca3af" }}
                    />
                    <YAxis
                      type="category"
                      dataKey="state"
                      width={120}
                      interval={0}
                      tick={{ fontSize: 11, fill: "#374151" }}
                      tickFormatter={(value: string) =>
                        value.length > 16 ? value.slice(0, 15) + "…" : value
                      }
                    />
                    <Tooltip content={<CoverageTooltip />} />
                    <Bar
                      dataKey="varieties"
                      radius={[0, 6, 6, 0]}
                      className="cursor-pointer"
                      onClick={(entry: unknown) => {
                        const row = entry as {
                          state?: string;
                          payload?: { state?: string };
                        };
                        const state = row?.state ?? row?.payload?.state;
                        if (state) {
                          router.push(
                            `/gaps?state=${encodeURIComponent(state)}`
                          );
                        }
                      }}
                    >
                      {coverageChart.map((row) => (
                        <Cell
                          key={row.state}
                          fill={row.gap ? "#f59e0b" : "#10b981"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Institution registered
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Coverage gap
                </span>
                <span className="text-gray-400">
                  Click a bar to open its gap analysis.
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Conservation actions by crop
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Where the queue sits across the eight largest crops. Click a bar to
                filter the queue by that crop.
              </p>
              <div
                role="img"
                aria-label={`Stacked bar chart of conservation actions by crop: ${cropChart
                  .map(
                    (row) =>
                      `${row.label} ${(
                        row.conserve +
                        row.multiply +
                        row.prioritize
                      ).toLocaleString()}`
                  )
                  .join(", ")}.`}
                className="mt-4 h-80"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cropChart} layout="vertical" barSize={16}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#f3f4f6"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#9ca3af" }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={100}
                      tick={{ fontSize: 11, fill: "#374151" }}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="conserve"
                      stackId="a"
                      name="Conserve"
                      fill={ACTION_COLORS.conserve}
                      className="cursor-pointer"
                      onClick={(entry: { crop?: string; payload?: { crop?: string } }) => {
                        const crop = entry?.crop ?? entry?.payload?.crop;
                        if (crop) filterCrop(crop);
                      }}
                    />
                    <Bar
                      dataKey="multiply"
                      stackId="a"
                      name="Multiply"
                      fill={ACTION_COLORS.multiply}
                      className="cursor-pointer"
                      onClick={(entry: { crop?: string; payload?: { crop?: string } }) => {
                        const crop = entry?.crop ?? entry?.payload?.crop;
                        if (crop) filterCrop(crop);
                      }}
                    />
                    <Bar
                      dataKey="prioritize"
                      stackId="a"
                      name="Prioritize"
                      fill={ACTION_COLORS.prioritize}
                      radius={[0, 4, 4, 0]}
                      className="cursor-pointer"
                      onClick={(entry: { crop?: string; payload?: { crop?: string } }) => {
                        const crop = entry?.crop ?? entry?.payload?.crop;
                        if (crop) filterCrop(crop);
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                {(
                  [
                    ["conserve", "Conserve"],
                    ["multiply", "Multiply"],
                    ["prioritize", "Prioritize"],
                  ] as const
                ).map(([key, label]) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ACTION_COLORS[key] }}
                    />
                    {label}
                  </span>
                ))}
                <span className="text-gray-400">Smallest crops grouped as Other.</span>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Priority score distribution
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                How the {summary.conserve + summary.multiply + summary.prioritize}{" "}
                classified varieties spread across score bands.
              </p>
              <div
                role="img"
                aria-label={`Stacked bar chart of priority score distribution: ${scoreBands
                  .map(
                    (row) =>
                      `${row.band} ${(
                        row.conserve +
                        row.multiply +
                        row.prioritize
                      ).toLocaleString()}`
                  )
                  .join(", ")}.`}
                className="mt-4 h-64"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreBands}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                    <XAxis
                      dataKey="band"
                      tick={{ fontSize: 12, fill: "#6b7280" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: "#9ca3af" }}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="conserve"
                      stackId="a"
                      name="Conserve"
                      fill={ACTION_COLORS.conserve}
                    />
                    <Bar
                      dataKey="multiply"
                      stackId="a"
                      name="Multiply"
                      fill={ACTION_COLORS.multiply}
                    />
                    <Bar
                      dataKey="prioritize"
                      stackId="a"
                      name="Prioritize"
                      fill={ACTION_COLORS.prioritize}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                {(
                  [
                    ["conserve", "Conserve"],
                    ["multiply", "Multiply"],
                    ["prioritize", "Prioritize"],
                  ] as const
                ).map(([key, label]) => (
                  <span key={key} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ACTION_COLORS[key] }}
                    />
                    {label}
                  </span>
                ))}
                <span className="text-gray-400">
                  Score = up to 50 adaptation + 30 coverage gap + up to 20
                  confidence.
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                Evidence confidence
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Recorded confidence across every classification.
              </p>
              <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-gray-100">
                {(["high", "medium", "low", "unspecified"] as const).map((key) => {
                  const value = confidenceMix[key] ?? 0;
                  if (!value || !confidenceTotal) return null;
                  return (
                    <div
                      key={key}
                      style={{
                        width: `${(value / confidenceTotal) * 100}%`,
                        backgroundColor: CONFIDENCE_META[key].color,
                      }}
                      title={`${CONFIDENCE_META[key].label}: ${value.toLocaleString()}`}
                    />
                  );
                })}
              </div>
              <ul className="mt-4 space-y-1.5">
                {(["high", "medium", "low", "unspecified"] as const).map((key) => {
                  const value = confidenceMix[key] ?? 0;
                  return (
                    <li key={key}>
                      <button
                        onClick={() => {
                          setSortMode("confidence");
                          scrollToQueue();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-gray-50"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: CONFIDENCE_META[key].color }}
                        />
                        <span className="text-xs text-gray-600">
                          {CONFIDENCE_META[key].label}
                        </span>
                        <span className="ml-auto text-xs font-bold text-gray-800">
                          {value.toLocaleString()}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-gray-400">
                Click a row to sort the queue by confidence.
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-gray-900">
                <Warehouse size={18} className="text-earth-600" />
                Registered institutions
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {banks.length.toLocaleString()} institutions mapped across{" "}
                {summary.states_with_seed_bank} states.{" "}
                {report.insights.coverage_gap_states} states hold catalogue
                varieties without a registered institution.
              </p>
              {bankError ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Institution locations could not be loaded, so no map is drawn.
                </div>
              ) : (
                <div className="mt-4">
                  <SeedBankMap
                    seedBanks={banks}
                    center={[22.5, 82.5]}
                    zoom={5}
                    height="380px"
                    showLegend={false}
                  />
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-gray-900">
                How the queue is built
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-gray-600">
                <li className="flex gap-2">
                  <Archive size={16} className="mt-0.5 flex-shrink-0 text-earth-600" />
                  <span>
                    <strong className="text-gray-900">Conserve</strong> — a
                    documented tolerance of {summary.strong_tolerance_threshold}/5
                    or higher on any stress, and no registered institution in
                    the origin state.
                  </span>
                </li>
                <li className="flex gap-2">
                  <Sprout size={16} className="mt-0.5 flex-shrink-0 text-primary-600" />
                  <span>
                    <strong className="text-gray-900">Multiply</strong> — the
                    same adaptation, with at least one registered institution in
                    the origin state.
                  </span>
                </li>
                <li className="flex gap-2">
                  <FlaskConical size={16} className="mt-0.5 flex-shrink-0 text-slate-500" />
                  <span>
                    <strong className="text-gray-900">Prioritize</strong> —
                    tolerance below the threshold, no documented tolerance, or a
                    missing origin state.
                  </span>
                </li>
              </ul>
              <p className="mt-4 rounded-xl bg-gray-50 p-3 text-xs text-gray-500">
                Score = up to 50 for documented adaptation + 30 for a state
                coverage gap + up to 20 for data confidence.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold text-gray-900">
              State coverage
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Registered institutions against catalogue varieties by origin
              state. Click a row to filter the institution directory below.
            </p>
            <div className="mt-4 max-h-[420px] overflow-y-auto rounded-xl border border-gray-100">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">State</th>
                    <th className="px-4 py-2 font-semibold">Banks</th>
                    <th className="px-4 py-2 font-semibold">Varieties</th>
                    <th className="px-4 py-2 font-semibold">Strong tolerance</th>
                    <th className="px-4 py-2 font-semibold">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {report.state_coverage.map((row) => (
                    <tr
                      key={row.state}
                      onClick={() => focusState(row.state)}
                      className="cursor-pointer hover:bg-gray-50"
                    >
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            focusState(row.state);
                          }}
                          className="font-medium text-gray-800 underline-offset-2 hover:text-primary-700 hover:underline"
                          title="Filter the institution directory by this state"
                        >
                          {row.state}
                        </button>
                      </td>
                      <td className="px-4 py-2 text-gray-600" title={row.bank_names.join(", ")}>
                        {row.seed_banks}
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        {row.catalogue_varieties.toLocaleString()}
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        {row.strong_tolerance_varieties.toLocaleString()}
                      </td>
                      <td className="px-4 py-2">
                        {row.coverage_gap ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            Gap
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-primary-100 px-2 py-0.5 text-xs font-semibold text-primary-700">
                            Covered
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div
            ref={queueRef}
            className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-gray-900">
                  Conservation queue
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Ranked by documented adaptation, state coverage and confidence.
                  Showing {sortedItems.length} of {total.toLocaleString()}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cropFilter && (
                  <button
                    onClick={() => loadQueue(tab, null)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100"
                    title="Clear the crop filter"
                  >
                    Crop: {displayCrop(cropFilter)} <span aria-hidden>×</span>
                  </button>
                )}
                <select
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as QueueSort)}
                  className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-200"
                  aria-label="Sort the conservation queue"
                >
                  <option value="score">Sort: priority score</option>
                  <option value="tolerance">Sort: strongest tolerance</option>
                  <option value="confidence">Sort: data confidence</option>
                </select>
                {(
                  [
                    ["all", "All", summary.conserve + summary.multiply + summary.prioritize],
                    ["conserve", "Conserve", summary.conserve],
                    ["multiply", "Multiply", summary.multiply],
                    ["prioritize", "Prioritize", summary.prioritize],
                  ] as const
                ).map(([value, label, count]) => (
                  <button
                    key={value}
                    onClick={() => loadQueue(value, cropFilter)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      tab === value
                        ? "border-primary-300 bg-primary-50 text-primary-700"
                        : "border-gray-200 text-gray-600 hover:border-gray-300"
                    }`}
                  >
                    {label}
                    {cropFilter ? "" : ` (${Number(count).toLocaleString()})`}
                  </button>
                ))}
              </div>
            </div>

            {tabError ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                This filter could not be loaded. No substitute rows are shown.
              </div>
            ) : tabLoading ? (
              <div className="mt-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-xl bg-gray-200" />
                ))}
              </div>
            ) : sortedItems.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50 p-6 text-sm text-gray-500">
                No varieties match this filter under the current catalogue.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {sortedItems.map((item) => (
                  <Link
                    key={String(item.variety_id)}
                    href={`/varieties/${item.variety_id}`}
                    className="block rounded-xl border border-gray-100 bg-gray-50 p-4 transition-colors hover:border-primary-200 hover:bg-primary-50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <ActionBadge action={item.action} />
                          <h3 className="truncate text-sm font-semibold text-gray-900">
                            {item.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {[item.crop_type, item.origin_state || "Origin not recorded", item.variety_class]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="flex-shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-gray-700 shadow-sm">
                        {item.priority_score}/100
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {item.max_tolerance != null && (
                        <span className="rounded-full bg-white px-2 py-0.5 font-medium text-gray-600">
                          {STRESS_LABEL[item.max_tolerance_stress || ""] ||
                            item.max_tolerance_stress}{" "}
                          {item.max_tolerance}/5
                        </span>
                      )}
                      <span className="rounded-full bg-white px-2 py-0.5 font-medium text-gray-600">
                        {item.banks_in_state} bank
                        {item.banks_in_state === 1 ? "" : "s"} in state
                      </span>
                      {item.data_confidence && (
                        <span className="rounded-full bg-white px-2 py-0.5 font-medium capitalize text-gray-600">
                          {item.data_confidence} confidence
                        </span>
                      )}
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-gray-600">
                      {item.reasons.slice(0, 2).map((reason) => (
                        <li key={reason} className="flex gap-1.5">
                          <ChevronRight size={12} className="mt-0.5 flex-shrink-0 text-gray-400" />
                          <span className="min-w-0 break-words">{reason}</span>
                        </li>
                      ))}
                    </ul>
                    {externalSource(item.source_reference) && (
                      <p className="mt-2 truncate text-[11px] text-gray-400">
                        Source: {externalSource(item.source_reference)}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div
            ref={directoryRef}
            className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-gray-900">
                  Institution directory
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {filteredBanks.length.toLocaleString()} of {banks.length.toLocaleString()}{" "}
                  registered seed banks.
                </p>
              </div>
              <label className="relative block w-64 max-w-full">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  value={bankQuery}
                  onChange={(event) => setBankQuery(event.target.value)}
                  placeholder="Filter by name, state or district"
                  className="input-field w-full pl-9"
                />
              </label>
            </div>
            <div className="mt-4 max-h-[420px] overflow-y-auto rounded-xl border border-gray-100">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Institution</th>
                    <th className="px-4 py-2 font-semibold">Location</th>
                    <th className="px-4 py-2 font-semibold">Accessions</th>
                    <th className="px-4 py-2 font-semibold">Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredBanks.map((bank) => (
                    <tr key={String(bank.id)} className="hover:bg-gray-50">
                      <td className="px-4 py-2">
                        <p className="font-medium text-gray-800">{bank.name}</p>
                        <p className="text-xs text-gray-500">{bank.organization}</p>
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        {[bank.district, bank.state].filter(Boolean).join(", ")}
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        {(bank.varieties_count || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-2">
                        {bank.website ? (
                          <a
                            href={bank.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                          >
                            Website
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400">Not listed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredBanks.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-500">
                        No institutions match “{bankQuery}”.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="font-display text-lg font-bold text-gray-900">
              Scope and limits
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              {report.notes.map((note) => (
                <li key={note} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 flex-shrink-0 rounded-full bg-gray-400" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}