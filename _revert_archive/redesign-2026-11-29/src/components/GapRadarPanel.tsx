import Link from "next/link";
import { AlertTriangle, ArrowRight, MapPin, Radar, Sprout } from "lucide-react";
import type { GapAnalysis, GapItem } from "@/types";

const SEVERITY_STYLES: Record<string, string> = {
  high: "border-earth-300/70 bg-earth-50 text-earth-900",
  medium: "border-amber/40 bg-amber/10 text-amber",
  low: "border-line bg-ivory text-ink-mute",
};

function GapDetails({ gap }: { gap: GapItem }) {
  const hasDetails =
    gap.varieties.length > 0 || gap.crops.length > 0 || gap.regions.length > 0;
  if (!hasDetails) return null;

  return (
    <details className="group mt-3 text-xs text-ink-soft">
      <summary className="flex cursor-pointer list-none items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute transition-colors hover:text-ink">
        <span className="transition-transform group-open:rotate-90">▸</span>
        Inspect affected records
      </summary>
      <div className="mt-2 space-y-2">
        {gap.varieties.length > 0 && (
          <ul className="space-y-1">
            {gap.varieties.map((variety) => (
              <li key={String(variety.id || variety.name)} className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/varieties/${variety.id}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {variety.name}
                </Link>
                <span className="text-ink-mute">
                  {[variety.crop_type, variety.origin_state].filter(Boolean).join(" · ")}
                </span>
                {variety.variety_class && (
                  <span className="border border-line bg-ivory px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-mute">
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
                className="border border-line bg-ivory px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-soft"
              >
                {crop.crop}: {crop.count} record{crop.count === 1 ? "" : "s"}
              </span>
            ))}
          </div>
        )}
        {gap.regions.length > 0 && (
          <ul className="grid gap-px border border-line bg-line sm:grid-cols-2">
            {gap.regions.map((region) => (
              <li
                key={String(region.id || region.name)}
                className="flex items-center justify-between gap-2 bg-white px-2 py-1.5"
              >
                <span className="flex items-center gap-1 text-ink-soft">
                  <MapPin size={11} className="text-ink-mute" />
                  {region.name || region.district || region.state}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-ink-mute">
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
      <div className="border border-line bg-ivory p-5">
        <div className="flex items-start gap-3">
          <Radar size={18} className="mt-0.5 flex-shrink-0 text-primary-700" />
          <div>
            <p className="data-label">Gap register</p>
            <h3 className="mt-1 font-display text-lg text-ink">
              What the catalogue does not yet know
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{analysis.narrative}</p>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.06em] leading-relaxed text-ink-mute">
              Scope: {analysis.scope.varieties_considered.toLocaleString("en-IN")} varieties considered ·{" "}
              {analysis.scope.traditional_considered.toLocaleString("en-IN")} traditional ·{" "}
              {analysis.scope.associated_traditional.toLocaleString("en-IN")} associated with{" "}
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
            className="min-w-0 border border-line bg-white p-4 transition-colors hover:border-ink/25"
          >
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-sm font-semibold text-ink">{gap.title}</h4>
              <span
                className={`flex-shrink-0 border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] ${
                  SEVERITY_STYLES[gap.severity] || SEVERITY_STYLES.medium
                }`}
              >
                {gap.severity}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{gap.description}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-mute">
              <span className="inline-flex items-center gap-1">
                {gap.count.toLocaleString("en-IN")} of {gap.total.toLocaleString("en-IN")}
              </span>
              <span className="min-w-0 break-words normal-case tracking-normal" title={gap.basis}>
                {gap.basis}
              </span>
            </div>
            <GapDetails gap={gap} />
            <p className="mt-3 flex items-start gap-1.5 border-t border-line/70 pt-2.5 text-xs text-primary-700">
              <ArrowRight size={12} className="mt-0.5 flex-shrink-0" />
              {gap.action}
            </p>
          </article>
        ))}
      </div>

      {analysis.data_notes.length > 0 && (
        <div className="border border-line bg-ivory p-3">
          <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-label text-ink-mute">
            <AlertTriangle size={11} /> Scope notes
          </p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-ink-soft">
            {analysis.data_notes.map((note) => (
              <li key={note} className="flex gap-1.5">
                <span className="text-earth-600">—</span>
                {note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-mute">
        <Sprout size={11} /> Gaps are computed from recorded catalogue fields; &quot;unknown&quot; means
        undocumented, not absent in the field.
      </p>
    </section>
  );
}