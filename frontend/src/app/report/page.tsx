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
    <div className="flex flex-col gap-0.5 border-b border-gray-100 py-2 sm:flex-row sm:items-baseline sm:justify-between">
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="text-sm text-gray-800 sm:text-right">{value}</dd>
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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 print:hidden">
        <Link
          href={`/recommend${backQuery ? `?${backQuery}` : ""}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-primary-600"
        >
          <ArrowLeft size={16} /> Back to recommendations
        </Link>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="section-title">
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
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              <Printer size={16} /> Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(report)}
              className="inline-flex items-center gap-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-100"
            >
              <Download size={16} /> Download CSV
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          generate(filters);
        }}
        className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:hidden"
      >
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="report-state" className="mb-2 block text-sm font-semibold text-gray-700">State</label>
            <select
              id="report-state"
              className="input-field"
              value={filters.state}
              onChange={(event) => setFilters((f) => ({ ...f, state: event.target.value, district: "" }))}
            >
              <option value="">Select State</option>
              {STATES.map((state) => (
                <option key={state} value={state}>{state}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-district" className="mb-2 block text-sm font-semibold text-gray-700">District / location</label>
            <DistrictSelect
              id="report-district"
              className="input-field"
              state={filters.state}
              value={filters.district}
              onChange={(district) => setFilters((f) => ({ ...f, district }))}
              allLabel="Select district"
            />
          </div>
          <div>
            <label htmlFor="report-crop" className="mb-2 block text-sm font-semibold text-gray-700">Crop</label>
            <input
              id="report-crop"
              type="text"
              className="input-field"
              placeholder="e.g., Rice, Sorghum"
              value={filters.crop_type}
              onChange={(event) => setFilters((f) => ({ ...f, crop_type: event.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="report-stress" className="mb-2 block text-sm font-semibold text-gray-700">Primary stress</label>
            <select
              id="report-stress"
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
            <label htmlFor="report-soil" className="mb-2 block text-sm font-semibold text-gray-700">Soil</label>
            <select
              id="report-soil"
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
            <label htmlFor="report-season" className="mb-2 block text-sm font-semibold text-gray-700">Season</label>
            <select
              id="report-season"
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
              Generating report...
            </>
          ) : (
            <>
              <FileText size={18} /> Generate report
            </>
          )}
        </button>
        <p className="mt-2 text-xs text-gray-400">
          Only district rainfall normals and subdivision history are joined locally; all variety
          evidence comes from the live catalogue.
        </p>
      </form>

      {error && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5">
          <AlertTriangle size={20} className="mt-0.5 flex-shrink-0 text-red-500" />
          <div>
            <h3 className="font-semibold text-red-900">Report unavailable</h3>
            <p className="mt-1 text-sm text-red-800">{error}</p>
          </div>
        </div>
      )}

      {!report && !loading && !error && (
        <div className="mt-8 flex flex-col items-center rounded-2xl border-2 border-dashed border-gray-300 py-16 print:hidden">
          <Search size={48} className="mb-4 text-gray-300" />
          <h3 className="text-lg font-semibold text-gray-600">Choose a scope and generate</h3>
          <p className="mt-2 text-sm text-gray-400">
            A state is recommended; the district sharpens the IMD rainfall join.
          </p>
        </div>
      )}

      {loading && !report && (
        <div className="mt-8 space-y-4 print:hidden">
          <div className="h-40 animate-pulse rounded-2xl bg-gray-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-gray-200" />
        </div>
      )}

      {report && (
        <article id="report-body" className="mt-8 space-y-6">
          <header className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">
              FieldSync · PS 1803 · Actionable report
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-gray-900">
              Regional Biodiversity Report
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Generated {new Date(report.generated_at).toLocaleString()} · threshold ≥{" "}
              {Math.round(report.minimum_score)}/100 · {report.total_evaluated} varieties evaluated
            </p>
          </header>

          {/* 1. Region */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:break-inside-avoid">
            <h3 className="font-display text-lg font-bold text-gray-900">1. Selected region</h3>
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
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:break-inside-avoid">
            <h3 className="font-display text-lg font-bold text-gray-900">2. Crop selected</h3>
            <dl className="mt-2">
              <Row label="Crop filter" value={report.crop || "All crops"} />
              <Row
                label="Varieties considered"
                value={`${report.scope.varieties_considered} (${report.scope.traditional_considered} traditional)`}
              />
            </dl>
          </section>

          {/* 3-5. Climate, stress, soil */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:break-inside-avoid">
            <h3 className="font-display text-lg font-bold text-gray-900">
              3. Climate profile · 4. Environmental stress · 5. Soil
            </h3>
            {profile ? (
              <div className="mt-3 grid gap-6 md:grid-cols-2">
                <div>
                  <h4 className="text-sm font-bold text-gray-800">Rainfall &amp; temperature</h4>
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
                  <h4 className="text-sm font-bold text-gray-800">Detected concerns</h4>
                  {profile.concerns.length > 0 ? (
                    <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-gray-700">
                      {profile.concerns.map((concern) => (
                        <li key={concern.label}>
                          <span className="font-semibold">{concern.label}</span> — {concern.basis}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-gray-500">No concern derived from the catalogued profile.</p>
                  )}
                  <h4 className="mt-4 text-sm font-bold text-gray-800">Soil profile</h4>
                  <p className="text-sm text-gray-700">
                    {profile.soil.status === "available"
                      ? (profile.soil.types || []).join(", ")
                      : profile.soil.reason || "Not available"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm text-gray-500">
                No climate profile could be built for this scope. The report does not estimate one.
              </p>
            )}
            {profile?.data_notes && profile.data_notes.length > 0 && (
              <ul className="mt-3 list-inside list-disc text-xs text-gray-500">
                {profile.data_notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </section>

          {/* 6. Shortlist */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h3 className="font-display text-lg font-bold text-gray-900">
              6. Potential traditional variety matches
            </h3>
            {report.status === "insufficient_evidence" ? (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <p className="font-semibold">No evidence-qualified shortlist.</p>
                <p className="mt-1">{report.abstain_reason}</p>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-400">
                      <th className="py-2 pr-3 font-semibold">#</th>
                      <th className="py-2 pr-3 font-semibold">Variety</th>
                      <th className="py-2 pr-3 font-semibold">Crop</th>
                      <th className="py-2 pr-3 font-semibold">Class</th>
                      <th className="py-2 pr-3 font-semibold">Origin</th>
                      <th className="py-2 pr-3 font-semibold">Score</th>
                      <th className="py-2 font-semibold">Evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recommendations.map((rec, index) => (
                      <tr key={String(rec.variety_id || index)} className="border-b border-gray-100 align-top">
                        <td className="py-2 pr-3 text-gray-400">{index + 1}</td>
                        <td className="py-2 pr-3">
                          <Link href={`/varieties/${rec.variety_id}`} className="font-semibold text-gray-900 hover:text-primary-700">
                            {rec.name}
                          </Link>
                          <p className="text-xs text-gray-500">{rec.match_reasoning}</p>
                        </td>
                        <td className="py-2 pr-3 text-gray-600">{rec.crop_type}</td>
                        <td className="py-2 pr-3 text-gray-600">{rec.variety_class}</td>
                        <td className="py-2 pr-3 text-gray-600">{rec.origin_state}</td>
                        <td className="py-2 pr-3 font-bold text-primary-700">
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
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:break-inside-avoid">
            <h3 className="font-display text-lg font-bold text-gray-900">7. Evidence summary</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {[
                ["Verified", report.evidence_summary.verified],
                ["Reported", report.evidence_summary.reported],
                ["Inferred", report.evidence_summary.inferred],
                ["Unknown", report.evidence_summary.unknown],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl bg-gray-50 p-3">
                  <p className="text-xs uppercase tracking-wide text-gray-400">{label}</p>
                  <p className="text-xl font-bold text-gray-900">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-gray-600">
              {report.evidence_summary.verified_pct}% of shortlisted matches carry verified
              trait evidence (cited source + high catalogue confidence). Unknown means the
              catalogue lacks adequate information, not that the trait is absent in the field.
            </p>
            {report.recommendations.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-400">
                      <th className="py-2 pr-3 font-semibold">Variety</th>
                      <th className="py-2 pr-3 font-semibold">Trait</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                      <th className="py-2 pr-3 font-semibold">Sources</th>
                      <th className="py-2 pr-3 font-semibold">Confidence</th>
                      <th className="py-2 font-semibold">Evaluation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.recommendations.map((rec, index) => {
                      const card = rec.evidence_card;
                      return (
                        <tr key={String(rec.variety_id || index)} className="border-b border-gray-100">
                          <td className="py-2 pr-3 font-medium text-gray-800">{rec.name}</td>
                          <td className="py-2 pr-3 text-gray-600">{card?.trait || "Primary stress"}</td>
                          <td className="py-2 pr-3">
                            <EvidenceStatusBadge
                              status={card?.status || "unknown"}
                              label={card?.status_label}
                              compact
                            />
                          </td>
                          <td className="py-2 pr-3 text-gray-600">{card?.source_count ?? 0}</td>
                          <td className="py-2 pr-3 capitalize text-gray-600">{card?.confidence || "not recorded"}</td>
                          <td className="py-2 text-gray-600">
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
            <h3 className="mb-3 font-display text-lg font-bold text-gray-900">
              8. Biodiversity gaps
            </h3>
            <GapRadarPanel analysis={report.gaps} />
          </section>

          {/* 9. Next steps */}
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:break-inside-avoid">
            <h3 className="font-display text-lg font-bold text-gray-900">9. Suggested next step</h3>
            <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-gray-700">
              {report.next_steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {report.data_notes.length > 0 && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3">
                <p className="text-xs font-semibold text-gray-600">Data notes</p>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-gray-500">
                  {report.data_notes.map((note) => (
                    <li key={note}>{note}</li>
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