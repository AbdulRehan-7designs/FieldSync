"use client";

import React from "react";

interface ToleranceBadgeProps {
  label: string;
  value: number;
  compact?: boolean;
}

export default function ToleranceBadge({
  label,
  value,
  compact = false,
}: ToleranceBadgeProps) {
  const getColor = (v: number) => {
    if (v >= 4) return "bg-emerald-100 text-emerald-800 border-emerald-300";
    if (v === 3) return "bg-amber-100 text-amber-800 border-amber-300";
    return "bg-red-100 text-red-800 border-red-300";
  };

  const getDot = (v: number) => {
    if (v >= 4) return "bg-emerald-500";
    if (v === 3) return "bg-amber-500";
    return "bg-red-500";
  };

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${getColor(value)}`}
        title={`${label}: ${value}/5`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${getDot(value)}`} />
        {value}
      </span>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${getColor(value)}`}
    >
      <span className={`h-2 w-2 rounded-full ${getDot(value)}`} />
      <span>{label}</span>
      <span className="font-bold">{value}/5</span>
    </div>
  );
}
