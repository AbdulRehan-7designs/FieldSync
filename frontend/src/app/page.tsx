"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Search,
  ArrowRight,
  Sprout,
  Map,
  Lightbulb,
  TrendingUp,
  Users,
  Wheat,
  TreePine,
  BarChart3,
  AlertTriangle,
  ShieldCheck,
  Layers,
  Zap,
  MessageSquare,
  CheckCircle2,
  ChevronRight,
  Leaf,
  Globe,
  Database,
  Star,
  FlaskConical,
} from "lucide-react";
import { CropVariety, StatsData } from "@/types";
import { fetchVarieties, fetchStats } from "@/lib/api";
import VarietyCard from "@/components/VarietyCard";

/* ─────────────────────────── Static data ─────────────────────────── */

const nationalContext = [
  { value: "100,000+", label: "Landraces Documented", icon: Sprout },
  { value: "5,346", label: "Farmer Varieties", icon: Users },
  { value: "300+", label: "Superior Traditional Varieties", icon: TrendingUp },
  { value: "25", label: "Crops Catalogued", icon: Wheat },
];

const features = [
  {
    icon: Search,
    color: "from-primary-500 to-primary-700",
    bg: "bg-primary-50",
    ring: "ring-primary-100",
    title: "Variety Explorer",
    description:
      "Browse 100 K+ traditional landraces. Filter by crop type, stress tolerance, season, soil, and state — with full evidence citations.",
    href: "/varieties",
    cta: "Explore varieties",
  },
  {
    icon: Map,
    color: "from-leaf-500 to-leaf-700",
    bg: "bg-leaf-50",
    ring: "ring-leaf-100",
    title: "Climate Map",
    description:
      "Visualise drought, flood, salinity and heat-stressed zones across India. Click any district to see which traditional varieties are adapted.",
    href: "/map",
    cta: "Open map",
  },
  {
    icon: Lightbulb,
    color: "from-amber-400 to-amber-600",
    bg: "bg-amber-50",
    ring: "ring-amber-100",
    title: "AI Recommendations",
    description:
      "Tell us your state, soil, season and stress type. Our engine scores every variety by climate match and returns ranked, evidence-backed options.",
    href: "/recommend",
    cta: "Get recommendations",
  },
  {
    icon: Layers,
    color: "from-earth-400 to-earth-600",
    bg: "bg-earth-50",
    ring: "ring-earth-100",
    title: "Intercrop Planner",
    description:
      "Specify your land ratio and region. We generate traditional mix-crop plans with row-strip diagrams, blended cost estimates, and crop-specific cultivation guides.",
    href: "/intercrop",
    cta: "Plan your mix",
  },
  {
    icon: MessageSquare,
    color: "from-violet-500 to-violet-700",
    bg: "bg-violet-50",
    ring: "ring-violet-100",
    title: "Ask FieldSync",
    description:
      "Chat with our RAG-powered assistant trained on agricultural research. Ask anything from seed selection to cultivation techniques.",
    href: "/assistant",
    cta: "Start a conversation",
  },
];

const workflowSteps = [
  {
    step: "01",
    icon: Globe,
    title: "Set Your Region",
    body: "Choose your state, district, soil type, season, and the primary climate stress — drought, flood, salinity, or heat.",
    color: "text-primary-600",
    border: "border-primary-200",
    activeBg: "bg-primary-600",
  },
  {
    step: "02",
    icon: Database,
    title: "Match the Database",
    body: "FieldSync cross-references 100 K+ germplasm records with IMD climate normals and ICAR research evidence for your exact context.",
    color: "text-leaf-600",
    border: "border-leaf-200",
    activeBg: "bg-leaf-600",
  },
  {
    step: "03",
    icon: Star,
    title: "Review Ranked Picks",
    body: "Receive a ranked list with suitability scores, evidence quality ratings, seed-bank contacts, and companion-crop pairings.",
    color: "text-amber-600",
    border: "border-amber-200",
    activeBg: "bg-amber-600",
  },
  {
    step: "04",
    icon: FlaskConical,
    title: "Plan & Cultivate",
    body: "Open the Intercrop Planner for row-strip layouts, blended cost breakdowns, and step-by-step cultivation best-practice methods.",
    color: "text-earth-600",
    border: "border-earth-200",
    activeBg: "bg-earth-600",
  },
];

const trustItems = [
  "IMD 30-year climate normals",
  "ICAR research citations",
  "NBPGR gene-bank records",
  "Zero mock data policy",
  "Open evidence links",
  "State & district granularity",
];

