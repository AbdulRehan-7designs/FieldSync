"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { CropVariety } from "@/types";
import ToleranceBadge from "./ToleranceBadge";
import ClassificationBadge from "./ClassificationBadge";

interface VarietyCardProps {
  variety: CropVariety;
  layout?: "grid" | "list";
}

function getLocalName(v: CropVariety): string | null {
  if (Array.isArray(v.local_names)) return v.local_names[0] ?? null;
  if (typeof v.local_names === "string") return v.local_names;
  return null;
}

function provenanceLabel(v: CropVariety): string | null {
  const value = v.provenance;
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith("observed")) return "Observed record";
  if (value === "modeled") return "Modelled";
  return value;
}

export default function VarietyCard({
  variety,
  layout = "grid",
}: VarietyCardProps) {
  const tolerances = [
    { label: "Drought", value: variety.drought_tolerance || 0 },
    { label: "Flood", value: variety.flood_tolerance || 0 },
    { label: "Salinity", value: variety.salinity_tolerance || 0 },
    { label: "Heat", value: variety.heat_tolerance || 0 },
    { label: "Cold", value: variety.cold_tolerance || 0 },
    { label: "Pest", value: variety.pest_resistance || 0 },
  ];

  const topTolerances = tolerances
    .filter((t) => t.value >= 3)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  const localName = getLocalName(variety);
  const season =
    variety.season ||
    (Array.isArray(variety.growing_seasons)
      ? variety.growing_seasons[0]
      : (variety.growing_seasons as string) || "");
  const provenance = provenanceLabel(variety);

  if (layout === "list") {
    return (
      <Link href={`/varieties/${variety.id}`} className="block">
        <article className="group grid grid-cols-12 items-center gap-4 border-b border-line/80 px-2 py-5 transition-colors hover:bg-ivory/70 sm:gap-6">
          <div className="col-span-12 sm:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="data-label text-earth-700">
                {variety.crop_type || "Crop"}
              </span>
              <ClassificationBadge
                varietyClass={variety.variety_class}
                note={variety.classification_note}
                compact
              />
              {provenance && (
                <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-mute">
                  · {provenance}
                </span>
              )}
            </div>
            <h3 className="mt-1.5 font-display text-xl font-medium tracking-tight text-ink transition-colors group-hover:text-primary-800">
              {variety.name}
            </h3>
            {localName && localName !== variety.name && (
              <p className="mt-0.5 text-sm italic text-ink-mute">{localName}</p>
            )}
          </div>
          <div className="col-span-8 sm:col-span-2">
            <p className="data-label">Origin</p>
            <p className="mt-1 flex items-center gap-1 text-sm text-ink-soft">
              <MapPin size={12} className="text-ink-mute" />
              {variety.origin_state || variety.state || "Unrecorded"}
            </p>
          </div>
          <div className="col-span-12 sm:col-span-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {topTolerances.map((t) => (
                <ToleranceBadge key={t.label} label={t.label} value={t.value} compact />
              ))}
            </div>
          </div>
          <div className="col-span-4 flex items-center justify-end gap-4 sm:col-span-2">
            <div className="text-right">
              <p className="data-label">Season</p>
              <p className="mt-1 font-mono text-xs text-ink-soft">
                {season || "—"}
              </p>
            </div>
            <ArrowUpRight
              size={15}
              className="text-ink-mute opacity-0 transition-opacity group-hover:opacity-100"
            />
          </div>
        </article>
      </Link>
    );
  }

  return (
    <Link href={`/varieties/${variety.id}`} className="group block h-full">
      <article className="card card-hover relative flex h-full flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-label text-earth-700">
            {variety.crop_type || "Crop"}
          </span>
          <ClassificationBadge
            varietyClass={variety.variety_class}
            note={variety.classification_note}
            compact
          />
        </div>

        <h3 className="mt-4 font-display text-[1.35rem] font-medium leading-tight tracking-tight text-ink transition-colors group-hover:text-primary-800">
          {variety.name}
        </h3>
        {localName && localName !== variety.name && (
          <p className="mt-1 text-sm italic text-ink-mute">{localName}</p>
        )}

        <div className="mt-5 space-y-2.5 border-t border-line/70 pt-4">
          {topTolerances.length > 0 ? (
            topTolerances.map((t) => (
              <ToleranceBadge key={t.label} label={t.label} value={t.value} />
            ))
          ) : (
            <p className="text-xs text-ink-mute">
              No stress tolerance recorded.
            </p>
          )}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-3 border-t border-line/70 pt-4 text-xs">
          <div>
            <p className="data-label">Origin</p>
            <p className="mt-1 truncate text-ink-soft">
              {variety.origin_state || variety.state || "Unrecorded"}
            </p>
          </div>
          <div>
            <p className="data-label">Season</p>
            <p className="mt-1 truncate text-ink-soft">{season || "—"}</p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ink-mute">
            {provenance || "Provenance unlabelled"}
            {variety.data_confidence ? ` · ${variety.data_confidence}` : ""}
          </p>
          <ArrowUpRight
            size={14}
            className="text-ink-mute transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
          />
        </div>
      </article>
    </Link>
  );
}