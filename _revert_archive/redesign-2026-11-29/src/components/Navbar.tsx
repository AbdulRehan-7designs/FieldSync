"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";

const links = [
  { href: "/#product", label: "Product" },
  { href: "/varieties", label: "Data" },
  { href: "/report", label: "Evidence" },
  { href: "/map", label: "Climate" },
  { href: "/#about", label: "About" },
];

const drawerLinks = [
  ...links,
  { href: "/recommend", label: "Recommendations" },
  { href: "/gaps", label: "Gap Radar" },
  { href: "/dashboard", label: "Dashboard" },
];

function SeedMark({ light }: { light: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={light ? "text-bone" : "text-ink"}
    >
      <path
        d="M12 21V10.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M12 11C12 7.5 9.4 5 5.8 4.8c-.2 3.8 2.4 6.2 6.2 6.2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M12 13.2c3.8 0 6.4-2.4 6.2-6.2-3.6.2-6.2 2.7-6.2 6.2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeHash, setActiveHash] = useState<string>("/#product");

  const onHome = pathname === "/";
  const transparent = onHome && !scrolled && !open;
  const light = transparent;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!onHome) return;
    const ids = ["product", "about"];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!elements.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveHash(`/#${entry.target.id}`);
        });
      },
      { rootMargin: "-40% 0px -50% 0px" }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [onHome, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isActive = useCallback(
    (href: string) => {
      if (href.startsWith("/#")) return onHome && activeHash === href;
      return pathname === href || pathname.startsWith(href + "/");
    },
    [activeHash, onHome, pathname]
  );

  const scrollToHash = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (!href.startsWith("/#")) return;
    const id = href.slice(2);
    if (onHome) {
      event.preventDefault();
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ease-editorial ${
          transparent
            ? "border-b border-transparent bg-transparent py-1"
            : "border-b border-line bg-bone/90 py-0 shadow-[0_10px_30px_-24px_rgba(28,27,23,0.35)] backdrop-blur-md"
        }`}
      >
        <nav className="shell flex h-[72px] items-center justify-between">
          <Link href="/" className="group flex items-center gap-3">
            <SeedMark light={light} />
            <span className="flex flex-col leading-none">
              <span
                className={`font-mono text-[15px] font-semibold tracking-[0.22em] transition-colors ${
                  light ? "text-bone" : "text-ink"
                }`}
              >
                FIELDSYNC
              </span>
              <span
                className={`mt-1 font-mono text-[8.5px] uppercase tracking-[0.32em] transition-colors ${
                  light ? "text-bone/45" : "text-ink-mute"
                }`}
              >
                Seed intelligence · India
              </span>
            </span>
          </Link>

          <div className="hidden items-center gap-9 lg:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={(event) => scrollToHash(event, link.href)}
                data-active={isActive(link.href)}
                className={`nav-link ${
                  light ? "nav-link-light" : ""
                } ${isActive(link.href) ? (light ? "!text-bone" : "!text-ink") : ""}`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="hidden items-center gap-4 lg:flex">
            <Link
              href="/varieties"
              className={`inline-flex items-center gap-2 rounded-[2px] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                light
                  ? "border border-bone/35 text-bone hover:bg-bone hover:text-ink"
                  : "bg-ink text-bone hover:bg-primary-800"
              }`}
            >
              Explore
              <ArrowUpRight size={13} />
            </Link>
          </div>

          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className={`flex h-10 w-10 items-center justify-center rounded-[2px] border transition-colors lg:hidden ${
              light
                ? "border-bone/30 text-bone"
                : "border-line text-ink hover:border-ink/40"
            }`}
          >
            <Menu size={18} />
          </button>
        </nav>
      </header>

      {/* Fixed header overlaid on subpages: reserve its height in flow. */}
      {!onHome && <div aria-hidden className="h-[72px]" />}

      {/* Mobile drawer */}
      <div
        aria-hidden={!open}
        className={`fixed inset-0 z-[60] lg:hidden ${
          open ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <div
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-primary-950/60 backdrop-blur-[2px] transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
          className={`absolute right-0 top-0 flex h-full w-[86%] max-w-sm flex-col bg-bone transition-transform duration-400 ease-editorial ${
            open ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-6 py-5">
            <span className="font-mono text-[11px] uppercase tracking-label text-ink-mute">
              Index
            </span>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-line text-ink hover:border-ink/40"
            >
              <X size={16} />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto px-6 py-6">
            <ul>
              {drawerLinks.map((link, index) => (
                <li key={link.href} className="border-b border-line/70">
                  <Link
                    href={link.href}
                    onClick={(event) => {
                      scrollToHash(event, link.href);
                      setOpen(false);
                    }}
                    className="flex items-baseline justify-between py-4"
                  >
                    <span className="font-display text-2xl font-normal tracking-tight text-ink">
                      {link.label}
                    </span>
                    <span className="font-mono text-[10px] text-ink-mute">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-t border-line px-6 py-6">
            <Link
              href="/varieties"
              onClick={() => setOpen(false)}
              className="btn-primary w-full"
            >
              Explore FieldSync
              <ArrowUpRight size={14} />
            </Link>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-label text-ink-mute">
              ESTS 2 · Problem statement 1803
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}