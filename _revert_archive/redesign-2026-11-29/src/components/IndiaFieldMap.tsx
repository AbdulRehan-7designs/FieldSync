"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchMapData } from "@/lib/api";
import type { GeoJSONFeature } from "@/types";

const STRESS_COLORS: Record<string, string> = {
  drought: "#C4762B",
  flood: "#5B8496",
  salinity: "#7FA396",
  heat: "#B4552D",
  cold: "#8B8FB5",
};

interface FieldPoint {
  lon: number;
  lat: number;
  color: string;
  name: string;
  state: string;
  stress: string;
  matched: number;
  priority: boolean;
}

interface HoverState {
  x: number;
  y: number;
  point: FieldPoint;
}

function toPoint(feature: GeoJSONFeature): FieldPoint | null {
  const [lon, lat] = feature.geometry?.coordinates ?? [];
  if (typeof lon !== "number" || typeof lat !== "number") return null;
  const props = feature.properties || {};
  const stress = String(props.primary_stress || "").toLowerCase();
  return {
    lon,
    lat,
    color: STRESS_COLORS[stress] || "#8C8674",
    name: String(props.district || props.name || "Unknown district"),
    state: String(props.state || ""),
    stress: stress ? stress.charAt(0).toUpperCase() + stress.slice(1) : "Unclassified",
    matched: Number(props.matched_variety_count || 0),
    priority: Boolean(props.research_priority),
  };
}

export default function IndiaFieldMap() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointsRef = useRef<FieldPoint[]>([]);
  const [points, setPoints] = useState<FieldPoint[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hover, setHover] = useState<HoverState | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    fetchMapData()
      .then((data) => {
        if (cancelled) return;
        const parsed = data.regions.features
          .map(toPoint)
          .filter((p): p is FieldPoint => p !== null);
        pointsRef.current = parsed;
        setPoints(parsed);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const stressCounts = useMemo(() => {
    const counts = new Map<string, number>();
    points.forEach((point) => {
      counts.set(point.stress, (counts.get(point.stress) || 0) + 1);
    });
    return counts;
  }, [points]);

  const project = useCallback((width: number, height: number) => {
    const lonMin = 67.5;
    const lonMax = 97.8;
    const latMin = 7.5;
    const latMax = 37.5;
    const midLat = ((latMin + latMax) / 2) * (Math.PI / 180);
    const lonSpan = (lonMax - lonMin) * Math.cos(midLat);
    const latSpan = latMax - latMin;
    const scale = Math.min((width * 0.9) / lonSpan, (height * 0.9) / latSpan);
    const offsetX = (width - lonSpan * scale) / 2;
    const offsetY = (height - latSpan * scale) / 2;
    return (lon: number, lat: number): [number, number] => [
      offsetX + (lon - lonMin) * Math.cos(midLat) * scale,
      offsetY + (latMax - lat) * scale,
    ];
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let frame = 0;
    let start: number | null = null;

    const draw = (progress: number) => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(rect.width, 320);
      const height = Math.max(rect.height, 320);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const projector = project(width, height);
      const sorted = pointsRef.current;

      sorted.forEach((point, index) => {
        const [x, y] = projector(point.lon, point.lat);
        const slice = index / Math.max(sorted.length - 1, 1);
        if (slice > progress + 0.08) return;
        const reveal = Math.min(1, Math.max(0, (progress + 0.08 - slice) * 5));
        const isPriority = point.priority;
        ctx.globalAlpha = 0.34 * reveal + (isPriority ? 0.2 : 0);
        ctx.fillStyle = point.color;
        ctx.beginPath();
        ctx.arc(x, y, isPriority ? 2.1 : 1.6, 0, Math.PI * 2);
        ctx.fill();

        if (point.matched > 1500) {
          ctx.globalAlpha = 0.12 * reveal;
          ctx.beginPath();
          ctx.arc(x, y, 4.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    };

    const animate = (timestamp: number) => {
      if (start === null) start = timestamp;
      const elapsed = timestamp - start;
      const progress = reduced ? 1 : Math.min(elapsed / 1350, 1);
      draw(progress);
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      }
    };

    draw(reduced ? 1 : 0);
    if (!reduced) frame = requestAnimationFrame(animate);

    const observer = new ResizeObserver(() => draw(1));
    observer.observe(container);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [project, status, points.length]);

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (status !== "ready" || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const projector = project(rect.width, rect.height);
    let nearest: FieldPoint | null = null;
    let best = 13;
    for (const point of pointsRef.current) {
      const [x, y] = projector(point.lon, point.lat);
      const distance = Math.hypot(x - px, y - py);
      if (distance < best) {
        best = distance;
        nearest = point;
      }
    }
    setHover(
      nearest
        ? {
            x: Math.min(px + 14, rect.width - 190),
            y: Math.max(py - 12, 8),
            point: nearest,
          }
        : null
    );
  };

  if (status === "error") {
    return (
      <div className="flex h-[420px] flex-col items-center justify-center rounded-[3px] border border-bone/15 bg-primary-950/40 px-8 text-center">
        <p className="font-display text-xl text-bone">District field unavailable</p>
        <p className="mt-2 max-w-xs text-sm text-bone/55">
          The map API could not be reached. No substitute visual is shown.
        </p>
        <button
          type="button"
          onClick={() => setAttempt((value) => value + 1)}
          className="mt-5 border border-bone/30 px-4 py-2 font-mono text-[10px] uppercase tracking-label text-bone transition-colors hover:bg-bone/10"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        onMouseMove={handleMove}
        onMouseLeave={() => setHover(null)}
        onClick={() => router.push("/map")}
        className="relative h-[380px] w-full cursor-crosshair overflow-hidden rounded-[3px] border border-bone/12 bg-primary-950/35 sm:h-[440px]"
        role="img"
        aria-label="Field of 735 Indian districts positioned by coordinates and coloured by primary climate stress"
      >
        {status === "loading" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-bone/60" />
            <span className="font-mono text-[10px] uppercase tracking-label text-bone/45">
              Plotting district field
            </span>
          </div>
        ) : (
          <canvas ref={canvasRef} className="absolute inset-0" aria-hidden="true" />
        )}

        {status === "ready" && (
          <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-earth-300" />
            <span className="font-mono text-[9px] uppercase tracking-label text-bone/55">
              {points.length} districts · live coordinates
            </span>
          </div>
        )}

        {hover && (
          <div
            className="pointer-events-none absolute z-20 w-[176px] rounded-[2px] border border-line bg-bone px-3 py-2.5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)]"
            style={{ left: hover.x, top: hover.y }}
          >
            <p className="font-mono text-[8.5px] uppercase tracking-label text-ink-mute">
              {hover.point.state || "District"}
            </p>
            <p className="mt-0.5 font-display text-sm leading-tight text-ink">
              {hover.point.name}
            </p>
            <div className="mt-1.5 flex items-center justify-between border-t border-line/70 pt-1.5">
              <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-soft">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: hover.point.color }}
                />
                {hover.point.stress}
              </span>
              <span className="font-mono text-[9px] tabular-nums text-ink-mute">
                {hover.point.matched.toLocaleString("en-IN")} matches
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {["Drought", "Flood", "Salinity", "Heat", "Cold"].map((stress) => (
          <span
            key={stress}
            className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-bone/55"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: STRESS_COLORS[stress.toLowerCase()] }}
            />
            {stress}
            {stressCounts.get(stress) ? (
              <span className="text-bone/30">{stressCounts.get(stress)}</span>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}