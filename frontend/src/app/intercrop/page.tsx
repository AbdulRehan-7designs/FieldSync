"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Coins,
  Droplets,
  Info,
  Layers,
  Leaf,
  MapPin,
  Ruler,
  Scissors,
  ShieldAlert,
  Sprout,
  Wheat,
} from "lucide-react";
import { getIntercropPlan } from "@/lib/api";
import type {
  IntercropCrop,
  IntercropPlanOption,
  IntercropPlanResponse,
  IntercropRowLayout,
} from "@/types";
import ClassificationBadge from "@/components/ClassificationBadge";
import DistrictSelect from "@/components/DistrictSelect";

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
  "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Jammu & Kashmir",
];

const SOILS = [
  "Sandy Loam", "Clay Loam", "Black Cotton", "Red Laterite",
  "Alluvial", "Saline Clay", "Loamy", "Sandy",
];
const SEASONS = ["Kharif", "Rabi", "Zaid", "Year-round"];
const STRESS_TYPES = ["drought", "flood", "salinity", "heat", "cold"];

const HECTARES_PER_ACRE = 0.4046856422;
const RATIO_PRESETS = [
  { label: "1:1", share: 50, hint: "Equal strips" },
  { label: "3:2", share: 60, hint: "Balanced" },
  { label: "2:1", share: 67, hint: "Main-focused" },
  { label: "3:1", share: 75, hint: "Dominant main" },
  { label: "4:1", share: 80, hint: "Light companion" },
];

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const AREA_FORMATTER = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});

function hectaresFor(
  area: number,
  unit: string,
  hectaresPerBigha: number
): number {
  if (unit === "acre") return area * HECTARES_PER_ACRE;
  if (unit === "bigha") return area * hectaresPerBigha;
  if (unit === "square_meter") return area / 10000;
  return area;
}

function planKey(plan: IntercropPlanOption): string {
  return `${plan.main_crop}::${plan.companion_crop}::${plan.plan_score}`;
}

