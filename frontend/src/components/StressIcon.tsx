"use client";

import React from "react";
import {
  Droplets,
  CloudRain,
  Waves,
  Thermometer,
  Snowflake,
  Bug,
  type LucideIcon,
} from "lucide-react";

interface StressIconProps {
  stress: string;
  size?: number;
  className?: string;
  withLabel?: boolean;
}

const stressConfig: Record<
  string,
  { icon: LucideIcon; color: string; label: string }
> = {
  drought: { icon: Droplets, color: "text-red-500", label: "Drought" },
  flood: { icon: CloudRain, color: "text-blue-500", label: "Flood" },
  salinity: { icon: Waves, color: "text-cyan-500", label: "Salinity" },
  heat: { icon: Thermometer, color: "text-orange-500", label: "Heat" },
  cold: { icon: Snowflake, color: "text-purple-500", label: "Cold" },
  pest: { icon: Bug, color: "text-yellow-600", label: "Pest" },
};

export default function StressIcon({
  stress,
  size = 18,
  className = "",
  withLabel = false,
}: StressIconProps) {
  const config = stressConfig[stress.toLowerCase()] || stressConfig.drought;
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Icon size={size} className={config.color} />
      {withLabel && (
        <span className={`text-sm font-medium ${config.color}`}>
          {config.label}
        </span>
      )}
    </span>
  );
}

export function getStressColor(stress: string): string {
  const colors: Record<string, string> = {
    drought: "#ef4444",
    flood: "#3b82f6",
    salinity: "#06b6d4",
    heat: "#f97316",
    cold: "#a855f7",
  };
  return colors[stress.toLowerCase()] || "#6b7280";
}
