import Link from "next/link";
import { AlertTriangle, ArrowRight, MapPin, Radar, Sprout } from "lucide-react";
import type { GapAnalysis, GapItem } from "@/types";

const SEVERITY_STYLES: Record<string, string> = {
  high: "border-red-200 bg-red-50 text-red-700",
  medium: "border-amber-200 bg-amber-50 text-amber-700",
  low: "border-gray-200 bg-gray-50 text-gray-600",
};

function GapDetails({ gap }: { gap: GapItem }) {
  const hasDetails =
    gap.varieties.length > 0 || gap.crops.length > 0 || gap.regions.length > 0;
  if (!hasDetails) return null;

  return (
    <details className="mt-2 text-xs text-gray-600">
      <summary className="cursor-pointer font-semibold text-primary-700">
        Inspect affected records
      </summary>
      <div className="mt-2 space-y-2">
        {gap.varieties.length > 0 && (
          <ul className="space-y-1">
            {gap.varieties.map((variety) => (
              <li key={String(variety.id || variety.name)} className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/varieties/${variety.id}`}
                  className="font-medium text-gray-800 underline-offset-2 hover:underline"
                >
                  {variety.name}
                </Link>
                <span className="text-gray-400">
                  {[variety.crop_type, variety.origin_state].filter(Boolean).join(" · ")}
                </span>
                {variety.variety_class && (
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">
                    {variety.variety_class}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {gap.crops.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {gap.crops.map((crop) => (
              <span
                key={crop.crop}
                className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-600"
              >
                {crop.crop}: {crop.count} record{crop.count === 1 ? "" : "s"}
              </span>
            ))}
          </div>
        )}
        {gap.regions.length > 0 && (
          <ul className="grid gap-1 sm:grid-cols-2">
            {gap.regions.map((region) => (
              <li
                key={String(region.id || region.name)}
                className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1"
              >
                <span className="flex items-center gap-1 text-gray-700">
                  <MapPin size={11} className="text-gray-400" />
                  {region.name || region.district || region.state}
                </span>
                <span className="font-semibold text-gray-500">
                  {region.variety_count} recorded
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

export default function GapRadarPanel({ analysis }: { analysis: GapAnalysis }) {
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-primary-200 bg-primary-50 p-5">
        <div className="flex items-start gap-3">
          <Radar size={20} className="mt-0.5 flex-shrink-0 text-primary-700" />
          <div>
            <h3 className="font-display text-lg font-bold text-primary-900">
              What the catalogue does not yet know
            </h3>
            <p className="mt-1 text-sm text-primary-800">{analysis.narrative}</p>
            <p className="mt-2 text-xs text-primary-700">
              Scope: {analysis.scope.varieties_considered} varieties considered ·{" "}
              {analysis.scope.traditional_considered} traditional ·{" "}
              {analysis.scope.associated_traditional} associated with{" "}
              {analysis.scope.region_name || analysis.scope.state || "the selected scope"} ·{" "}
              reference stress: {analysis.scope.primary_stress}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {analysis.gaps.map((gap) => (
          <article
            key={gap.id}
            className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-sm font-bold text-gray-900">{gap.title}</h4>
              <span
                className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  SEVERITY_STYLES[gap.severity] || SEVERITY_STYLES.medium
                }`}
              >
                {gap.severity}
              </span>
            </div>
            <p className="mt-1 text-sm text-gray-600">{gap.description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
              <span className="inline-flex items-center gap-1">
                {gap.count} of {gap.total}
              </span>
              <span className="min-w-0 break-words" title={gap.basis}>
                {gap.basis}
              </span>
            </div>
            <GapDetails gap={gap} />
            <p className="mt-2 flex items-start gap-1 text-xs text-primary-700">
              <ArrowRight size={12} className="mt-0.5 flex-shrink-0" />
              {gap.action}
            </p>
          </article>
        ))}
      </div>

      {analysis.data_notes.length > 0 && (
        <div className="rounded-xl bg-gray-50 p-3">
          <p className="flex items-center gap-1 text-xs font-semibold text-gray-600">
            <AlertTriangle size={12} /> Scope notes
          </p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-gray-500">
            {analysis.data_notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="flex items-center gap-1 text-[10px] text-gray-400">
        <Sprout size={10} /> Gaps are computed from recorded catalogue fields; "unknown" means
        undocumented, not absent in the field.
      </p>
    </section>
  );
}