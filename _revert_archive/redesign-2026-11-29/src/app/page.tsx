"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  FileText,
  HelpCircle,
  Lightbulb,
} from "lucide-react";
import { CropVariety, StatsData } from "@/types";
import { fetchVarieties, fetchStats } from "@/lib/api";
import VarietyCard from "@/components/VarietyCard";
import IndiaFieldMap from "@/components/IndiaFieldMap";
import CountUp from "@/components/CountUp";
import Reveal from "@/components/Reveal";
import { SkeletonCard } from "@/components/Skeletons";

const chain = [
  {
    index: "01",
    title: "Seed",
    body: "A catalogued accession — landrace or released cultivar, named and sourced.",
  },
  {
    index: "02",
    title: "Trait",
    body: "Documented stress tolerances, scored 0–5, each carrying an evidence grade.",
  },
  {
    index: "03",
    title: "Environment",
    body: "The soil, season and cropping system of the district the seed came from.",
  },
  {
    index: "04",
    title: "Climate",
    body: "District stress profiles built from IMD rainfall normals and series.",
  },
  {
    index: "05",
    title: "Evidence",
    body: "Sources, evaluation records, confidence and gaps — shown, not buried.",
  },
  {
    index: "06",
    title: "Recommendation",
    body: "A ranked match, or an explicit abstention when the record is too thin.",
  },
];

const steps = [
  {
    index: "01",
    title: "Search the record",
    body: "Filter 5,094 catalogued accessions by crop, stress tolerance, season, soil and conservation class. Every row states its provenance.",
  },
  {
    index: "02",
    title: "Match to the district",
    body: "The engine scores each variety against the district's primary stress, secondary stresses, soil, season and cropping system — not against a national average.",
  },
  {
    index: "03",
    title: "Read the evidence",
    body: "Open the evidence chain behind a match: sources, confidence, limitations and the gaps that remain. If nothing clears the bar, FieldSync abstains.",
  },
];

const evidenceStates = [
  {
    id: "verified",
    label: "Verified",
    Icon: BadgeCheck,
    body: "Supported by a traceable, credible record or study.",
    className: "border-primary-300/70 bg-primary-50 text-primary-800",
  },
  {
    id: "reported",
    label: "Reported",
    Icon: FileText,
    body: "Trait reported in a source but not independently confirmed by the platform.",
    className: "border-[#CBD8DB] bg-[#EEF3F3] text-[#3F5E63]",
  },
  {
    id: "inferred",
    label: "Inferred",
    Icon: Lightbulb,
    body: "Possible relevance from environmental or associated information, not direct proof.",
    className: "border-earth-300/70 bg-earth-50 text-earth-800",
  },
  {
    id: "unknown",
    label: "Unknown",
    Icon: HelpCircle,
    body: "No adequate information available to determine the trait.",
    className: "border-line bg-ivory text-ink-mute",
  },
];

const nationalContext = [
  { value: "100,000+", label: "landraces documented nationally" },
  { value: "5,346", label: "farmers' varieties" },
  { value: "300+", label: "superior traditional varieties" },
  { value: "25", label: "crops catalogued nationally" },
];

