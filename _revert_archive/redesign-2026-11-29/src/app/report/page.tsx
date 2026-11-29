"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Printer,
  Search,
} from "lucide-react";
import type { ReportResponse } from "@/types";
import { fetchReport } from "@/lib/api";
import EvidenceStatusBadge from "@/components/EvidenceStatusBadge";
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
const SOIL_TYPES = [
  "Sandy Loam", "Clay Loam", "Black Cotton", "Red Laterite",
  "Alluvial", "Saline Clay", "Loamy", "Sandy",
];
const SEASONS = ["Kharif", "Rabi", "Zaid", "Year-round"];

interface ReportFilters {
  state: string;
  district: string;
  crop_type: string;
  stress_type: string;
  soil_type: string;
  season: string;
}

const EMPTY_FILTERS: ReportFilters = {
  state: "",
  district: "",
  crop_type: "",
  stress_type: "",
  soil_type: "",
  season: "",
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line/70 py-2 sm:flex-row sm:items-baseline sm:justify-between">
      <dt className="font-mono text-[9px] uppercase tracking-label text-ink-mute">{label}</dt>
      <dd className="text-sm text-ink-soft sm:text-right">{value}</dd>
    </div>
  );
}

function downloadCsv(report: ReportResponse) {
  const header = [
    "Rank",
    "Variety",
    "Crop",
    "Germplasm class",
    "Origin state",
    "Suitability score",
    "Evidence status",
    "Confidence",
    "Evidence sources",
    "Data gaps",
  ];
  const rows = report.recommendations.map((rec, index) => [
    index + 1,
    rec.name,
    rec.crop_type || "",
    rec.variety_class || "",
    rec.origin_state || "",
    rec.suitability_score,
    rec.evidence_status_label || "Unknown",
    rec.data_confidence || "",
    (rec.evidence_sources || []).join("; "),
    (rec.data_gaps || []).join("; "),
  ]);
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `fieldsync-biodiversity-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ReportPage() {
  const [filters, setFilters] = useState<ReportFilters>(EMPTY_FILTERS);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate(active: ReportFilters) {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchReport({
        state: active.state || undefined,
        district: active.district || undefined,
        crop_type: active.crop_type || undefined,
        stress_type: active.stress_type || undefined,
        soil_type: active.soil_type || undefined,
        season: active.season || undefined,
      });
      setReport(result);
      window.setTimeout(() => {
        document.getElementById("report-body")?.scrollIntoView({ behavior: "smooth" });
      }, 50);
    } catch {
      setReport(null);
      setError(
        "The report service is unreachable right now. No report is generated from fallback data because unsourced sections would not be auditable."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const initial: ReportFilters = {
      state: q.get("state") || "",
      district: q.get("district") || "",
      crop_type: q.get("crop_type") || "",
      stress_type: q.get("stress_type") || "",
      soil_type: q.get("soil_type") || "",
      season: q.get("season") || "",
    };
    setFilters(initial);
    if (Array.from(q.keys()).length > 0) {
      generate(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const profile = report?.climate_profile;
  const region = report?.region;
  const backQuery = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value) as [string, string][]
  ).toString();
  const regionLabel =
    region?.name ||
    [region?.district, region?.state].filter(Boolean).join(", ") ||
    "No catalogued region resolved";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 print:hidden">
        <Link
          href={`/recommend${backQuery ? `?${backQuery}` : ""}`}
          className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-mute transition-colors hover:text-ink"
        >
          <ArrowLeft size={14} /> Back to recommendations
        </Link>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-8 print:hidden">
        <div>
          <p className="eyebrow">Evidence · Report</p>
          <h1 className="section-title mt-4">
            Regional <span className="gradient-text">Biodiversity Report</span>
          </h1>
          <p className="section-subtitle">
            Nine sections, generated from the live catalogue: region, crop, climate, stress, soil,
            shortlist, evidence, gaps and next steps. Export as PDF (print) or CSV.
          </p>
        </div>
        {report && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 border border-line bg-white px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink/40"
            >
              <Printer size={14} /> Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(report)}
              className="btn-primary"
            >
              <Download size={15} /> Download CSV
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          generate(filters);
        }}
        className="mt-6 border border-line bg-white p-6 print:hidden"
      >
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="data-label mb-2 block">State</label>
            <select
              className="input-field"
              value={filters.state}
              onChange={(event) => setFilters((f) => ({ ...f, state: event.target.value }))}
            >
              <option value="">Select State</option>
              {STATES.map((state) => (
                <option key={state} value={state}>{state}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="data-label mb-2 block">District / location</label>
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
            <label className="data-label mb-2 block">Primary stress</label>
            <select
              className="input-field"
              value={filters.stress_type}
              onChange={(event) => setFilters((f) => ({ ...f, stress_type: event.target.value }))}
            >
              <option value="">Use region stress</option>
              {STRESS_TYPES.map((stress) => (
                <option key={stress} value={stress}>{stress.charAt(0).toUpperCase() + stress.slice(1)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="data-label mb-2 block">Soil</label>
            <select
              className="input-field"
              value={filters.soil_type}
              onChange={(event) => setFilters((f) => ({ ...f, soil_type: event.target.value }))}
            >
              <option value="">Use region soil</option>
              {SOIL_TYPES.map((soil) => (
                <option key={soil} value={soil}>{soil}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="data-label mb-2 block">Season</label>
            <select
              className="input-field"
              value={filters.season}
              onChange={(event) => setFilters((f) => ({ ...f, season: event.target.value }))}
            >
              <option value="">Use region season</option>
              {SEASONS.map((season) => (
                <option key={season} value={season}>{season}</option>
              ))}
            </select>
          </div>
        </div>
        <button type="submit" className="btn-primary mt-5" disabled={loading}>
          {loading ? (
            <>
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Generating report…
            </>
          ) : (
            <>
              <FileText size={16} /> Generate report
            </>
          )}
        </button>
        <p className="mt-3 text-xs leading-relaxed text-ink-mute">
          Only district rainfall normals and subdivision history are joined locally; all variety
          evidence comes from the live catalogue.
        </p>
      </form>

      {error && (
        <div role="alert" className="mt-6 flex items-start gap-3 border border-earth-300/60 bg-earth-50 p-5">
          <AlertTriangle size={19} className="mt-0.5 flex-shrink-0 text-earth-600" />
          <div>
            <h3 className="font-display text-base text-earth-900">Report unavailable</h3>
            <p className="mt-1 text-sm text-earth-900/80">{error}</p>
          </div>
        </div>
      )}

      {!report && !loading && !error && (
        <div className="mt-8 flex flex-col items-center border border-dashed border-line py-16 print:hidden">
          <Search size={36} className="mb-4 text-ink-mute/50" />
          <h3 className="font-display text-lg text-ink">Choose a scope and generate</h3>
          <p className="mt-2 text-sm text-ink-mute">
            A state is recommended; the district sharpens the IMD rainfall join.
          </p>
        </div>
      )}

      {loading && !report && (
        <div className="mt-8 space-y-4 print:hidden">
          <div className="border border-line bg-white p-6">
            <div className="skeleton h-3 w-40" />
            <div className="mt-3 skeleton h-7 w-80" />
            <div className="mt-3 skeleton h-3 w-64" />
          </div>
          <div className="border border-line bg-white p-6">
            <div className="skeleton h-5 w-56" />
            <div className="mt-4 space-y-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="skeleton h-3 w-full" />
              ))}
            </div>
          </div>
        </div>
      )}

      {report && (
        <article id="report-body" className="mt-8 space-y-6">
          <header className="border border-line bg-ivory p-6 print:border-0 print:bg-white print:p-0">
            <p className="font-mono text-[9px] uppercase tracking-label text-primary-700">
              FieldSync · PS 1803 · Actionable report
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-medium text-ink">
              Regional Biodiversity Report
            </h2>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-mute">
              Generated {new Date(report.generated_at).toLocaleString()} · threshold ≥{" "}
              {Math.round(report.minimum_score)}/100 · {report.total_evaluated.toLocaleString("en-IN")} varieties evaluated
            </p>
          </header>

          {/* 1. Region */}
          <section className="border border-line bg-white p-6 print:break-inside-avoid">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">01</span>Selected region
            </h3>
            <dl className="mt-2">
              <Row label="Region" value={regionLabel} />
              <Row label="State / district" value={[region?.state, region?.district].filter(Boolean).join(" / ") || "Not catalogued"} />
              <Row label="Agro-climatic zone" value={region?.climate_zone || "Not recorded"} />
              <Row
                label="Primary stress"
                value={
                  report.scope.primary_stress
                    ? report.scope.primary_stress.charAt(0).toUpperCase() + report.scope.primary_stress.slice(1)
                    : "Not recorded"
                }
              />
              <Row
                label="Coordinates"
                value={
                  region?.latitude != null && region?.longitude != null
                    ? `${region.latitude}, ${region.longitude}`
                    : "Not recorded"
                }
              />
              <Row
                label="Vulnerability score"
                value={region?.vulnerability_score != null ? `${region.vulnerability_score} / 10` : "Not recorded"}
              />
            </dl>
          </section>

          {/* 2. Crop */}
          <section className="border border-line bg-white p-6 print:break-inside-avoid">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">02</span>Crop selected
            </h3>
            <dl className="mt-2">
              <Row label="Crop filter" value={report.crop || "All crops"} />
              <Row
                label="Varieties considered"
                value={`${report.scope.varieties_considered.toLocaleString("en-IN")} (${report.scope.traditional_considered.toLocaleString("en-IN")} traditional)`}
              />
            </dl>
          </section>

          {/* 3-5. Climate, stress, soil */}
          <section className="border border-line bg-white p-6 print:break-inside-avoid">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">03–05</span>
              Climate profile · Environmental stress · Soil
            </h3>
            {profile ? (
              <div className="mt-3 grid gap-6 md:grid-cols-2">
                <div>
                  <h4 className="data-label">Rainfall &amp; temperature</h4>
                  <dl className="mt-1">
                    <Row
                      label="Annual rainfall"
                      value={
                        profile.rainfall.status === "available"
                          ? `${profile.rainfall.annual_mm} mm (IMD normal${profile.rainfall.matched_district ? `, ${profile.rainfall.matched_district}` : ""})`
                          : profile.rainfall.reason || "Not available"
                      }
                    />
                    <Row
                      label="Monsoon share"
                      value={
                        profile.rainfall.monsoon_share_pct != null
                          ? `${profile.rainfall.monsoon_share_pct}% (Jun–Sep)`
                          : "Not available"
                      }
                    />
                    <Row
                      label="Mean temperature"
                      value={
                        profile.temperature.status === "available"
                          ? `${profile.temperature.mean_annual_c} °C`
                          : profile.temperature.reason || "Not available"
                      }
                    />
                    <Row
                      label="Drought indicator"
                      value={
                        profile.drought.status === "available"
                          ? `${profile.drought.latest_standardized_anomaly} std. anomaly in ${profile.drought.latest_year} (${profile.drought.latest_category}); CV ${profile.drought.variability_cv_pct}%`
                          : profile.drought.reason || "Not available"
                      }
                    />
                  </dl>
                </div>
                <div>
                  <h4 className="data-label">Detected concerns</h4>
                  {profile.concerns.length > 0 ? (
                    <ul className="mt-1 space-y-1 text-sm leading-relaxed text-ink-soft">
                      {profile.concerns.map((concern) => (
                        <li key={concern.label}>
                          <span className="font-semibold text-ink">{concern.label}</span> — {concern.basis}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-ink-mute">No concern derived from the catalogued profile.</p>
                  )}
                  <h4 className="data-label mt-4">Soil profile</h4>
                  <p className="mt-1 text-sm text-ink-soft">
                    {profile.soil.status === "available"
                      ? (profile.soil.types || []).join(", ")
                      : profile.soil.reason || "Not available"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink-mute">
                No climate profile could be built for this scope. The report does not estimate one.
              </p>
            )}
            {profile?.data_notes && profile.data_notes.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs leading-relaxed text-ink-mute">
                {profile.data_notes.map((note) => (
                  <li key={note} className="flex gap-1.5">
                    <span className="text-earth-600">—</span>
                    {note}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 6. Shortlist */}
          <section className="border border-line bg-white p-6">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">06</span>
              Potential traditional variety matches
            </h3>
            {report.status === "insufficient_evidence" ? (
              <div className="mt-3 border-l-2 border-earth-600 bg-earth-50 p-4 text-sm text-earth-900/85">
                <p className="font-semibold text-earth-900">No evidence-qualified shortlist.</p>
                <p className="mt-1">{report.abstain_reason}</p>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-line font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
                      <th className="py-2 pr-3 font-medium">#</th>
                      <th className="py-2 pr-3 font-medium">Variety</th>
                      <th className="py-2 pr-3 font-medium">Crop</th>
                      <th className="py-2 pr-3 font-medium">Class</th>
                      <th className="py-2 pr-3 font-medium">Origin</th>
                      <th className="py-2 pr-3 font-medium">Score</th>
                      <th className="py-2 font-medium">Evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recommendations.map((rec, index) => (
                      <tr key={String(rec.variety_id || index)} className="border-b border-line/60 align-top">
                        <td className="py-2 pr-3 font-mono text-[10px] text-ink-mute">{index + 1}</td>
                        <td className="py-2 pr-3">
                          <Link href={`/varieties/${rec.variety_id}`} className="font-medium text-ink hover:text-primary-700">
                            {rec.name}
                          </Link>
                          <p className="text-xs leading-snug text-ink-mute">{rec.match_reasoning}</p>
                        </td>
                        <td className="py-2 pr-3 text-ink-soft">{rec.crop_type}</td>
                        <td className="py-2 pr-3 text-ink-soft">{rec.variety_class}</td>
                        <td className="py-2 pr-3 text-ink-soft">{rec.origin_state}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] tabular-nums text-primary-700">
                          {Math.round(rec.suitability_score)}/100
                        </td>
                        <td className="py-2">
                          <EvidenceStatusBadge
                            status={rec.evidence_status || "unknown"}
                            label={rec.evidence_status_label}
                            compact
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 7. Evidence summary */}
          <section className="border border-line bg-white p-6 print:break-inside-avoid">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">07</span>Evidence summary
            </h3>
            <div className="mt-3 grid gap-px border border-line bg-line sm:grid-cols-4">
              {[
                ["Verified", report.evidence_summary.verified],
                ["Reported", report.evidence_summary.reported],
                ["Inferred", report.evidence_summary.inferred],
                ["Unknown", report.evidence_summary.unknown],
              ].map(([label, value]) => (
                <div key={String(label)} className="bg-bone p-3">
                  <p className="font-mono text-[9px] uppercase tracking-label text-ink-mute">{label}</p>
                  <p className="mt-1 font-mono text-xl tabular-nums text-ink">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              {report.evidence_summary.verified_pct}% of shortlisted matches carry verified
              trait evidence (cited source + high catalogue confidence). Unknown means the
              catalogue lacks adequate information, not that the trait is absent in the field.
            </p>
            {report.recommendations.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-line font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
                      <th className="py-2 pr-3 font-medium">Variety</th>
                      <th className="py-2 pr-3 font-medium">Trait</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Sources</th>
                      <th className="py-2 pr-3 font-medium">Confidence</th>
                      <th className="py-2 font-medium">Evaluation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recommendations.map((rec, index) => {
                      const card = rec.evidence_card;
                      return (
                        <tr key={String(rec.variety_id || index)} className="border-b border-line/60">
                          <td className="py-2 pr-3 font-medium text-ink">{rec.name}</td>
                          <td className="py-2 pr-3 text-ink-soft">{card?.trait || "Primary stress"}</td>
                          <td className="py-2 pr-3">
                            <EvidenceStatusBadge
                              status={card?.status || "unknown"}
                              label={card?.status_label}
                              compact
                            />
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-ink-soft">{card?.source_count ?? 0}</td>
                          <td className="py-2 pr-3 capitalize text-ink-soft">{card?.confidence || "not recorded"}</td>
                          <td className="py-2 text-ink-soft">
                            {card?.evaluation_location || "Not recorded"}
                            {card?.evaluation_year ? ` (${card.evaluation_year})` : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 8. Gaps */}
          <section>
            <h3 className="mb-3 font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">08</span>Biodiversity gaps
            </h3>
            <GapRadarPanel analysis={report.gaps} />
          </section>

          {/* 9. Next steps */}
          <section className="border border-line bg-white p-6 print:break-inside-avoid">
            <h3 className="font-display text-lg font-medium text-ink">
              <span className="mr-2 font-mono text-xs text-ink-mute">09</span>Suggested next step
            </h3>
            <ol className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-soft">
              {report.next_steps.map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span className="font-mono text-[10px] text-primary-700">{index + 1}.</span>
                  {step}
                </li>
              ))}
            </ol>
            {report.data_notes.length > 0 && (
              <div className="mt-4 border border-line bg-ivory p-3">
                <p className="font-mono text-[9px] uppercase tracking-label text-ink-mute">Data notes</p>
                <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-soft">
                  {report.data_notes.map((note) => (
                    <li key={note} className="flex gap-1.5">
                      <span className="text-earth-600">—</span>
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </article>
      )}
    </div>
  );
}