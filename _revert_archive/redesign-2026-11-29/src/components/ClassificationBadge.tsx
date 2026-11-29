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
    className: "border-earth-300/70 bg-earth-50 text-earth-800",
    Icon: Leaf,
  },
  Released: {
    label: "Released cultivar",
    className: "border-[#CBD8DB] bg-[#EEF3F3] text-[#3F5E63]",
    Icon: FlaskConical,
  },
  Unclassified: {
    label: "Unclassified",
    className: "border-line bg-ivory text-ink-mute",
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

  return (
    <span
      title={note || style.label}
      className={`inline-flex items-center gap-1.5 rounded-[2px] border font-mono uppercase tracking-[0.08em] ${
        compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-1 text-[10px]"
      } ${style.className}`}
    >
      <Icon size={compact ? 9 : 11} />
      {style.label}
      {note && <span className="sr-only"> — {note}</span>}
    </span>
  );
}