export default function HomePage() {
  const [featured, setFeatured] = useState<CropVariety[]>([]);
  const [loading, setLoading] = useState(true);
  const [featuredError, setFeaturedError] = useState(false);
  const [liveStats, setLiveStats] = useState<StatsData | null>(null);
  const [statsUnavailable, setStatsUnavailable] = useState(false);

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

  const coverage = liveStats
    ? [
        {
          value: liveStats.total_varieties,
          label: "Catalogued accessions",
          note: "named germplasm records",
        },
        {
          value: liveStats.total_regions,
          label: "Districts profiled",
          note: "with a primary stress",
        },
        {
          value: liveStats.total_matches,
          label: "Evidence-qualified matches",
          note: "engine pairs above threshold",
        },
        {
          value: Math.round(liveStats.evidence_coverage_pct ?? 0),
          suffix: "%",
          label: "Records with cited evidence",
          note: "source attached to trait",
        },
      ]
    : [];

  return (
    <div>
      {/* ================= HERO ================= */}
      <section className="hero-section text-bone">
        <div className="shell relative z-10 grid grid-cols-1 gap-14 pb-16 pt-32 sm:pt-36 lg:grid-cols-12 lg:gap-10 lg:pb-20 lg:pt-40">
          <div className="lg:col-span-6 xl:col-span-6">
            <p className="eyebrow-light animate-fade-in">
              ESTS 2 · Problem statement 1803
            </p>
            <h1 className="display-xl mt-7 animate-rise-in text-balance">
              Know which seeds <span className="display-em">belong</span> where.
            </h1>
            <p className="mt-7 max-w-lg text-[15px] leading-relaxed text-bone/65 animate-rise-in animate-delay-100">
              FieldSync maps India&apos;s traditional crop varieties to the
              districts they were grown in — and to the climate stresses those
              districts now face. Every match carries its evidence. When the
              record is too thin, FieldSync abstains rather than guesses.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4 animate-rise-in animate-delay-200">
              <Link href="/varieties" className="btn-solid-light">
                Explore FieldSync
                <ArrowUpRight size={14} />
              </Link>
              <a
                href="#how"
                className="btn-ghost-light"
                onClick={(event) => {
                  event.preventDefault();
                  document
                    .getElementById("how")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                See how it works
                <ArrowDown size={14} />
              </a>
            </div>

            <div className="mt-14 grid max-w-md grid-cols-3 gap-6 border-t border-bone/12 pt-6">
              <div>
                <p className="font-mono text-lg tabular-nums text-bone">
                  {liveStats ? (
                    liveStats.total_varieties.toLocaleString("en-IN")
                  ) : (
                    <span className="text-bone/30">—</span>
                  )}
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/40">
                  Accessions
                </p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-bone">
                  {liveStats ? (
                    liveStats.total_regions.toLocaleString("en-IN")
                  ) : (
                    <span className="text-bone/30">—</span>
                  )}
                </p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/40">
                  Districts
                </p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-bone">55/100</p>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/40">
                  Match threshold
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 xl:col-span-6">
            <IndiaFieldMap />
            <p className="mt-3 font-mono text-[9px] uppercase tracking-label text-bone/30">
              Point positions are district coordinates; colour is the district&apos;s
              primary modelled stress. Click to open the climate map.
            </p>
          </div>
        </div>
      </section>

      {/* ================= LIVE COVERAGE ================= */}
      <section className="border-b border-line bg-ivory">
        <div className="shell py-12">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="eyebrow">FieldSync catalogued coverage — live</h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-mute">
              Computed from the database at request time
            </p>
          </div>

          {statsUnavailable ? (
            <div className="mt-6 flex flex-col gap-3 border border-earth-300/60 bg-earth-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-earth-900">
                Live coverage is unavailable because the API could not be
                reached. No substitute figures are displayed.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="self-start border border-earth-700/30 px-4 py-2 font-mono text-[10px] uppercase tracking-label text-earth-900 transition-colors hover:bg-earth-100"
              >
                Retry
              </button>
            </div>
          ) : coverage.length > 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-4">
              {coverage.map((item) => (
                <div key={item.label} className="border-l border-ink/15 pl-5">
                  <p className="font-display text-4xl font-normal tabular-nums tracking-tight text-ink">
                    <CountUp
                      value={item.value}
                      suffix={"suffix" in item ? item.suffix : ""}
                    />
                  </p>
                  <p className="mt-2 text-sm text-ink-soft">{item.label}</p>
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
                    {item.note}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="border-l border-line pl-5">
                  <div className="skeleton h-10 w-24" />
                  <div className="mt-3 skeleton h-3 w-32" />
                  <div className="mt-2 skeleton h-2.5 w-20" />
                </div>
              ))}
            </div>
          )}

          <p className="mt-8 border-t border-line pt-4 font-mono text-[9.5px] leading-relaxed tracking-[0.04em] text-ink-mute">
            National context from the PS 1803 brief — not this platform&apos;s
            inventory:{" "}
            {nationalContext
              .map((item) => `${item.value} ${item.label}`)
              .join(" · ")}
            .
          </p>
        </div>
      </section>

      {/* ================= CHAIN / PRODUCT ================= */}
      <section id="product" className="scroll-mt-24 bg-bone">
        <div className="shell py-20 md:py-28">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Reveal>
                <p className="eyebrow">The record, end to end</p>
                <h2 className="section-title mt-5">
                  One chain from seed to
                  <span className="gradient-text"> recommendation</span>.
                </h2>
                <p className="section-subtitle">
                  FieldSync is built around a single lineage. A recommendation is
                  only as good as the trait, environment and source records behind
                  it — so the interface keeps that lineage visible at every step.
                </p>
              </Reveal>
            </div>
            <div className="lg:col-span-7">
              <div className="border-t border-ink/20">
                {chain.map((item, index) => (
                  <Reveal key={item.index} delay={index * 60}>
                    <div className="grid grid-cols-[3rem_1fr] gap-5 border-b border-line py-5 sm:grid-cols-[4rem_10rem_1fr]">
                      <span className="font-mono text-[10px] tracking-[0.12em] text-ink-mute">
                        {item.index}
                      </span>
                      <h3 className="font-display text-xl font-medium tracking-tight text-ink">
                        {item.title}
                      </h3>
                      <p className="col-span-2 text-sm leading-relaxed text-ink-soft sm:col-span-1">
                        {item.body}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how" className="scroll-mt-24 border-y border-line bg-ivory">
        <div className="shell py-20 md:py-28">
          <Reveal>
            <div className="max-w-2xl">
              <p className="eyebrow">Method</p>
              <h2 className="section-title mt-5">How FieldSync works.</h2>
              <p className="section-subtitle">
                Three steps, each one auditable. The engine never ranks or
                recommends on data it cannot show you.
              </p>
            </div>
          </Reveal>

          <div className="mt-14 grid gap-px bg-line md:grid-cols-3">
            {steps.map((step, index) => (
              <Reveal key={step.index} delay={index * 90} className="bg-ivory">
                <div className="flex h-full flex-col px-0 py-8 md:px-8">
                  <span className="font-mono text-[10px] tracking-[0.14em] text-earth-700">
                    STEP {step.index}
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-medium tracking-tight text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-soft">
                    {step.body}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="mt-12 flex flex-wrap items-center gap-6">
              <Link href="/recommend" className="btn-primary">
                Run a recommendation
                <ArrowRight size={14} />
              </Link>
              <Link href="/map" className="link-quiet text-sm">
                Or start from the climate map
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= EVIDENCE ================= */}
      <section className="bg-bone">
        <div className="shell py-20 md:py-28">
          <div className="grid gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Reveal>
                <p className="eyebrow">Evidence first</p>
                <h2 className="section-title mt-5">
                  The evidence is
                  <span className="gradient-text"> the product</span>.
                </h2>
                <p className="section-subtitle">
                  Each trait is graded, each source cited, each limitation stated.
                  Absence of evidence is never presented as evidence of absence.
                </p>
                <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-line pt-5">
                  <Link href="/report" className="link-quiet text-sm">
                    Read a regional report
                  </Link>
                  <Link href="/gaps" className="link-quiet text-sm">
                    Open the gap radar
                  </Link>
                </div>
                {liveStats?.evidence_coverage_pct != null && (
                  <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-mute">
                    {Math.round(liveStats.evidence_coverage_pct)}% of catalogued
                    records carry a cited evidence source
                  </p>
                )}
              </Reveal>
            </div>
            <div className="lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                {evidenceStates.map((state, index) => {
                  const Icon = state.Icon;
                  return (
                    <Reveal key={state.id} delay={index * 70}>
                      <div className={`h-full border p-5 ${state.className}`}>
                        <div className="flex items-center gap-2">
                          <Icon size={14} />
                          <span className="font-mono text-[10px] font-semibold uppercase tracking-label">
                            {state.label}
                          </span>
                        </div>
                        <p className="mt-3 text-sm leading-relaxed opacity-90">
                          {state.body}
                        </p>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
              <Reveal delay={120}>
                <div className="mt-4 border border-line bg-white p-5">
                  <p className="font-display text-lg leading-snug text-ink">
                    &ldquo;A match below 55/100 is withheld. If no variety
                    clears the bar, the API returns{" "}
                    <span className="font-mono text-sm">insufficient_evidence</span>{" "}
                    with the reason.&rdquo;
                  </p>
                  <p className="mt-3 font-mono text-[9px] uppercase tracking-label text-ink-mute">
                    Recommendation contract · /api/recommend
                  </p>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* ================= FEATURED ================= */}
      <section className="border-t border-line bg-ivory">
        <div className="shell py-20 md:py-28">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <Reveal>
              <div>
                <p className="eyebrow">From the catalogue</p>
                <h2 className="section-title mt-5">Records, not marketing.</h2>
                <p className="section-subtitle">
                  The first six records returned by the live catalogue — shown as
                  they are stored, with provenance and evidence grade attached.
                </p>
              </div>
            </Reveal>
            <Link
              href="/varieties"
              className="inline-flex items-center gap-2 border border-ink/25 px-5 py-3 font-mono text-[10px] uppercase tracking-label text-ink transition-colors hover:border-ink hover:bg-ink hover:text-bone"
            >
              All 5,094 records
              <ArrowUpRight size={12} />
            </Link>
          </div>

          {featuredError ? (
            <div
              role="alert"
              className="mt-12 border border-earth-300/60 bg-earth-50 p-6"
            >
              <h3 className="font-display text-lg text-earth-900">
                The catalogue could not be reached
              </h3>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-earth-900/80">
                Featured records are unavailable. Sample data is not substituted
                because every card must link to a stored, sourced record.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 border border-earth-700/30 px-4 py-2 font-mono text-[10px] uppercase tracking-label text-earth-900 transition-colors hover:bg-earth-100"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {loading
                ? Array.from({ length: 6 }).map((_, index) => (
                    <SkeletonCard key={index} />
                  ))
                : featured.map((variety) => (
                    <VarietyCard key={String(variety.id)} variety={variety} />
                  ))}
            </div>
          )}
        </div>
      </section>

      {/* ================= ABOUT ================= */}
      <section id="about" className="scroll-mt-24 bg-bone">
        <div className="shell py-20 md:py-28">
          <div className="grid gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Reveal>
                <p className="eyebrow">About</p>
                <h2 className="section-title mt-5">
                  Built for the institutions that keep seeds alive.
                </h2>
              </Reveal>
            </div>
            <div className="lg:col-span-7">
              <Reveal>
                <p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">
                  FieldSync is a submission for Problem Statement 1803 at ESTS 2:
                  mapping traditional varieties to climate-stressed regions for
                  plant genetic resource institutes, universities, seed banks and
                  farmer producer organisations. The platform separates
                  traditional landraces from released cultivars, joins district
                  climate records locally and by name, and labels every record by
                  provenance — observed or modelled.
                </p>
              </Reveal>
              <div className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {[
                  {
                    title: "Observed records",
                    body: "Accessions with cited germplasm sources, such as the 2,694 Indian rice landraces held in Genesys.",
                  },
                  {
                    title: "Modelled coverage",
                    body: "Calibrated rows that extend the catalogue to 16 crops; always labelled modelled, never presented as trials.",
                  },
                  {
                    title: "Labelled climate joins",
                    body: "IMD district normals matched by name; a district without a normal reports unavailable, not interpolated.",
                  },
                  {
                    title: "Honest abstention",
                    body: "If the primary stress or cropping system is not supported by the record, the engine withholds the ranking.",
                  },
                ].map((item, index) => (
                  <Reveal key={item.title} delay={index * 60}>
                    <div className="border-t border-ink/20 pt-4">
                      <h3 className="font-display text-lg font-medium text-ink">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                        {item.body}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="bg-primary-950 text-bone">
        <div className="shell py-20 md:py-24">
          <Reveal>
            <p className="eyebrow-light">Start here</p>
            <h2 className="display-xl mt-6 max-w-3xl text-balance">
              Start with a <span className="display-em">district</span>.
            </h2>
            <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-bone/60">
              Choose a state and district, and FieldSync will show what the
              climate record says, which varieties clear the threshold, and what
              evidence stands behind them.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link href="/recommend" className="btn-solid-light">
                Get recommendations
                <ArrowRight size={14} />
              </Link>
              <Link href="/map" className="btn-ghost-light">
                Explore the climate map
              </Link>
            </div>
            <p className="mt-10 font-mono text-[9px] uppercase tracking-label text-bone/30">
              Threshold 55/100 · abstains otherwise · every match carries its
              evidence card
            </p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}