/* ───────────────────── Animated counter hook ─────────────────────── */
function useCountUp(target: number, duration = 1200, started = false) {
  const [count, setCount] = useState(0);
  const rafRef = useRef<number>(0);
  useEffect(() => {
    if (!started || target === 0) return;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      setCount(Math.round(progress * target));
      if (progress < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, duration, started]);
  return count;
}

/* ─────────────────────── Stat counter card ──────────────────────── */
function StatCard({
  value,
  label,
  started,
}: {
  value: number;
  label: string;
  started: boolean;
}) {
  const count = useCountUp(value, 1400, started);
  return (
    <div className="text-center">
      <p className="text-3xl font-bold text-gray-900 sm:text-4xl tabular-nums">
        {count.toLocaleString()}
      </p>
      <p className="mt-1 text-sm text-gray-500">{label}</p>
    </div>
  );
}

/* ─────────────────────────── Page ───────────────────────────────── */
export default function HomePage() {
  const [featured, setFeatured] = useState<CropVariety[]>([]);
  const [loading, setLoading] = useState(true);
  const [featuredError, setFeaturedError] = useState(false);
  const [liveStats, setLiveStats] = useState<StatsData | null>(null);
  const [statsUnavailable, setStatsUnavailable] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const statsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchVarieties({ per_page: 6 })
      .then((res) => setFeatured(res.items))
      .catch(() => {
        setFeatured([]);
        setFeaturedError(true);
      })
      .finally(() => setLoading(false));

    fetchStats()
      .then(setLiveStats)
      .catch(() => setStatsUnavailable(true));
  }, []);

  /* Intersection observer to trigger stat counters */
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setStatsVisible(true); },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [liveStats]);

  /* Auto-advance workflow stepper */
  useEffect(() => {
    const id = setInterval(
      () => setActiveStep((s) => (s + 1) % workflowSteps.length),
      3000
    );
    return () => clearInterval(id);
  }, []);

  const platformSnapshot = liveStats
    ? [
        { label: "Catalogued varieties", value: liveStats.total_varieties },
        { label: "Climate-stressed regions", value: liveStats.total_regions },
        { label: "Evidence-qualified matches", value: liveStats.total_matches },
        {
          label: "Records with cited evidence",
          value: Math.round(liveStats.evidence_coverage_pct ?? 0),
          suffix: "%",
        },
      ]
    : [];

  return (
    <div className="overflow-x-hidden">

      {/* ══════════════════════════════════════════════════════
          HERO
      ══════════════════════════════════════════════════════ */}
      <section className="hero-section relative min-h-[90vh] px-4 pb-24 pt-20 text-white sm:px-6 lg:px-8 flex items-center">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute right-[5%] top-[10%] h-96 w-96 rounded-full bg-primary-400/15 blur-3xl animate-float" />
          <div className="absolute left-[10%] bottom-[15%] h-72 w-72 rounded-full bg-leaf-400/15 blur-3xl animate-float animate-delay-300" />
          <div className="absolute left-[40%] top-[30%] h-56 w-56 rounded-full bg-earth-400/10 blur-3xl animate-float animate-delay-200" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-7xl">
          <div className="max-w-4xl">
            {/* Badge */}
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 backdrop-blur-sm animate-fade-in">
              <TreePine size={15} className="text-leaf-300" />
              <span className="text-sm font-medium text-primary-200">
                India&apos;s AI-Powered Agri-Intelligence Platform
              </span>
              <span className="ml-1 rounded-full bg-leaf-400/30 px-2 py-0.5 text-xs font-bold text-leaf-200">
                LIVE
              </span>
            </div>

            {/* Headline */}
            <h1 className="font-display text-5xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl md:text-7xl animate-slide-up">
              <span className="block">Climate-Resilient</span>
              <span className="block bg-gradient-to-r from-primary-200 via-leaf-300 to-earth-300 bg-clip-text text-transparent">
                Farming Starts Here.
              </span>
            </h1>

            {/* Sub-headline */}
            <p className="mt-6 max-w-2xl text-xl leading-relaxed text-primary-100/90 animate-slide-up animate-delay-100">
              FieldSync maps India&apos;s 100,000+ traditional seed varieties to
              climate-stressed regions — giving farmers, researchers, and
              agri-NGOs evidence-backed variety recommendations, intercrop plans,
              and cultivation guidance.
            </p>

            {/* Primary CTAs */}
            <div className="mt-10 flex flex-wrap gap-4 animate-slide-up animate-delay-200">
              <Link
                href="/recommend"
                className="group inline-flex items-center gap-2.5 rounded-2xl bg-white px-7 py-4 text-base font-bold text-primary-700 shadow-xl shadow-black/20 transition-all hover:bg-primary-50 hover:-translate-y-1 hover:shadow-2xl"
              >
                <Lightbulb size={20} />
                Get Recommendations
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/intercrop"
                className="group inline-flex items-center gap-2.5 rounded-2xl border-2 border-white/30 bg-white/5 px-7 py-4 text-base font-bold text-white backdrop-blur-sm transition-all hover:bg-white/15 hover:-translate-y-1"
              >
                <Layers size={20} />
                Plan Intercrop Mix
                <ChevronRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              <Link
                href="/varieties"
                className="group inline-flex items-center gap-2.5 rounded-2xl border-2 border-white/20 bg-transparent px-7 py-4 text-base font-semibold text-white/80 transition-all hover:border-white/40 hover:text-white hover:-translate-y-1"
              >
                <Search size={18} />
                Explore Varieties
              </Link>
            </div>

            {/* Trust micro-badges */}
            <div className="mt-10 flex flex-wrap items-center gap-3 animate-slide-up animate-delay-300">
              {trustItems.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-primary-200 backdrop-blur-sm"
                >
                  <CheckCircle2 size={12} className="text-leaf-300" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* National germplasm context pill row */}
          <div className="mt-16 animate-slide-up animate-delay-400">
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary-300/70">
              National germplasm context · PS 1803 brief
            </p>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {nationalContext.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="group rounded-2xl border border-white/10 bg-white/8 p-5 backdrop-blur-sm transition-all hover:bg-white/15 hover:-translate-y-0.5"
                  >
                    <Icon size={22} className="mb-2 text-leaf-300" />
                    <p className="text-2xl font-bold sm:text-3xl">{stat.value}</p>
                    <p className="mt-1 text-sm text-primary-200">{stat.label}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-primary-200/60">
              These are national gene-bank figures, not this platform&apos;s
              catalogued records. Live FieldSync coverage is shown below.
            </p>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          LIVE PLATFORM STATS STRIP
      ══════════════════════════════════════════════════════ */}
      <section
        ref={statsRef}
        className="border-y border-gray-100 bg-white px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-6 flex items-center gap-2">
            <ShieldCheck size={16} className="text-primary-600" />
            <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400">
              FieldSync Platform — Live Coverage
            </h2>
          </div>

          {statsUnavailable ? (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <AlertTriangle size={14} className="text-amber-500" />
              Live coverage is unavailable — API unreachable. No substitute
              figures are displayed.
            </p>
          ) : platformSnapshot.length > 0 ? (
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {platformSnapshot.map((item) => (
                <StatCard
                  key={item.label}
                  value={item.value}
                  label={item.suffix ? `${item.label} (${item.suffix})` : item.label}
                  started={statsVisible}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          PRODUCT FEATURE HIGHLIGHTS
      ══════════════════════════════════════════════════════ */}
      <section className="bg-gray-50 px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700">
              <Zap size={14} />
              Five powerful modules, one platform
            </div>
            <h2 className="section-title">
              Everything you need for{" "}
              <span className="gradient-text">precision agri-intelligence</span>
            </h2>
            <p className="section-subtitle mx-auto">
              From variety discovery to intercrop planning — built for farmers,
              researchers, and agri-extension workers across India.
            </p>
          </div>

          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, idx) => {
              const Icon = f.icon;
              return (
                <Link
                  key={f.title}
                  href={f.href}
                  className={`group relative rounded-2xl border border-gray-100 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl hover:ring-2 ${f.ring} ${idx === 3 ? "lg:col-start-1" : ""}`}
                >
                  <div
                    className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${f.color} shadow-md`}
                  >
                    <Icon size={22} className="text-white" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-gray-900 group-hover:text-primary-700 transition-colors">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-500">
                    {f.description}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 transition-all group-hover:gap-2.5">
                    {f.cta}
                    <ArrowRight size={14} />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          INTERACTIVE WORKFLOW PREVIEW
      ══════════════════════════════════════════════════════ */}
      <section className="px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-16 lg:grid-cols-2 lg:gap-24 items-center">
            {/* Left: copy */}
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-leaf-50 px-4 py-2 text-sm font-semibold text-leaf-700">
                <Leaf size={14} />
                How it works
              </div>
              <h2 className="section-title">
                From region to{" "}
                <span className="gradient-text">ready-to-sow plan</span> in
                four steps
              </h2>
              <p className="section-subtitle">
                FieldSync combines 30-year IMD climate normals with ICAR
                research evidence to generate precision recommendations —
                no guesswork, only cited science.
              </p>

              <div className="mt-10 space-y-4">
                {workflowSteps.map((s, i) => {
                  const Icon = s.icon;
                  const isActive = activeStep === i;
                  return (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setActiveStep(i)}
                      className={`w-full text-left rounded-2xl border-2 p-5 transition-all duration-300 ${
                        isActive
                          ? `${s.border} bg-white shadow-md`
                          : "border-transparent hover:border-gray-100 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl transition-all ${
                            isActive
                              ? `${s.activeBg} text-white shadow-md`
                              : "bg-gray-100 text-gray-400"
                          }`}
                        >
                          <Icon size={18} />
                        </div>
                        <div>
                          <p
                            className={`text-xs font-bold uppercase tracking-widest ${
                              isActive ? s.color : "text-gray-400"
                            }`}
                          >
                            Step {s.step}
                          </p>
                          <p className="font-display font-bold text-gray-900">
                            {s.title}
                          </p>
                          {isActive && (
                            <p className="mt-1.5 text-sm leading-relaxed text-gray-500">
                              {s.body}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: preview card */}
            <div className="relative">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-700 via-primary-600 to-leaf-600 p-8 shadow-2xl shadow-primary-200 text-white">
                {/* Step indicator */}
                <div className="mb-6 flex gap-2">
                  {workflowSteps.map((_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${
                        i === activeStep ? "bg-white" : "bg-white/25"
                      }`}
                    />
                  ))}
                </div>

                {/* Dynamic card content */}
                <div className="min-h-[220px]">
                  {workflowSteps.map((s, i) => {
                    const Icon = s.icon;
                    return (
                      <div
                        key={s.step}
                        className={`transition-all duration-500 ${
                          i === activeStep
                            ? "opacity-100 translate-y-0"
                            : "absolute opacity-0 translate-y-4 pointer-events-none"
                        }`}
                      >
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur-sm">
                          <Icon size={14} />
                          Step {s.step} of 04
                        </div>
                        <h3 className="font-display text-2xl font-bold">{s.title}</h3>
                        <p className="mt-3 text-primary-100/90 leading-relaxed">{s.body}</p>
                      </div>
                    );
                  })}
                </div>

                {/* CTA row */}
                <div className="mt-8 flex gap-3">
                  <Link
                    href="/recommend"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-primary-700 shadow transition-all hover:bg-primary-50"
                  >
                    Try it now
                    <ArrowRight size={14} />
                  </Link>
                  <Link
                    href="/intercrop"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-white/10"
                  >
                    <Layers size={14} />
                    Intercrop Planner
                  </Link>
                </div>

                {/* Decorative */}
                <div className="absolute -right-8 -top-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" />
                <div className="absolute -bottom-8 right-10 h-32 w-32 rounded-full bg-leaf-300/10 blur-xl" />
              </div>

              {/* Floating accent badge */}
              <div className="absolute -bottom-5 -left-5 flex items-center gap-3 rounded-2xl bg-white px-5 py-3.5 shadow-xl border border-gray-100">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-leaf-100">
                  <CheckCircle2 size={20} className="text-leaf-600" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500">Evidence-backed</p>
                  <p className="text-sm font-bold text-gray-900">Zero mock data policy</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          FEATURED VARIETIES
      ══════════════════════════════════════════════════════ */}
      <section className="bg-gradient-to-b from-gray-50 to-white px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-end justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-earth-50 px-4 py-2 text-sm font-semibold text-earth-700">
                <Wheat size={14} />
                Live from the catalogue
              </div>
              <h2 className="section-title">
                Featured{" "}
                <span className="gradient-text">Traditional Varieties</span>
              </h2>
              <p className="section-subtitle">
                Hand-picked varieties with proven climate resilience — directly
                from the FieldSync database.
              </p>
            </div>
            <Link
              href="/varieties"
              className="hidden items-center gap-2 rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-all hover:border-primary-300 hover:text-primary-700 hover:shadow md:inline-flex"
            >
              View All
              <ArrowRight size={15} />
            </Link>
          </div>

          {featuredError ? (
            <div
              role="alert"
              className="mt-12 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-6"
            >
              <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-amber-500" />
              <div>
                <h3 className="font-semibold text-amber-900">
                  Featured varieties are unavailable
                </h3>
                <p className="mt-1 text-sm text-amber-800">
                  The catalogue API could not be reached. Sample records are not
                  substituted because every card must link to a verified,
                  sourced record.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {loading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-80 animate-pulse rounded-2xl bg-gray-200"
                    />
                  ))
                : featured.map((variety) => (
                    <VarietyCard key={String(variety.id)} variety={variety} />
                  ))}
            </div>
          )}

          <div className="mt-10 text-center md:hidden">
            <Link href="/varieties" className="btn-primary">
              View All Varieties
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          DATA TRUST SECTION
      ══════════════════════════════════════════════════════ */}
      <section className="border-t border-gray-100 bg-white px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-12 lg:grid-cols-2 items-center">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700">
                <ShieldCheck size={14} />
                Data Integrity
              </div>
              <h2 className="section-title">
                Built on{" "}
                <span className="gradient-text">cited science,</span> not
                assumptions
              </h2>
              <p className="section-subtitle">
                Every recommendation in FieldSync traces back to a verifiable
                source. We combine three authoritative data streams to give you
                confidence in every result.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              {[
                {
                  icon: Globe,
                  color: "bg-primary-50 text-primary-600",
                  title: "IMD Climate Normals",
                  body: "30-year district-wise rainfall and temperature normals from the Indian Meteorological Department.",
                },
                {
                  icon: FlaskConical,
                  color: "bg-leaf-50 text-leaf-600",
                  title: "ICAR Research",
                  body: "Peer-reviewed varietal performance data from the Indian Council of Agricultural Research and state AUs.",
                },
                {
                  icon: Database,
                  color: "bg-earth-50 text-earth-600",
                  title: "NBPGR Gene Bank",
                  body: "Germplasm accession records from the National Bureau of Plant Genetic Resources for verified seed provenance.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-gray-100 bg-gray-50 p-5 shadow-sm hover:shadow-md transition-all"
                  >
                    <div
                      className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}
                    >
                      <Icon size={18} />
                    </div>
                    <h3 className="font-display font-bold text-gray-900">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-gray-500">
                      {item.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════
          FINAL CTA SECTION
      ══════════════════════════════════════════════════════ */}
      <section className="px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-800 via-primary-700 to-leaf-700 p-12 text-white shadow-2xl shadow-primary-300 md:p-20">
            {/* Background decorative elements */}
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/5 blur-3xl" />
              <div className="absolute -bottom-10 left-20 h-56 w-56 rounded-full bg-leaf-400/10 blur-2xl" />
              <div className="absolute right-32 top-10 opacity-5">
                <Sprout size={260} />
              </div>
            </div>

            <div className="relative z-10 mx-auto max-w-3xl text-center">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold backdrop-blur-sm">
                <Zap size={14} className="text-leaf-300" />
                Start for free — no sign-in required
              </div>

              <h2 className="font-display text-4xl font-extrabold leading-tight md:text-5xl">
                Ready to find climate-resilient varieties for your region?
              </h2>
              <p className="mt-5 text-lg text-primary-100/90">
                Get evidence-backed seed recommendations, plan intercrop mixes,
                and explore India&apos;s agricultural heritage — all in one platform.
              </p>

              {/* CTA row */}
              <div className="mt-10 flex flex-wrap justify-center gap-4">
                <Link
                  href="/recommend"
                  className="group inline-flex items-center gap-2.5 rounded-2xl bg-white px-7 py-4 text-base font-bold text-primary-700 shadow-xl transition-all hover:bg-primary-50 hover:-translate-y-1 hover:shadow-2xl"
                >
                  <Lightbulb size={20} />
                  Get Recommendations
                  <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/intercrop"
                  className="group inline-flex items-center gap-2.5 rounded-2xl border-2 border-white/40 bg-white/10 px-7 py-4 text-base font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20 hover:-translate-y-1"
                >
                  <Layers size={20} />
                  Plan Intercrop Mix
                </Link>
                <Link
                  href="/varieties"
                  className="group inline-flex items-center gap-2.5 rounded-2xl border-2 border-white/20 px-7 py-4 text-base font-semibold text-white/80 transition-all hover:border-white/40 hover:text-white hover:-translate-y-1"
                >
                  <Search size={18} />
                  Explore Varieties
                </Link>
              </div>

              {/* Sub-trust row */}
              <p className="mt-8 text-sm text-primary-200/70">
                Backed by IMD climate data · ICAR research · NBPGR gene-bank records
              </p>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
