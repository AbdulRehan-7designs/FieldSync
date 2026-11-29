"use client";

import React from "react";
import { Leaf, FlaskConical, HelpCircle } from "lucide-react";

type VarietyClass = "Traditional" | "Released" | "Unclassified" | null | undefined;

interface ClassificationBadgeProps {
  varietyClass: VarietyClass;
  note?: string | null;
  compact?: boolean;
}

const STYLES: Record<
  string,
  { label: string; className: string; Icon: typeof Leaf }
> = {
  Traditional: {
    label: "Traditional",
    className: "bg-earth-50 text-earth-700 border-earth-200",
    Icon: Leaf,
  },
  Released: {
    label: "Released cultivar",
    className: "bg-blue-50 text-blue-700 border-blue-200",
    Icon: FlaskConical,
  },
  Unclassified: {
    label: "Unclassified",
    className: "bg-gray-100 text-gray-600 border-gray-200",
    Icon: HelpCircle,
  },
};

export default function ClassificationBadge({
  varietyClass,
  note,
  compact = false,
}: ClassificationBadgeProps) {
  const style = STYLES[varietyClass || "Unclassified"] || STYLES.Unclassified;
  const Icon = style.Icon;

  if (compact) {
    return (
      <span
        title={note || style.label}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.className}`}
      >
        <Icon size={11} />
        {style.label}
      </span>
    );
  }

  return (
    <span
      title={note || undefined}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${style.className}`}
    >
      <Icon size={13} />
      {style.label}
      {note && <span className="sr-only"> — {note}</span>}
    </span>
  );
}