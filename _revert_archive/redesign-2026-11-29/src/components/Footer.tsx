import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const platform = [
  { href: "/varieties", label: "Seed catalogue" },
  { href: "/map", label: "Climate map" },
  { href: "/recommend", label: "Recommendations" },
  { href: "/report", label: "Regional report" },
  { href: "/gaps", label: "Gap radar" },
  { href: "/dashboard", label: "Dashboard" },
];

const sources = [
  "Genesys / IRRI rice landraces",
  "IMD rainfall normals",
  "SoilGrids calibration",
  "DataMeet district boundaries",
  "ICRISAT reference data",
  "NBPGR gene-bank context",
];

export default function Footer() {
  return (
    <footer className="border-t border-line bg-bone">
      <div className="shell">
        <div className="grid gap-14 py-16 md:grid-cols-12 md:py-20">
          <div className="md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-3">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="text-ink"
              >
                <path d="M12 21V10.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                <path
                  d="M12 11C12 7.5 9.4 5 5.8 4.8c-.2 3.8 2.4 6.2 6.2 6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path
                  d="M12 13.2c3.8 0 6.4-2.4 6.2-6.2-3.6.2-6.2 2.7-6.2 6.2Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-mono text-sm font-semibold tracking-[0.22em] text-ink">
                FIELDSYNC
              </span>
            </Link>
            <p className="mt-6 max-w-sm font-display text-2xl font-normal leading-snug tracking-tight text-ink">
              Seed → trait → environment → climate → evidence → recommendation.
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-soft">
              A geospatial record of India&apos;s traditional crop diversity,
              matched to the climate stresses its districts actually face —
              with abstention when the evidence is not there.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="eyebrow">Platform</h3>
            <ul className="mt-5 space-y-3">
              {platform.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group inline-flex items-center gap-1.5 text-sm text-ink-soft transition-colors hover:text-ink"
                  >
                    {item.label}
                    <ArrowUpRight
                      size={12}
                      className="opacity-0 transition-opacity group-hover:opacity-60"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="eyebrow">Reference &amp; calibration sources</h3>
            <ul className="mt-5 space-y-3">
              {sources.map((source) => (
                <li
                  key={source}
                  className="flex items-baseline justify-between gap-4 border-b border-line/60 pb-2 text-sm text-ink-soft"
                >
                  <span>{source}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-ink-mute">
              Records carry provenance labels. Observed accessions are cited;
              modelled coverage is stated as modelled. National gene-bank
              figures are labelled as national context, not platform inventory.
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-line py-7 font-mono text-[10px] uppercase tracking-label text-ink-mute md:flex-row md:items-center">
          <p>ESTS 2 Hackathon · Problem statement 1803 · MIT licensed</p>
          <p>© {new Date().getFullYear()} FieldSync India</p>
        </div>
      </div>
    </footer>
  );
}