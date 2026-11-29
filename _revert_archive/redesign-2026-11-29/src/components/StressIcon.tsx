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
  drought: { icon: Droplets, color: "text-[#A4502A]", label: "Drought" },
  flood: { icon: CloudRain, color: "text-[#3F6C7A]", label: "Flood" },
  salinity: { icon: Waves, color: "text-[#6F8F86]", label: "Salinity" },
  heat: { icon: Thermometer, color: "text-[#C4762B]", label: "Heat" },
  cold: { icon: Snowflake, color: "text-[#6E6E93]", label: "Cold" },
  pest: { icon: Bug, color: "text-[#7A6A3E]", label: "Pest" },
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
    drought: "#A4502A",
    flood: "#3F6C7A",
    salinity: "#6F8F86",
    heat: "#C4762B",
    cold: "#6E6E93",
  };
  return colors[stress.toLowerCase()] || "#6B6759";
}
