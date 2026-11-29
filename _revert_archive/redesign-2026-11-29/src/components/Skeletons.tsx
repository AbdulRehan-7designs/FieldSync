import React from "react";

export function SkeletonText({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="skeleton h-3"
          style={{ width: index === lines - 1 ? "62%" : index % 2 ? "92%" : "100%" }}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div className={`card p-5 ${className}`} aria-hidden="true">
      <div className="skeleton h-2.5 w-20" />
      <div className="skeleton mt-4 h-5 w-3/4" />
      <div className="mt-2 skeleton h-3 w-1/3" />
      <div className="mt-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="skeleton h-2.5 w-16" />
          <div className="skeleton h-2.5 w-24" />
        </div>
        <div className="flex items-center justify-between">
          <div className="skeleton h-2.5 w-14" />
          <div className="skeleton h-2.5 w-20" />
        </div>
        <div className="flex items-center justify-between">
          <div className="skeleton h-2.5 w-20" />
          <div className="skeleton h-2.5 w-16" />
        </div>
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
        <div className="skeleton h-2.5 w-16" />
        <div className="skeleton h-2.5 w-10" />
      </div>
    </div>
  );
}

export function SkeletonTable({
  rows = 6,
  className = "",
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={`card overflow-hidden ${className}`} aria-hidden="true">
      <div className="border-b border-line px-5 py-4">
        <div className="skeleton h-3 w-40" />
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-6 border-b border-line/60 px-5 py-4 last:border-0"
        >
          <div className="skeleton h-3 w-6" />
          <div className="skeleton h-3 flex-1" />
          <div className="skeleton h-3 w-24" />
          <div className="skeleton h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonChart({
  height = 260,
  className = "",
}: {
  height?: number;
  className?: string;
}) {
  return (
    <div className={`card p-5 ${className}`} aria-hidden="true">
      <div className="skeleton h-3 w-36" />
      <div className="mt-2 skeleton h-2.5 w-52" />
      <div className="mt-6 flex items-end gap-3" style={{ height }}>
        {[42, 58, 36, 74, 52, 66, 30, 60].map((value, index) => (
          <div
            key={index}
            className="skeleton flex-1"
            style={{ height: `${value}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function SkeletonMap({ height = 420 }: { height?: number }) {
  return (
    <div
      className="relative overflow-hidden rounded-[3px] border border-line bg-ivory"
      style={{ height }}
      aria-hidden="true"
    >
      <div className="hairline-grid absolute inset-0 opacity-60" />
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3">
        <div className="h-2 w-2 animate-pulse rounded-full bg-primary-500" />
        <span className="font-mono text-[10px] uppercase tracking-label text-ink-mute">
          Loading district field
        </span>
      </div>
      <div className="skeleton absolute bottom-4 left-4 h-20 w-44" />
    </div>
  );
}

export function SkeletonProfile({ className = "" }: { className?: string }) {
  return (
    <div className={`space-y-6 ${className}`} aria-hidden="true">
      <div className="card p-6">
        <div className="flex items-center gap-4">
          <div className="skeleton h-14 w-14 rounded-full" />
          <div className="flex-1">
            <div className="skeleton h-5 w-52" />
            <div className="mt-2 skeleton h-3 w-32" />
          </div>
        </div>
        <div className="mt-6">
          <SkeletonText lines={3} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}