"use client";

/**
 * PolygonDrawMap
 * ──────────────
 * Leaflet map with a custom polygon-draw mode (no extra package).
 * - Click "Draw Area" -> click to place vertices (dots connect live)
 * - Close & process by: clicking the first dot (when >= 3 points), double-clicking,
 *   or clicking the "Finish & Analyze" button (via finishTrigger prop)
 * - Runs accurate ray-casting point-in-polygon against ClimateRegion points
 * - Keeps the finished polygon visible until clearTrigger increments or Clear is clicked
 */

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ClimateRegion } from "@/types";
import { getStressColor } from "@/components/StressIcon";

export interface PolygonDrawMapProps {
  regions: ClimateRegion[];
  drawMode: boolean;
  finishTrigger?: number;
  clearTrigger?: number;
  onVertexCountChange?: (count: number) => void;
  onPolygonResult: (regions: ClimateRegion[]) => void;
  height?: string;
}

/** Ray-casting point-in-polygon: ring is array of [lat, lng] */
function pointInPolygon(lat: number, lng: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const latI = ring[i][0];
    const lngI = ring[i][1];
    const latJ = ring[j][0];
    const lngJ = ring[j][1];

    const intersect =
      lngI > lng !== lngJ > lng &&
      lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI;
    if (intersect) inside = !inside;
  }
  return inside;
}

export default function PolygonDrawMap({
  regions,
  drawMode,
  finishTrigger = 0,
  clearTrigger = 0,
  onVertexCountChange,
  onPolygonResult,
  height = "520px",
}: PolygonDrawMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const drawLayerRef = useRef<L.LayerGroup | null>(null);

  const verticesRef = useRef<[number, number][]>([]);
  const drawModeRef = useRef(drawMode);
  const regionsRef = useRef(regions);
  const onPolygonResultRef = useRef(onPolygonResult);
  const onVertexCountChangeRef = useRef(onVertexCountChange);

  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);

  useEffect(() => {
    regionsRef.current = regions;
  }, [regions]);

  useEffect(() => {
    onPolygonResultRef.current = onPolygonResult;
  }, [onPolygonResult]);

  useEffect(() => {
    onVertexCountChangeRef.current = onVertexCountChange;
  }, [onVertexCountChange]);

  const redrawInProgress = () => {
    const layer = drawLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const ring = verticesRef.current;
    if (ring.length === 0) return;

    // Connecting lines between placed dots
    if (ring.length >= 2) {
      L.polyline(ring, {
        color: "#7c3aed",
        weight: 2.5,
      }).addTo(layer);
    }

    // Dashed closing preview line from last dot back to first dot
    if (ring.length >= 3) {
      L.polyline([ring[ring.length - 1], ring[0]], {
        color: "#7c3aed",
        weight: 2,
        dashArray: "5 5",
        opacity: 0.7,
      }).addTo(layer);

      L.polygon(ring, {
        color: "#7c3aed",
        weight: 0,
        fillColor: "#7c3aed",
        fillOpacity: 0.08,
      }).addTo(layer);
    }

    // Vertex dots (first dot is highlighted and clickable to close when >= 3 points)
    ring.forEach((pt, idx) => {
      const isFirst = idx === 0 && ring.length >= 3;
      const dot = L.circleMarker(pt, {
        radius: isFirst ? 8 : 5,
        color: isFirst ? "#4c1d95" : "#ffffff",
        fillColor: isFirst ? "#a855f7" : "#7c3aed",
        fillOpacity: 1,
        weight: 2,
      }).addTo(layer);

      if (isFirst) {
        dot.bindTooltip("Click to close & analyze", { direction: "top" });
        dot.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          completePolygon();
        });
      }
    });
  };

  const completePolygon = () => {
    const layer = drawLayerRef.current;
    const ring = verticesRef.current;
    if (!layer || ring.length < 3) return;

    const closedRing = [...ring];
    verticesRef.current = [];
    onVertexCountChangeRef.current?.(0);

    // Draw final filled polygon
    layer.clearLayers();
    L.polygon(closedRing, {
      color: "#7c3aed",
      fillColor: "#7c3aed",
      fillOpacity: 0.14,
      weight: 2.5,
    }).addTo(layer);

    closedRing.forEach((pt) => {
      L.circleMarker(pt, {
        radius: 4,
        color: "#ffffff",
        fillColor: "#7c3aed",
        fillOpacity: 1,
        weight: 1.5,
      }).addTo(layer);
    });

    const matched = regionsRef.current.filter(
      (r) =>
        typeof r.latitude === "number" &&
        typeof r.longitude === "number" &&
        pointInPolygon(r.latitude, r.longitude, closedRing)
    );
    onPolygonResultRef.current(matched);
  };

  /* ── Init map once ── */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [22.5, 82.5],
      zoom: 5,
      doubleClickZoom: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    drawLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (!drawModeRef.current) return;
      const latlng: [number, number] = [e.latlng.lat, e.latlng.lng];
      const prev = verticesRef.current;
      // Avoid duplicate point on rapid double-click
      if (prev.length > 0) {
        const last = prev[prev.length - 1];
        if (Math.abs(last[0] - latlng[0]) < 1e-5 && Math.abs(last[1] - latlng[1]) < 1e-5) {
          return;
        }
      }
      verticesRef.current = [...prev, latlng];
      onVertexCountChangeRef.current?.(verticesRef.current.length);
      redrawInProgress();
    });

    map.on("dblclick", (e: L.LeafletMouseEvent) => {
      if (!drawModeRef.current) return;
      L.DomEvent.preventDefault(e.originalEvent);
      if (verticesRef.current.length >= 3) {
        completePolygon();
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Draw region markers when regions change ── */
  useEffect(() => {
    if (!mapRef.current || !markersRef.current) return;
    markersRef.current.clearLayers();
    regions.forEach((r) => {
      if (typeof r.latitude !== "number" || typeof r.longitude !== "number") return;
      const color = getStressColor(r.primary_stress || "");
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:11px;height:11px;background:${color};border:2px solid white;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.25)"></div>`,
        iconSize: [11, 11],
        iconAnchor: [5, 5],
      });
      const m = L.marker([r.latitude, r.longitude], { icon });
      m.bindPopup(
        `<b>${r.name}</b><br/>${r.district}, ${r.state}<br/><small>${r.primary_stress?.toUpperCase()}</small>`
      );
      m.addTo(markersRef.current!);
    });
  }, [regions]);

  /* ── Update cursor & doubleClickZoom when drawMode changes ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const container = map.getContainer();
    container.style.cursor = drawMode ? "crosshair" : "";
    if (drawMode) {
      map.doubleClickZoom.disable();
    } else {
      map.doubleClickZoom.enable();
    }
  }, [drawMode]);

  /* ── Finish trigger from parent button ── */
  useEffect(() => {
    if (finishTrigger > 0 && verticesRef.current.length >= 3) {
      completePolygon();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishTrigger]);

  /* ── Clear trigger from parent button ── */
  useEffect(() => {
    if (clearTrigger > 0 && drawLayerRef.current) {
      drawLayerRef.current.clearLayers();
      verticesRef.current = [];
      onVertexCountChangeRef.current?.(0);
    }
  }, [clearTrigger]);

  return <div ref={containerRef} style={{ height }} className="w-full rounded-xl" />;
}
