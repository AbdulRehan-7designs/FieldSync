"use client";

import React from "react";

interface ToleranceBadgeProps {
  label: string;
  value: number;
  compact?: boolean;
}

function tone(value: number) {
  if (value >= 4) return "bg-primary-700";
  if (value === 3) return "bg-earth-500";
  return "bg-ink-mute/45";
}

function Ticks({ value, className = "" }: { value: number; className?: string }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <span className={`inline-flex items-end gap-[3px] ${className}`} aria-hidden="true">
      {Array.from({ length: 5 }).map((_, index) => (
        <span
          key={index}
          className={`w-[3px] rounded-[1px] ${
            index < filled ? tone(value) : "bg-line"
          }`}
          style={{ height: index < filled ? 10 : 5 }}
        />
      ))}
    </span>
  );
}

export default function ToleranceBadge({
  label,
  value,
  compact = false,
}: ToleranceBadgeProps) {
  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-1.5"
        title={`${label}: ${value}/5`}
      >
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-mute">
          {label.slice(0, 3)}
        </span>
        <Ticks value={value} />
      </span>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-ink-soft">{label}</span>
      <span className="inline-flex items-center gap-2">
        <Ticks value={value} />
        <span className="w-6 text-right font-mono text-[10px] tabular-nums text-ink-mute">
          {value}/5
        </span>
      </span>
    </div>
  );
}