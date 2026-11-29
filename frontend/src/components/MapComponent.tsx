"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getStressColor } from "./StressIcon";
import { ClimateRegion, SeedBank } from "@/types";

export interface RegionMarkerOverride {
  color?: string;
  badge?: string;
}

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
  regionOverrides?: Record<string, RegionMarkerOverride>;
  legendTitle?: string;
  legendItems?: { label: string; color: string }[];
  showHeatmap?: boolean;
}

const STRESS_LEGEND = [
  { stress: "drought", color: "#ef4444", label: "Drought" },
  { stress: "flood", color: "#3b82f6", label: "Flood" },
  { stress: "salinity", color: "#06b6d4", label: "Salinity" },
  { stress: "heat", color: "#f97316", label: "Heat" },
  { stress: "cold", color: "#a855f7", label: "Cold" },
];

/* ── Stress colour palette (consistent with STRESS_LEGEND) ── */
const STRESS_RGBA: Record<string, [number, number, number]> = {
  drought: [239, 68, 68],
  flood: [59, 130, 246],
  salinity: [6, 182, 212],
  heat: [249, 115, 22],
  cold: [168, 85, 247],
};

type HeatPoint = { lat: number; lng: number; stress: string; score: number };

/* ── Pure-Leaflet canvas heatmap – no extra package needed ── */
function buildHeatLayer(points: HeatPoint[], opts: { radius?: number; opacity?: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layer: any = {
    _map: null as L.Map | null,
    _canvas: null as HTMLCanvasElement | null,
    _points: points,
    _opts: opts,

    addTo(map: L.Map) {
      this._map = map;
      const pane = map.getPane("overlayPane")!;
      const canvas = document.createElement("canvas");
      canvas.style.cssText =
        "position:absolute;top:0;left:0;pointer-events:none;z-index:400;";
      pane.appendChild(canvas);
      this._canvas = canvas;
      this._resize();
      map.on("moveend zoomend resize", this._reset, this);
      this._reset();
      return this;
    },

    remove() {
      if (this._map) {
        this._map.off("moveend zoomend resize", this._reset, this);
        this._map = null;
      }
      if (this._canvas) {
        this._canvas.remove();
        this._canvas = null;
      }
    },

    _resize() {
      if (!this._map || !this._canvas) return;
      const size = this._map.getSize();
      this._canvas.width = size.x;
      this._canvas.height = size.y;
    },

    _reset() {
      const map: L.Map = this._map;
      const canvas: HTMLCanvasElement = this._canvas;
      if (!map || !canvas) return;
      this._resize();
      const topLeft = map.containerPointToLayerPoint([0, 0] as [number, number]);
      L.DomUtil.setPosition(canvas, topLeft);

      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const radius: number = this._opts?.radius ?? 80;

      /* ── Pass 1: draw glow blobs per stress type with additive blending ── */
      ctx.globalCompositeOperation = "lighter";

      // Group by stress so each type renders in one pass, colours stay pure
      const byStress: Record<string, HeatPoint[]> = {};
      (this._points as HeatPoint[]).forEach((pt) => {
        const key = pt.stress || "drought";
        (byStress[key] = byStress[key] ?? []).push(pt);
      });

      Object.entries(byStress).forEach(([stress, pts]) => {
        const rgb = STRESS_RGBA[stress] ?? [180, 180, 180];
        pts.forEach((pt) => {
          const pixel = map.latLngToContainerPoint([pt.lat, pt.lng] as [number, number]);
          const score = Math.min(1, Math.max(0.1, pt.score));
          const r = Math.max(24, Math.round(radius * (0.5 + 0.5 * score)));
          const alpha = 0.18 + 0.22 * score; // keep low so additive blending stays vibrant
          const grad = ctx.createRadialGradient(pixel.x, pixel.y, 0, pixel.x, pixel.y, r);
          grad.addColorStop(0,   `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(2)})`);
          grad.addColorStop(0.3, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(alpha * 0.6).toFixed(2)})`);
          grad.addColorStop(1,   `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
          ctx.beginPath();
          ctx.arc(pixel.x, pixel.y, r, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        });
      });

      /* ── Pass 2: restore default compositing ── */
      ctx.globalCompositeOperation = "source-over";
    },
  };
  return layer;
}

/* ═══════════════════════════════════════════════════════════ */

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
  regionOverrides,
  legendTitle,
  legendItems,
  showHeatmap = false,
}: MapComponentProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const heatLayerRef = useRef<any>(null);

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

  /* ── Heatmap layer: add/remove when showHeatmap or regions change ── */
  useEffect(() => {
    if (!mapRef.current) return;

    // Remove existing heat layer
    if (heatLayerRef.current) {
      heatLayerRef.current.remove();
      heatLayerRef.current = null;
    }

    if (showHeatmap && regions.length > 0) {
      const points = regions
        .filter((r) => typeof r.latitude === "number" && typeof r.longitude === "number")
        .map((r) => ({
          lat: r.latitude as number,
          lng: r.longitude as number,
          stress: r.primary_stress || "drought",
          score: typeof r.vulnerability_score === "number" ? r.vulnerability_score / 10 : 0.6,
        }));

      const layer = buildHeatLayer(points, { radius: 70, opacity: 0.52 });
      layer.addTo(mapRef.current!);
      heatLayerRef.current = layer;
    }
  }, [showHeatmap, regions]);

  /* ── Markers: hide when heatmap is active ── */
  useEffect(() => {
    if (!mapRef.current || !markersRef.current) return;
    markersRef.current.clearLayers();

    if (showHeatmap) return; // markers hidden in heatmap mode

    regions.forEach((region) => {
      const lat = region.latitude;
      const lon = region.longitude;
      if (typeof lat !== "number" || typeof lon !== "number") return;

      const override = regionOverrides?.[String(region.id)];
      const color = override?.color || getStressColor(region.primary_stress || "");
      const badge = override?.badge || (region.primary_stress || "").toUpperCase();
      const isSelected = String(region.id) === selectedRegionId;

      const icon = L.divIcon({
        className: "custom-marker",
        html: `<div style="
          width: ${isSelected ? "20px" : "14px"};
          height: ${isSelected ? "20px" : "14px"};
          background-color: ${color};
          border: 2px solid white;
          border-radius: 50%;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3)${isSelected ? ", 0 0 0 4px " + color + "40" : ""};
          transition: all 0.2s;
        "></div>`,
        iconSize: [isSelected ? 20 : 14, isSelected ? 20 : 14],
        iconAnchor: [isSelected ? 10 : 7, isSelected ? 10 : 7],
      });

      const marker = L.marker([lat, lon], { icon });

      marker.bindPopup(`
        <div style="min-width: 200px; font-family: Inter, sans-serif;">
          <h3 style="margin: 0 0 4px; font-size: 14px; font-weight: 700; color: #064e3b;">
            ${region.name || "Unknown Region"}
          </h3>
          <p style="margin: 0 0 8px; font-size: 12px; color: #6b7280;">
            ${region.district || ""}, ${region.state || ""}
          </p>
          <div style="display: flex; gap: 8px; margin-bottom: 8px;">
            <span style="
              display: inline-flex; align-items: center; gap: 4px;
              padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600;
              background: ${color}20; color: ${color};
            ">
              ● ${badge}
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
          width: 18px; height: 18px;
          background-color: #a16e2d;
          border: 2px solid white;
          border-radius: 4px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          display: flex; align-items: center; justify-content: center;
          font-size: 10px; color: white; font-weight: bold;
        ">🏛</div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = L.marker([lat, lon], { icon });
      marker.bindPopup(`
        <div style="min-width: 180px; font-family: Inter, sans-serif;">
          <h3 style="margin: 0 0 4px; font-size: 13px; font-weight: 700; color: #845824;">
            🏛 ${bank.name}
          </h3>
          <p style="margin: 0 0 4px; font-size: 11px; color: #6b7280;">${bank.organization || ""}</p>
          <p style="margin: 0 0 4px; font-size: 11px; color: #6b7280;">${bank.district || ""}, ${bank.state || ""}</p>
          <p style="margin: 0; font-size: 11px; color: #374151; font-weight: 600;">
            ${(bank.varieties_count || 0).toLocaleString()} accessions
          </p>
        </div>
      `);
      marker.addTo(markersRef.current!);
    });
  }, [regions, seedBanks, selectedRegionId, onRegionClick, regionOverrides, showHeatmap]);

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
      <div ref={containerRef} className="h-full w-full rounded-xl" />

      {/* Standard legend (marker mode) */}
      {showLegend && !mini && !showHeatmap && (
        <div className="absolute bottom-4 left-4 z-[1000] rounded-xl bg-white/95 p-4 shadow-lg backdrop-blur-sm">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            {legendTitle || "Stress Types"}
          </h4>
          <div className="space-y-1.5">
            {(legendItems || STRESS_LEGEND).map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full border border-white shadow-sm"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-xs font-medium text-gray-700">
                  {item.label}
                </span>
              </div>
            ))}
            {!legendItems && (
              <div className="mt-2 border-t border-gray-200 pt-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-3 w-3 items-center justify-center rounded-sm bg-earth-500 text-[6px] text-white">
                    🏛
                  </span>
                  <span className="text-xs font-medium text-gray-700">
                    Seed Bank
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Heatmap legend */}
      {showLegend && !mini && showHeatmap && (
        <div className="absolute bottom-4 left-4 z-[1000] rounded-xl bg-white/95 p-4 shadow-lg backdrop-blur-sm">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            Stress Heatmap
          </h4>
          <div className="space-y-1.5">
            {STRESS_LEGEND.map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <span
                  className="h-3 w-10 rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${item.color}99, ${item.color}00)`,
                    border: `1px solid ${item.color}40`,
                  }}
                />
                <span className="text-xs font-medium text-gray-700">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-gray-400 leading-tight">
            Intensity reflects vulnerability score
          </p>
        </div>
      )}
    </div>
  );
}
