import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import "./globals.css";
import { Heart, Leaf } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "FieldSync | Traditional Seed Varieties for Climate Resilience",
  description:
    "A data-driven platform mapping India's traditional seed varieties to climate-stressed regions. Preserving agricultural heritage for a resilient future.",
  keywords: [
    "agriculture",
    "India",
    "seeds",
    "climate resilience",
    "landraces",
    "traditional varieties",
    "drought tolerance",
    "food security",
  ],
};

const footerLinks = [
  { href: "/", label: "Home" },
  { href: "/varieties", label: "Explore Varieties" },
  { href: "/map", label: "Climate Map" },
  { href: "/recommend", label: "Recommendations" },
  { href: "/compare", label: "Compare" },
  { href: "/seed-banks", label: "Seed Banks" },
  { href: "/gaps", label: "Gap Radar" },
  { href: "/report", label: "Report" },
  { href: "/assistant", label: "Ask FieldSync" },
  { href: "/dashboard", label: "Dashboard" },
];

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex min-h-screen flex-col font-sans">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />

        <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>

        <footer className="border-t border-gray-200 bg-gradient-to-b from-gray-50 to-gray-100">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid gap-8 md:grid-cols-4">
              <div className="md:col-span-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700">
                    <Leaf className="h-6 w-6 text-white" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="text-lg font-bold text-gray-900">
                      Field<span className="text-primary-600">Sync</span> India
                    </span>
                  </div>
                </div>
                <p className="mt-4 max-w-md text-sm text-gray-600">
                  A data-driven platform mapping India&apos;s traditional seed
                  varieties to climate-stressed regions. Preserving agricultural
                  heritage for a resilient future through evidence-based
                  recommendations.
                </p>
              </div>

              <nav aria-label="Footer">
                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                  Platform
                </h3>
                <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 md:grid-cols-1">
                  {footerLinks.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-sm text-gray-600 transition-colors hover:text-primary-600"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>

              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                  Data Sources
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-gray-600">
                  <li>NBPGR Gene Bank</li>
                  <li>ICAR Research Data</li>
                  <li>IMD Climate Records</li>
                  <li>Community Seed Banks</li>
                  <li>State Agriculture Depts.</li>
                </ul>
              </div>
            </div>

            <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-gray-200 pt-8 md:flex-row">
              <p className="flex items-center gap-1 text-sm text-gray-500">
                Built with <Heart size={14} className="text-red-500" aria-hidden="true" /> for
                India&apos;s Agricultural Future
              </p>
              <span className="text-xs text-gray-500">
                &copy; {new Date().getFullYear()} FieldSync India. All rights
                reserved.
              </span>
            </div>
          </div>
        </footer>

        <Script id="voiceflow-widget" strategy="afterInteractive">
          {`(function(d, t) {
            var v = d.createElement(t), s = d.getElementsByTagName(t)[0];
            v.onload = function() {
              window.voiceflow.chat.load({
                verify: { projectID: '6b0b9c15dd83a3f5dba6afae' },
                url: 'https://general-runtime.voiceflow.com',
                voice: {
                  url: 'https://runtime-api.voiceflow.com'
                }
              });
            }
            v.src = 'https://cdn.voiceflow.com/widget-next/bundle.mjs'; v.type = 'text/javascript'; s.parentNode.insertBefore(v, s);
          })(document, 'script');`}
        </Script>
      </body>
    </html>
  );
}