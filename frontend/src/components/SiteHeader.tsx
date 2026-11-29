"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sprout, Map, Search, BarChart3, Lightbulb, Leaf, Menu,
  Radar, ClipboardList, Columns3, Landmark, Sparkles, X,
  Wheat, TrendingUp, PenLine, ChevronDown, MoreHorizontal,
} from "lucide-react";

/* Primary links always visible in desktop nav */
const primaryLinks = [
  { href: "/varieties",    label: "Varieties",       icon: Search },
  { href: "/map",          label: "Climate Map",     icon: Map },
  { href: "/area-search",  label: "Area Search",     icon: PenLine },
  { href: "/recommend",    label: "Recommend",       icon: Lightbulb },
  { href: "/intercrop",    label: "Intercrop",       icon: Wheat },
  { href: "/insights",     label: "Insights",        icon: TrendingUp },
];

/* Overflow links shown in "More" dropdown */
const moreLinks = [
  { href: "/compare",      label: "Compare",         icon: Columns3 },
  { href: "/seed-banks",   label: "Seed Banks",      icon: Landmark },
  { href: "/gaps",         label: "Gap Radar",       icon: Radar },
  { href: "/report",       label: "Report",          icon: ClipboardList },
  { href: "/assistant",    label: "Ask FieldSync",   icon: Sparkles },
  { href: "/dashboard",    label: "Dashboard",       icon: BarChart3 },
];

const allLinks = [...primaryLinks, ...moreLinks];

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export default function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  /* Close mobile menu on route change */
  useEffect(() => { setMobileOpen(false); setMoreOpen(false); }, [pathname]);

  /* Close "More" dropdown when clicking outside */
  useEffect(() => {
    if (!moreOpen) return;
    const handler = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [moreOpen]);

  /* Keyboard close */
  useEffect(() => {
    if (!mobileOpen && !moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMobileOpen(false); setMoreOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, moreOpen]);

  const moreActive = moreLinks.some((l) => isActivePath(pathname, l.href));

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200/80 bg-white/80 backdrop-blur-lg">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8"
      >
        {/* Logo */}
        <Link href="/" className="group flex shrink-0 items-center gap-2" aria-label="FieldSync India home">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 shadow-md shadow-primary-200 transition-transform group-hover:scale-105">
            <Leaf className="h-6 w-6 text-white" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold leading-tight text-gray-900">
              Field<span className="text-primary-600">Sync</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-gray-500">India</span>
          </div>
        </Link>

        {/* Desktop nav */}
        <div className="hidden items-center gap-0.5 md:flex">
          {/* Primary links */}
          {primaryLinks.map((link) => {
            const Icon = link.icon;
            const active = isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                title={link.label}
                aria-current={active ? "page" : undefined}
                className={`group flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-all ${
                  active
                    ? "bg-primary-50 text-primary-700"
                    : "text-gray-600 hover:bg-primary-50 hover:text-primary-700"
                }`}
              >
                <Icon
                  size={16}
                  aria-hidden="true"
                  className={active ? "text-primary-500" : "text-gray-400 transition-colors group-hover:text-primary-500"}
                />
                <span className="hidden lg:inline">{link.label}</span>
              </Link>
            );
          })}

          {/* More dropdown */}
          <div ref={moreRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-haspopup="true"
              aria-expanded={moreOpen}
              className={`group flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-all ${
                moreActive
                  ? "bg-primary-50 text-primary-700"
                  : "text-gray-600 hover:bg-primary-50 hover:text-primary-700"
              }`}
            >
              <MoreHorizontal size={16} className={moreActive ? "text-primary-500" : "text-gray-400 group-hover:text-primary-500"} />
              <span className="hidden lg:inline">More</span>
              <ChevronDown
                size={13}
                className={`hidden transition-transform lg:block ${moreOpen ? "rotate-180" : ""} ${
                  moreActive ? "text-primary-500" : "text-gray-400"
                }`}
              />
            </button>

            {moreOpen && (
              <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-gray-100 bg-white py-2 shadow-xl">
                {moreLinks.map((link) => {
                  const Icon = link.icon;
                  const active = isActivePath(pathname, link.href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMoreOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-primary-50 text-primary-700"
                          : "text-gray-700 hover:bg-gray-50 hover:text-primary-700"
                      }`}
                    >
                      <Icon size={15} className={active ? "text-primary-500" : "text-gray-400"} />
                      {link.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Mobile hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          className="flex items-center justify-center rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 md:hidden"
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </nav>

      {/* Mobile drawer — full list */}
      <div
        id="mobile-navigation"
        hidden={!mobileOpen}
        className="border-t border-gray-200 bg-white md:hidden"
      >
        <div className="grid gap-1 px-4 py-3 sm:px-6">
          {allLinks.map((link) => {
            const Icon = link.icon;
            const active = isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? "bg-primary-50 text-primary-700" : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <Icon size={18} className={active ? "text-primary-500" : "text-gray-400"} />
                {link.label}
              </Link>
            );
          })}
        </div>
      </div>
    </header>
  );
}
