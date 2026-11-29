"use client";

import React from "react";
import Link from "next/link";
import { MapPin, Sprout } from "lucide-react";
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
  const season = variety.season || (Array.isArray(variety.growing_seasons) ? variety.growing_seasons[0] : (variety.growing_seasons as string) || "");

  if (layout === "list") {
    return (
      <Link href={`/varieties/${variety.id}`}>
        <div className="group flex items-center gap-6 rounded-xl border border-gray-200 bg-white p-4 transition-all duration-300 hover:border-primary-300 hover:shadow-lg hover:shadow-primary-100/50">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-100 to-leaf-100">
            <Sprout className="h-8 w-8 text-primary-600" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-display text-lg font-bold text-gray-900 group-hover:text-primary-700 transition-colors truncate">
              {variety.name}
            </h3>
            <div className="mt-1 flex items-center gap-3 text-sm text-gray-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 font-medium text-primary-700">
                {variety.crop_type}
              </span>
              <ClassificationBadge
                varietyClass={variety.variety_class}
                note={variety.classification_note}
                compact
              />
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} />
                {variety.origin_state || variety.state}
              </span>
              {season && <span>Season: {season}</span>}
            </div>
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {topTolerances.map((t) => (
              <ToleranceBadge
                key={t.label}
                label={t.label}
                value={t.value}
                compact
              />
            ))}
          </div>
          <div className="flex-shrink-0 text-right">
            <p className="text-sm font-medium text-gray-500">Yield</p>
            <p className="font-semibold text-primary-700">
              {variety.yield_potential || "N/A"}
            </p>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/varieties/${variety.id}`}>
      <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition-all duration-300 hover:border-primary-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary-100/50">
        <div className="relative h-40 overflow-hidden bg-gradient-to-br from-primary-600 via-primary-500 to-leaf-500">
          <div className="absolute inset-0 opacity-20">
            <svg viewBox="0 0 400 200" className="h-full w-full">
              <path
                d="M0,100 C50,50 100,80 150,60 C200,40 250,90 300,70 C350,50 400,80 400,100 L400,200 L0,200 Z"
                fill="white" opacity="0.3"
              />
              <path
                d="M0,130 C60,100 120,140 180,110 C240,80 300,130 400,100 L400,200 L0,200 Z"
                fill="white" opacity="0.2"
              />
            </svg>
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Sprout className="h-16 w-16 text-white/80 group-hover:scale-110 transition-transform duration-300" />
          </div>
          <div className="absolute top-3 right-3">
            <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-primary-700 shadow-sm backdrop-blur-sm">
              {variety.crop_type}
            </span>
          </div>
          <div className="absolute top-3 left-3">
            <ClassificationBadge
              varietyClass={variety.variety_class}
              note={variety.classification_note}
              compact
            />
          </div>
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/30 to-transparent p-3">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-white/90">
              <MapPin size={12} />
              {variety.origin_state || variety.state}
              {variety.origin_district ? `, ${variety.origin_district}` : ""}
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col p-4">
          <h3 className="font-display text-lg font-bold text-gray-900 group-hover:text-primary-700 transition-colors">
            {variety.name}
          </h3>
          {localName && localName !== variety.name && (
            <p className="mt-0.5 text-sm italic text-gray-500">
              {localName}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {topTolerances.map((t) => (
              <ToleranceBadge key={t.label} label={t.label} value={t.value} />
            ))}
          </div>

          <div className="mt-auto flex items-center justify-between pt-4 border-t border-gray-100">
            <div>
              <p className="text-xs text-gray-500">Yield</p>
              <p className="text-sm font-semibold text-gray-800">
                {variety.yield_potential || "N/A"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Season</p>
              <p className="text-sm font-semibold text-gray-800">
                {season || "N/A"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
