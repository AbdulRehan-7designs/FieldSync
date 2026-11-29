"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getStressColor } from "./StressIcon";
import { ClimateRegion, SeedBank } from "@/types";

interface MapComponentProps {
  regions?: ClimateRegion[];
  seedBanks?: SeedBank[];
  center?: [number, number];
  zoom?: number;
  height?: string;
  onRegionClick?: (region: ClimateRegion) => void;
  selectedRegionId?: string | null;
  showLegend?: boolean;
  mini?: boolean;
}

export default function MapComponent({
  regions = [],
  seedBanks = [],
  center = [22.5, 82.5],
  zoom = 5,
  height = "600px",
  onRegionClick,
  selectedRegionId,
  showLegend = true,
  mini = false,
}: MapComponentProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    mapRef.current = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: !mini,
      scrollWheelZoom: !mini,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(mapRef.current);

    markersRef.current = L.layerGroup().addTo(mapRef.current);

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markersRef.current) return;
    markersRef.current.clearLayers();

    regions.forEach((region) => {
      const lat = region.latitude;
      const lon = region.longitude;
      if (typeof lat !== "number" || typeof lon !== "number") return;

      const color = getStressColor(region.primary_stress || "");
      const isSelected = String(region.id) === selectedRegionId;

      const icon = L.divIcon({
        className: "custom-marker",
        html: `<div style="
          width: ${isSelected ? "18px" : "12px"};
          height: ${isSelected ? "18px" : "12px"};
          background-color: ${color};
          border: 1.5px solid #FAF7F0;
          border-radius: 50%;
          box-shadow: 0 1px 4px rgba(16,28,19,0.35)${isSelected ? ", 0 0 0 5px " + color + "2E" : ""};
          transition: all 0.2s;
        "></div>`,
        iconSize: [isSelected ? 18 : 12, isSelected ? 18 : 12],
        iconAnchor: [isSelected ? 9 : 6, isSelected ? 9 : 6],
      });

      const marker = L.marker([lat, lon], { icon });

      marker.bindPopup(`
        <div style="min-width: 200px; font-family: Inter, sans-serif; padding: 2px 2px 0;">
          <p style="margin: 0 0 2px; font-family: 'IBM Plex Mono', monospace; font-size: 9px; letter-spacing: 0.12em; text-transform: uppercase; color: #6B6759;">
            ${region.state || "District"}
          </p>
          <h3 style="margin: 0 0 4px; font-family: Fraunces, Georgia, serif; font-size: 15px; font-weight: 500; color: #1C1B17;">
            ${region.name || "Unknown Region"}
          </h3>
          <p style="margin: 0 0 8px; font-size: 11px; color: #6B6759;">
            ${region.district || ""}${region.district && region.state ? ", " : ""}${region.state || ""}
          </p>
          <div style="display: flex; gap: 8px; margin-bottom: 2px;">
            <span style="
              display: inline-flex; align-items: center; gap: 5px;
              padding: 2px 7px; border-radius: 2px; font-size: 9px; font-weight: 600;
              letter-spacing: 0.08em; text-transform: uppercase;
              background: ${color}1A; color: ${color}; border: 1px solid ${color}40;
            ">
              ${(region.primary_stress || "").toUpperCase()}
            </span>
          </div>
        </div>
      `);

      marker.on("click", () => {
        onRegionClick?.(region);
      });

      marker.addTo(markersRef.current!);
    });

    seedBanks.forEach((bank) => {
      const lat = bank.latitude;
      const lon = bank.longitude;
      if (typeof lat !== "number" || typeof lon !== "number") return;

      const icon = L.divIcon({
        className: "custom-marker",
        html: `<div style="
          width: 16px; height: 16px;
          background-color: #8A5F2C;
          border: 1.5px solid #FAF7F0;
          border-radius: 2px;
          box-shadow: 0 1px 4px rgba(16,28,19,0.35);
          display: flex; align-items: center; justify-content: center;
          font-size: 9px; color: #FAF7F0; font-weight: bold;
        ">◆</div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([lat, lon], { icon });
      marker.bindPopup(`
        <div style="min-width: 180px; font-family: Inter, sans-serif; padding: 2px 2px 0;">
          <p style="margin: 0 0 2px; font-family: 'IBM Plex Mono', monospace; font-size: 9px; letter-spacing: 0.12em; text-transform: uppercase; color: #8A5F2C;">
            Seed bank
          </p>
          <h3 style="margin: 0 0 4px; font-family: Fraunces, Georgia, serif; font-size: 14px; font-weight: 500; color: #1C1B17;">
            ${bank.name}
          </h3>
          <p style="margin: 0 0 4px; font-size: 11px; color: #6B6759;">${bank.organization || ""}</p>
          <p style="margin: 0 0 4px; font-size: 11px; color: #6B6759;">${bank.district || ""}, ${bank.state || ""}</p>
          <p style="margin: 0; font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: #3A3831;">
            ${(bank.varieties_count || 0).toLocaleString()} accessions
          </p>
        </div>
      `);
      marker.addTo(markersRef.current!);
    });
  }, [regions, seedBanks, selectedRegionId, onRegionClick]);

  useEffect(() => {
    if (!mapRef.current || !selectedRegionId) return;
    const region = regions.find((r) => String(r.id) === selectedRegionId);
    if (region && typeof region.latitude === "number" && typeof region.longitude === "number") {
      mapRef.current.setView([region.latitude, region.longitude], 8, {
        animate: true,
      });
    }
  }, [selectedRegionId, regions]);

  return (
    <div className="relative" style={{ height }}>
      <div ref={containerRef} className="h-full w-full rounded-[2px]" />
      {showLegend && !mini && (
        <div className="absolute bottom-5 left-5 z-[1000] rounded-[2px] border border-line bg-bone/95 p-4 backdrop-blur">
          <h4 className="mb-2.5 font-mono text-[9px] font-semibold uppercase tracking-label text-ink-mute">
            Primary stress
          </h4>
          <div className="space-y-1.5">
            {[
              { stress: "drought", color: "#A4502A", label: "Drought" },
              { stress: "flood", color: "#3F6C7A", label: "Flood" },
              { stress: "salinity", color: "#6F8F86", label: "Salinity" },
              { stress: "heat", color: "#C4762B", label: "Heat" },
              { stress: "cold", color: "#6E6E93", label: "Cold" },
            ].map((item) => (
              <div key={item.stress} className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-[11px] text-ink-soft">{item.label}</span>
              </div>
            ))}
            <div className="mt-2 border-t border-line pt-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-[1px] bg-earth-600" />
                <span className="text-[11px] text-ink-soft">Seed bank</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