function formatArea(value: number): string {
  return `${AREA_FORMATTER.format(value)} ha`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function previewRowCounts(mainSharePct: number): { mainRows: number; companionRows: number } {
  const mainParts = Math.max(1, Math.round(mainSharePct));
  const compParts = Math.max(1, 100 - mainParts);
  const divisor = gcd(mainParts, compParts);
  const m = mainParts / divisor;
  const c = compParts / divisor;
  if (m + c <= 12) return { mainRows: m, companionRows: c };
  const approxMain = Math.max(1, Math.min(9, Math.round(mainSharePct / 10)));
  return { mainRows: approxMain, companionRows: 10 - approxMain };
}

function practiceCategoryMeta(category?: string) {
  switch (category) {
    case "layout":
      return { label: "Field Layout", icon: Layers, tone: "bg-primary-100 text-primary-800" };
    case "sowing":
      return { label: "Sowing Window", icon: Sprout, tone: "bg-leaf-100 text-leaf-800" };
    case "nutrients":
      return { label: "Nutrient Plan", icon: Leaf, tone: "bg-emerald-100 text-emerald-800" };
    case "irrigation":
      return { label: "Water & Stress", icon: Droplets, tone: "bg-sky-100 text-sky-800" };
    case "harvest":
      return { label: "Harvest Order", icon: Scissors, tone: "bg-earth-100 text-earth-800" };
    case "protection":
      return { label: "Pest Scouting", icon: ShieldAlert, tone: "bg-amber-100 text-amber-800" };
    default:
      return { label: "Field Practice", icon: CheckCircle2, tone: "bg-gray-100 text-gray-800" };
  }
}

function RowStripDiagram({
  layout,
  mainCrop,
  companionCrop,
}: {
  layout: IntercropRowLayout;
  mainCrop: string;
  companionCrop: string;
}) {
  const strips = [
    ...Array.from({ length: layout.main_rows }, (_, idx) => ({
      id: `m-${idx}`,
      type: "main" as const,
    })),
    ...Array.from({ length: layout.companion_rows }, (_, idx) => ({
      id: `c-${idx}`,
      type: "companion" as const,
    })),
  ];

  return (
    <div className="rounded-xl border border-primary-200 bg-primary-50/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-800">
            Row-strip pattern ({layout.ratio_label})
          </p>
          <p className="mt-0.5 text-sm text-gray-700 capitalize">
            {layout.description}.
          </p>
        </div>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary-900 shadow-sm">
          {layout.cycle_rows}-row repeating cycle
        </span>
      </div>

      <div
        className="mt-3 grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${strips.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Repeating cycle of ${layout.main_rows} rows of ${mainCrop} and ${layout.companion_rows} rows of ${companionCrop}`}
      >
        {strips.map((strip, idx) => (
          <div
            key={strip.id}
            title={
              strip.type === "main"
                ? `Row ${idx + 1}: ${mainCrop} (Main)`
                : `Row ${idx + 1}: ${companionCrop} (Companion)`
            }
            className={`flex h-9 items-center justify-center rounded-md text-[11px] font-bold ${
              strip.type === "main"
                ? "bg-primary-600 text-white"
                : "bg-earth-400 text-white"
            }`}
          >
            {strip.type === "main" ? "M" : "C"}
          </div>
        ))}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary-600" />
          <strong>M</strong> = {mainCrop} ({layout.main_rows} rows)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-earth-400" />
          <strong>C</strong> = {companionCrop} ({layout.companion_rows} rows)
        </span>
      </div>
    </div>
  );
}

function CropPanel({ crop }: { crop: IntercropCrop }) {
  const cost = crop.cost;
  const isMain = crop.role === "main";
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              isMain ? "bg-primary-100 text-primary-700" : "bg-earth-100 text-earth-700"
            }`}
          >
            <Leaf size={16} aria-hidden="true" />
          </span>
          <div>
            <h4 className="font-semibold text-gray-900">{crop.crop}</h4>
            <p className="text-xs capitalize text-gray-500">{crop.group} group</p>
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            isMain
              ? "bg-primary-50 text-primary-800"
              : "bg-earth-50 text-earth-800"
          }`}
        >
          {isMain ? "Main crop" : "Companion"} · {crop.share_pct}% ·{" "}
          {formatArea(crop.area_hectares)}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
        <p>
          Regional crop fit{" "}
          <span className="block text-sm font-semibold text-gray-900">
            {crop.fit_score} / 100
          </span>
        </p>
        <p>
          Water demand{" "}
          <span className="block text-sm font-semibold text-gray-900">
            {crop.water_requirement || "Not recorded"}
          </span>
        </p>
        <p>
          Median maturity{" "}
          <span className="block text-sm font-semibold text-gray-900">
            {crop.maturity_days ? `${crop.maturity_days} days` : "Not recorded"}
          </span>
        </p>
        <p>
          Seasons{" "}
          <span className="block text-sm font-semibold text-gray-900">
            {crop.seasons?.length ? crop.seasons.join(", ") : "Not recorded"}
          </span>
        </p>
      </div>

      <div className="mt-3 rounded-xl bg-primary-50/70 p-3.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary-900">
          Estimated cultivation cost
        </p>
        {cost.available && cost.estimated_cost_inr != null ? (
          <>
            <p className="mt-1 text-lg font-bold text-primary-950">
              {INR_FORMATTER.format(cost.estimated_cost_inr)}
            </p>
            <p className="mt-1 text-xs leading-5 text-primary-900">
              {INR_FORMATTER.format(cost.cost_per_hectare_inr ?? 0)} / ha ·{" "}
              {cost.cost_basis} · {cost.data_year}
            </p>
            <a
              href={cost.source_url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-xs font-medium text-primary-800 underline"
            >
              Source: {cost.source_name}
            </a>
          </>
        ) : (
          <p className="mt-1 text-xs leading-5 text-amber-900">
            {cost.unavailable_reason ||
              "No matching state/crop C2 estimate is available."}
          </p>
        )}
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Traditional varieties ({crop.varieties.length})
        </p>
        <ul className="space-y-2.5">
          {crop.varieties.map((variety) => (
            <li
              key={String(variety.variety_id ?? variety.name)}
              className="rounded-xl border border-gray-100 bg-gray-50 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-gray-900">{variety.name}</p>
                <ClassificationBadge varietyClass={variety.variety_class ?? null} />
              </div>
              <p className="mt-1 text-xs text-gray-600">
                Suitability {Math.round(variety.suitability_score)}/100
                {variety.data_confidence
                  ? ` · ${variety.data_confidence} confidence`
                  : ""}
              </p>
              {variety.match_reasoning && (
                <p className="mt-1.5 text-xs leading-5 text-gray-600">
                  {variety.match_reasoning}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export default function IntercropPlannerPage() {
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [soilType, setSoilType] = useState("");
  const [season, setSeason] = useState("");
  const [stressType, setStressType] = useState("");
  const [area, setArea] = useState("2");
  const [unit, setUnit] = useState("acre");
  const [hectaresPerBigha, setHectaresPerBigha] = useState("");
  const [mainSharePct, setMainSharePct] = useState(60);
  const [plan, setPlan] = useState<IntercropPlanResponse | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [expandedPractices, setExpandedPractices] = useState<Record<string, boolean>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mixSectionRef = useRef<HTMLDivElement>(null);
  const practicesSectionRef = useRef<HTMLDivElement>(null);

  const areaNumber = Number(area);
  const bighaSize = Number(hectaresPerBigha);
  const areaHectares = hectaresFor(areaNumber, unit, bighaSize);
  const bighaSizeValid =
    unit !== "bigha" || (Number.isFinite(bighaSize) && bighaSize > 0);
  const landStepValid =
    Number.isFinite(areaNumber) && areaNumber > 0 && bighaSizeValid;
  const validForm = Boolean(state && district.trim()) && landStepValid;

  const plans = useMemo(() => {
    if (!plan) return [];
    return [plan.recommended, ...plan.alternatives].filter(
      (item): item is IntercropPlanOption => Boolean(item)
    );
  }, [plan]);

  const activePlan =
    plans.find((item) => planKey(item) === activeKey) ?? plans[0] ?? null;
  const companionShare = 100 - mainSharePct;
  const previewRows = previewRowCounts(mainSharePct);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validForm) return;

    setLoading(true);
    setErrorMessage(null);
    setPlan(null);
    setActiveKey(null);
    try {
      const response = await getIntercropPlan({
        state,
        district: district.trim(),
        stress_type: stressType || undefined,
        soil_type: soilType || undefined,
        season: season || undefined,
        total_area_hectares: areaHectares,
        main_share_pct: mainSharePct,
      });
      setPlan(response);
      const first = response.recommended ?? response.alternatives[0];
      setActiveKey(first ? planKey(first) : null);
      if (first?.practices?.length) {
        setExpandedPractices({ [first.practices[0].title]: true });
      } else {
        setExpandedPractices({});
      }
      setTimeout(() => {
        mixSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not build an intercrop plan for this location."
      );
    } finally {
      setLoading(false);
    }
  }

  function selectPlan(option: IntercropPlanOption) {
    setActiveKey(planKey(option));
    if (option.practices?.length) {
      setExpandedPractices({ [option.practices[0].title]: true });
    } else {
      setExpandedPractices({});
    }
    mixSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function togglePractice(title: string) {
    setExpandedPractices((prev) => ({ ...prev, [title]: !prev[title] }));
  }

  function setAllPractices(open: boolean) {
    if (!activePlan) return;
    const next: Record<string, boolean> = {};
    for (const practice of activePlan.practices) {
      next[practice.title] = open;
    }
    setExpandedPractices(next);
  }

  const region = plan?.region ?? {};
  const regionLabel =
    String(region.district || "").trim() ||
    String(region.name || "").trim() ||
    district ||
    state;
  const regionStress = String(region.primary_stress || "").trim();

  const hasResult = Boolean(plan && plan.status === "ok" && activePlan);

  const workflowSteps = [
    {
      step: 1,
      title: "Specify land ratio",
      subtitle: `${mainSharePct}:${companionShare} split`,
      done: landStepValid,
      active: !landStepValid,
    },
    {
      step: 2,
      title: "Select region",
      subtitle: district && state ? `${district}, ${state}` : "State & district",
      done: Boolean(state && district.trim()),
      active: landStepValid && !hasResult,
    },
    {
      step: 3,
      title: "Traditional mix & cost",
      subtitle: activePlan
        ? `${activePlan.main_crop} + ${activePlan.companion_crop}`
        : "Regional varieties & C2 cost",
      done: hasResult,
      active: hasResult,
      onClick: hasResult
        ? () => mixSectionRef.current?.scrollIntoView({ behavior: "smooth" })
        : undefined,
    },
    {
      step: 4,
      title: "Best-practice methods",
      subtitle: activePlan
        ? `${activePlan.practices.length} field practices`
        : "Layout, sowing & harvest",
      done: hasResult,
      active: false,
      onClick: hasResult
        ? () => practicesSectionRef.current?.scrollIntoView({ behavior: "smooth" })
        : undefined,
    },
  ];

  return (
    <main className="min-h-screen bg-gray-50">
      <section className="hero-section text-white">
        <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 text-primary-200">
            <Wheat size={22} aria-hidden="true" />
            <span className="text-sm font-semibold uppercase tracking-[0.18em]">
              Traditional mixcrop planning
            </span>
          </div>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Intercrop variety planner
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-primary-100">
            Set your land ratio and block size, match traditional varieties to
            your region&apos;s stress profile, review C2 cultivation costs, and
            follow tailored field practices.
          </p>

          <ol className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {workflowSteps.map((item) => (
              <li key={item.step}>
                <button
                  type="button"
                  disabled={!item.onClick}
                  onClick={item.onClick}
                  className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                    item.done
                      ? "border-primary-300/40 bg-white/15 text-white"
                      : item.active
                        ? "border-white/50 bg-white/10 text-white"
                        : "border-white/15 bg-white/5 text-primary-100/80"
                  } ${item.onClick ? "cursor-pointer hover:bg-white/20" : "cursor-default"}`}
                >
                  <span
                    className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      item.done
                        ? "bg-primary-400 text-primary-950"
                        : "bg-white/20 text-white"
                    }`}
                  >
                    {item.step}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide">
                      {item.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-primary-100">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-8">
        <div className="space-y-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Step 1: Land Ratio & Field Size */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">
                      Specify land ratio &amp; field size
                    </h2>
                    <p className="text-xs text-gray-500">
                      Choose how to split your block between the main and companion crop.
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-primary-50 px-3 py-1 text-sm font-bold text-primary-900">
                  {mainSharePct}% : {companionShare}%
                </span>
              </div>

              <div className="mt-5 grid gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-primary-200 bg-primary-50/40 p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
                      <Layers size={16} className="text-primary-700" aria-hidden="true" />
                      Main : Companion ratio
                    </span>
                    <span className="text-xs text-gray-600">
                      {previewRows.mainRows}:{previewRows.companionRows} row strip
                    </span>
                  </div>

                  <input
                    type="range"
                    min={50}
                    max={90}
                    step={1}
                    value={mainSharePct}
                    onChange={(event) => setMainSharePct(Number(event.target.value))}
                    aria-label="Main crop share of the land"
                    className="mt-4 w-full accent-primary-700"
                  />

                  <div className="mt-3 flex flex-wrap gap-2">
                    {RATIO_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setMainSharePct(preset.share)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          mainSharePct === preset.share
                            ? "border-primary-700 bg-primary-700 text-white"
                            : "border-gray-300 bg-white text-gray-700 hover:border-primary-400"
                        }`}
                        title={preset.hint}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4">
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-gray-200">
                      <div
                        className="bg-primary-600 transition-all"
                        style={{ width: `${mainSharePct}%` }}
                      />
                      <div
                        className="bg-earth-400 transition-all"
                        style={{ width: `${companionShare}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-gray-600">
                      Higher-ranked regional crop gets the{" "}
                      <strong>{mainSharePct}%</strong> main share; companion gets{" "}
                      <strong>{companionShare}%</strong>.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
                    <Ruler size={16} className="text-primary-700" aria-hidden="true" />
                    Total land area
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Field size
                      <input
                        required
                        type="number"
                        min="0.0001"
                        step="any"
                        value={area}
                        onChange={(event) => setArea(event.target.value)}
                        placeholder="e.g. 2"
                        className="mt-1.5 w-full rounded-xl border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                      />
                    </label>
                    <label className="block text-sm font-medium text-gray-700">
                      Unit
                      <select
                        value={unit}
                        onChange={(event) => setUnit(event.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                      >
                        <option value="acre">Acres</option>
                        <option value="hectare">Hectares</option>
                        <option value="square_meter">Square metres</option>
                        <option value="bigha">Bigha (local size)</option>
                      </select>
                    </label>
                    {unit === "bigha" && (
                      <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                        One local bigha in hectares
                        <input
                          required
                          type="number"
                          min="0.0001"
                          step="any"
                          value={hectaresPerBigha}
                          onChange={(event) => setHectaresPerBigha(event.target.value)}
                          placeholder="e.g. 0.25"
                          className="mt-1.5 w-full rounded-xl border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                        />
                      </label>
                    )}
                  </div>
                  {landStepValid && (
                    <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
                      <span className="font-semibold text-gray-900">
                        Total: {formatArea(areaHectares)}
                      </span>{" "}
                      · Main:{" "}
                      {formatArea((areaHectares * mainSharePct) / 100)} · Companion:{" "}
                      {formatArea((areaHectares * companionShare) / 100)}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Step 2: Region & Context */}
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
                  2
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Select region &amp; growing context
                  </h2>
                  <p className="text-xs text-gray-500">
                    We rank traditional varieties catalogued for this district&apos;s climate and stress profile.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-gray-700">
                  State
                  <select
                    required
                    value={state}
                    onChange={(event) => {
                      setState(event.target.value);
                      setDistrict("");
                    }}
                    className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">Choose state</option>
                    {STATES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  District
                  <DistrictSelect
                    id="intercrop-district"
                    state={state}
                    required
                    value={district}
                    onChange={setDistrict}
                    allLabel="Choose district"
                    className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  Soil type{" "}
                  <span className="font-normal text-gray-500">(optional)</span>
                  <select
                    value={soilType}
                    onChange={(event) => setSoilType(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">Not specified</option>
                    {SOILS.map((soil) => (
                      <option key={soil} value={soil}>
                        {soil}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  Growing season{" "}
                  <span className="font-normal text-gray-500">(optional)</span>
                  <select
                    value={season}
                    onChange={(event) => setSeason(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">Not specified</option>
                    {SEASONS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                  Primary climate stress focus{" "}
                  <span className="font-normal text-gray-500">
                    (optional — defaults to district profile)
                  </span>
                  <select
                    value={stressType}
                    onChange={(event) => setStressType(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 capitalize focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  >
                    <option value="">Use district&apos;s primary stress</option>
                    {STRESS_TYPES.map((stress) => (
                      <option key={stress} value={stress} className="capitalize">
                        {stress}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {errorMessage}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-gray-500">
                  Only traditional varieties (landraces &amp; farmer varieties) are ranked.
                </p>
                <button
                  type="submit"
                  disabled={!validForm || loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-700 px-6 py-3 font-semibold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:bg-gray-300 sm:w-auto"
                >
                  {loading
                    ? "Planning regional mix..."
                    : "Plan traditional intercrop mix"}
                  {!loading && <ArrowRight size={17} aria-hidden="true" />}
                </button>
              </div>
            </section>
          </form>

          {plan && plan.status === "insufficient_evidence" && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900"
            >
              <p className="font-semibold">No intercrop plan can be supported</p>
              <p className="mt-1 leading-6">
                {plan.abstain_reason ||
                  "The catalogue did not provide enough evidence for a crop mix at this location."}
              </p>
            </div>
          )}

          {plan && plan.status === "ok" && activePlan && (
            <div ref={mixSectionRef} aria-live="polite" className="space-y-6">
              {/* Mix Switcher when alternatives exist */}
              {plans.length > 1 && (
                <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Ranked traditional mixes for {regionLabel}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {plans.map((item, idx) => {
                      const isSelected = planKey(item) === planKey(activePlan);
                      return (
                        <button
                          key={planKey(item)}
                          type="button"
                          onClick={() => selectPlan(item)}
                          className={`rounded-xl border p-3.5 text-left transition-colors ${
                            isSelected
                              ? "border-primary-600 bg-primary-50/70 ring-1 ring-primary-600"
                              : "border-gray-200 bg-white hover:border-primary-300 hover:bg-primary-50/30"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-primary-700">
                              {idx === 0 ? "Best match" : `Option ${idx + 1}`}
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-primary-900 shadow-sm">
                              {item.plan_score}
                            </span>
                          </div>
                          <p className="mt-1 font-semibold text-gray-900">
                            {item.main_crop} + {item.companion_crop}
                          </p>
                          <p className="mt-1 text-xs text-gray-600">
                            {item.total_estimated_cost_inr != null
                              ? `${INR_FORMATTER.format(item.total_estimated_cost_inr)}${
                                  item.cost_complete ? "" : " (partial)"
                                }`
                              : "Cost unavailable"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 3: Regional Mix & Estimated Cost */}
              <section className="rounded-2xl border border-primary-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
                      3
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary-800">
                        Recommended mix · {regionLabel}
                        {regionStress ? ` · ${regionStress} stress` : ""}
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-gray-900">
                        {activePlan.main_crop} + {activePlan.companion_crop}
                      </h2>
                      <p className="mt-1 text-sm text-gray-600">
                        {activePlan.main_share_pct}:{activePlan.companion_share_pct} land
                        ratio · {activePlan.compatibility.label}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-primary-100 bg-primary-50 px-4 py-2 text-right">
                    <p className="text-xs text-primary-800">Mix index</p>
                    <p className="text-xl font-bold text-primary-950">
                      {activePlan.plan_score}
                    </p>
                  </div>
                </div>

                {/* Estimated Cost Summary */}
                <div className="mt-5 grid gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      <Coins size={14} className="text-primary-700" aria-hidden="true" />
                      {activePlan.cost_complete
                        ? "Estimated total cost"
                        : "Partial estimated cost"}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-gray-900">
                      {activePlan.total_estimated_cost_inr != null
                        ? INR_FORMATTER.format(activePlan.total_estimated_cost_inr)
                        : "Unavailable"}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      For {formatArea(plan.land.total_hectares)} total block
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Blended cost / ha
                    </p>
                    <p className="mt-1 text-xl font-bold text-gray-900">
                      {activePlan.blended_cost_per_hectare_inr != null
                        ? INR_FORMATTER.format(activePlan.blended_cost_per_hectare_inr)
                        : "—"}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      2021-22 C2 state benchmark
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Compatibility note
                    </p>
                    <p className="mt-1 text-xs leading-5 text-gray-700">
                      {activePlan.compatibility.rationale}
                    </p>
                  </div>
                </div>

                {!activePlan.cost_complete && (
                  <p className="mt-3 text-xs leading-5 text-amber-800">
                    One crop has no 2021-22 C2 cost record for this state, so the
                    total covers only the crop with an available estimate.
                  </p>
                )}

                <div className="mt-4">
                  <div
                    className="flex h-3 overflow-hidden rounded-full bg-gray-200"
                    role="img"
                    aria-label={`${activePlan.main_crop} ${activePlan.main_share_pct} percent, ${activePlan.companion_crop} ${activePlan.companion_share_pct} percent`}
                  >
                    <div
                      className="bg-primary-600"
                      style={{ width: `${activePlan.main_share_pct}%` }}
                    />
                    <div
                      className="bg-earth-400"
                      style={{ width: `${activePlan.companion_share_pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-gray-600">
                    <span>
                      Main · {activePlan.crops[0].crop}:{" "}
                      <strong>{formatArea(activePlan.crops[0].area_hectares)}</strong>
                    </span>
                    <span>
                      Companion · {activePlan.crops[1].crop}:{" "}
                      <strong>{formatArea(activePlan.crops[1].area_hectares)}</strong>
                    </span>
                  </div>
                </div>
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                {activePlan.crops.map((crop) => (
                  <CropPanel key={crop.crop} crop={crop} />
                ))}
              </div>

              {/* Step 4: Best-Practice Methods */}
              <section
                ref={practicesSectionRef}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
                      4
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">
                        Best-practice methods for {activePlan.main_crop} +{" "}
                        {activePlan.companion_crop}
                      </h3>
                      <p className="text-xs text-gray-500">
                        Click any cultivation method below to expand its crop-specific field steps.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAllPractices(true)}
                      className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                    >
                      Expand all
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllPractices(false)}
                      className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                    >
                      Collapse all
                    </button>
                  </div>
                </div>

                {activePlan.row_layout && (
                  <div className="mt-4">
                    <RowStripDiagram
                      layout={activePlan.row_layout}
                      mainCrop={activePlan.main_crop}
                      companionCrop={activePlan.companion_crop}
                    />
                  </div>
                )}

                <ol className="mt-5 space-y-3">
                  {activePlan.practices.map((practice, index) => {
                    const meta = practiceCategoryMeta(practice.category);
                    const Icon = meta.icon;
                    const isExpanded = Boolean(expandedPractices[practice.title]);
                    const steps = practice.steps ?? [];
                    return (
                      <li
                        key={practice.title}
                        className={`rounded-xl border transition-colors ${
                          isExpanded
                            ? "border-primary-300 bg-primary-50/30"
                            : "border-gray-200 bg-gray-50/70 hover:border-primary-200"
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => togglePractice(practice.title)}
                          className="flex w-full items-start justify-between gap-3 p-4 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-gray-400">
                                0{index + 1}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.tone}`}
                              >
                                <Icon size={12} aria-hidden="true" />
                                {meta.label}
                              </span>
                              {practice.applies_to && (
                                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-gray-600 ring-1 ring-gray-200">
                                  {practice.applies_to}
                                </span>
                              )}
                              {steps.length > 0 && (
                                <span className="text-[11px] font-medium text-primary-700">
                                  {steps.length} steps
                                </span>
                              )}
                            </div>
                            <p className="mt-2 text-sm font-semibold text-gray-900">
                              {practice.title}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-gray-600">
                              {practice.detail}
                            </p>
                          </div>
                          <ChevronDown
                            size={18}
                            aria-hidden="true"
                            className={`mt-1 flex-shrink-0 text-gray-500 transition-transform ${
                              isExpanded ? "rotate-180 text-primary-700" : ""
                            }`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="border-t border-primary-100 bg-white px-4 py-4 rounded-b-xl">
                            {steps.length > 0 ? (
                              <ol className="space-y-2.5">
                                {steps.map((step, stepIdx) => (
                                  <li
                                    key={stepIdx}
                                    className="flex items-start gap-2.5 text-xs leading-5 text-gray-700"
                                  >
                                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-800">
                                      {stepIdx + 1}
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <p className="text-xs leading-5 text-gray-600">
                                {practice.detail}
                              </p>
                            )}
                            <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
                              <span>Basis: {practice.basis}</span>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>

              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    size={17}
                    className="mt-0.5 flex-shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-semibold text-amber-950">
                      What this plan does not cover
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm leading-6 text-amber-900">
                      {activePlan.gaps.map((gap) => (
                        <li key={gap}>· {gap}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 shrink-0 text-primary-700" size={19} aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-gray-900">How this plan is built</h2>
                <p className="mt-2 text-sm leading-6 text-gray-600">
                  Every supported crop is scored for the district using its
                  traditional catalogue varieties. Crops that clear the evidence
                  threshold are paired using canopy and nitrogen-fixation rules.
                </p>
                <p className="mt-2 text-sm leading-6 text-gray-600">
                  The mix index combines land-weighted regional fit, the pairing
                  rule, and a small bonus when both crops have a state cost
                  record.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 shrink-0 text-amber-700" size={20} aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-amber-950">What the cost covers</h2>
                <p className="mt-2 text-sm leading-6 text-amber-900">
                  Costs use the latest available state/crop C2 benchmark for
                  2021-22, scaled to each crop&apos;s land share. They include
                  imputed costs, are not inflation-adjusted and are not a current
                  local quote.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 shrink-0 text-gray-500" size={18} aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-gray-900">Land conversions</h2>
                <p className="mt-2 text-sm leading-6 text-gray-600">
                  Acres, hectares and square metres convert automatically. Bigha
                  requires your local hectares-per-bigha value because its size
                  varies by region.
                </p>
              </div>
            </div>
          </div>

          {plan?.notes?.length ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-gray-900">Data notes</h2>
              <ul className="mt-2 space-y-2 text-xs leading-5 text-gray-600">
                {plan.notes.map((note) => (
                  <li key={note}>· {note}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
