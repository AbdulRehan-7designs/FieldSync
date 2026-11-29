import {
  AlertTriangle,
  CloudRain,
  Droplets,
  Info,
  Sprout,
  ThermometerSun,
  TrendingDown,
} from "lucide-react";
import type { ClimateProfile } from "@/types";

function Unavailable({ reason }: { reason?: string }) {
  return (
    <p className="mt-2 border border-line bg-ivory p-3 text-xs leading-relaxed text-ink-mute">
      {reason || "Not available in the current dataset."}
    </p>
  );
}

function TileHeader({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: typeof CloudRain;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon size={15} className="mt-0.5 text-primary-600" />
      <div>
        <h4 className="text-sm font-semibold text-ink">{title}</h4>
        <p className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export default function ClimateProfilePanel({ profile }: { profile: ClimateProfile }) {
  const rainfall = profile.rainfall;
  const drought = profile.drought;
  const temperature = profile.temperature;
  const soil = profile.soil;
  const maxMonthly = Math.max(0, ...(rainfall.monthly || []).map((m) => m.mm));

  return (
    <section className="border border-line bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-5">
        <div>
          <p className="data-label">Environment</p>
          <h2 className="mt-1.5 font-display text-xl font-medium text-ink">
            Regional climate &amp; stress profile
          </h2>
          <p className="mt-1 text-sm text-ink-mute">
            {[profile.region_name, profile.district, profile.state]
              .filter(Boolean)
              .join(" · ")}
            {profile.climate_zone ? ` · ${profile.climate_zone} zone` : ""}
          </p>
        </div>
        <span className="border border-line bg-ivory px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-soft">
          Source-labelled · no estimated values
        </span>
      </div>

      <div className="mt-5 grid gap-px border border-line bg-line md:grid-cols-2 xl:grid-cols-4">
        {/* Rainfall */}
        <div className="bg-bone p-4">
          <TileHeader icon={CloudRain} title="Rainfall profile" subtitle="Seasonal / historical" />
          {rainfall.status === "available" ? (
            <>
              <p className="mt-3 font-mono text-2xl tabular-nums text-ink">
                {rainfall.annual_mm?.toLocaleString("en-IN")}{" "}
                <span className="font-sans text-xs text-ink-mute">mm / year</span>
              </p>
              <p className="text-xs text-ink-mute">
                {rainfall.monsoon_share_pct != null
                  ? `${rainfall.monsoon_share_pct}% falls in Jun–Sep`
                  : "Monsoon share not computed"}
                {rainfall.matched_district ? ` · ${rainfall.matched_district}` : ""}
              </p>
              {maxMonthly > 0 && (
                <div className="mt-3 flex h-16 items-end gap-1" aria-hidden="true">
                  {(rainfall.monthly || []).map((month) => (
                    <div key={month.month} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full bg-primary-500/75"
                        style={{ height: `${Math.max(2, (month.mm / maxMonthly) * 52)}px` }}
                        title={`${month.month}: ${month.mm} mm`}
                      />
                      <span className="font-mono text-[8px] text-ink-mute">
                        {month.month.charAt(0)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-mute">
                <span>Wettest: {rainfall.wettest_month?.month} ({rainfall.wettest_month?.mm} mm)</span>
                <span>Driest: {rainfall.driest_month?.month} ({rainfall.driest_month?.mm} mm)</span>
              </div>
            </>
          ) : (
            <Unavailable reason={rainfall.reason} />
          )}
        </div>

        {/* Drought */}
        <div className="bg-bone p-4">
          <TileHeader icon={Droplets} title="Drought indicator" subtitle="SPI / SPEI" />
          {drought.status === "available" ? (
            <>
              <p className="mt-3 font-mono text-2xl tabular-nums text-ink">
                {drought.latest_standardized_anomaly}{" "}
                <span className="font-sans text-xs text-ink-mute">std. anomaly</span>
              </p>
              <p className="text-xs text-ink-mute">
                {drought.latest_category} in {drought.latest_year} · {drought.subdivision}
              </p>
              <dl className="mt-2 space-y-1 text-[11px] text-ink-mute">
                <div className="flex justify-between gap-2">
                  <dt>Variability (CV)</dt>
                  <dd className="font-mono text-ink-soft">{drought.variability_cv_pct}%</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Trend per decade</dt>
                  <dd className="font-mono text-ink-soft">
                    {drought.trend_per_decade_mm} mm
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Series</dt>
                  <dd className="font-mono text-ink-soft">{drought.available_years}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[10px] leading-snug text-ink-mute/80">{drought.note}</p>
            </>
          ) : (
            <Unavailable reason={drought.reason} />
          )}
        </div>

        {/* Temperature */}
        <div className="bg-bone p-4">
          <TileHeader icon={ThermometerSun} title="Temperature" subtitle="Historical profile" />
          {temperature.status === "available" ? (
            <>
              <p className="mt-3 font-mono text-2xl tabular-nums text-ink">
                {temperature.mean_annual_c}
                <span className="font-sans text-xs text-ink-mute"> °C mean annual</span>
              </p>
              <p className="mt-1 text-[10px] leading-snug text-ink-mute/80">{temperature.note}</p>
            </>
          ) : (
            <Unavailable reason={temperature.reason} />
          )}
        </div>

        {/* Soil */}
        <div className="bg-bone p-4">
          <TileHeader icon={Sprout} title="Soil profile" subtitle="Catalogued properties" />
          {soil.status === "available" ? (
            <>
              <div className="mt-3 flex flex-wrap gap-1">
                {(soil.types || []).map((type) => (
                  <span
                    key={type}
                    className="border border-earth-300/60 bg-earth-50 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-earth-800"
                  >
                    {type}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-snug text-ink-mute/80">{soil.note}</p>
            </>
          ) : (
            <Unavailable reason={soil.reason} />
          )}
        </div>
      </div>

      {/* Detected concerns */}
      <div className="mt-5">
        <h3 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-label text-ink-soft">
          <TrendingDown size={14} className="text-earth-600" /> Detected environmental concerns
        </h3>
        {profile.concerns.length > 0 ? (
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {profile.concerns.map((concern) => (
              <li
                key={concern.label}
                className="border-l-2 border-earth-500/70 bg-earth-50 px-3 py-2"
              >
                <p className="text-sm font-semibold text-earth-900">{concern.label}</p>
                <p className="text-xs text-earth-900/80">{concern.basis}</p>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-earth-700/70">
                  {concern.source}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-mute">
            No environmental concern could be derived from the catalogued profile.
          </p>
        )}
      </div>

      {profile.data_notes.length > 0 && (
        <div className="mt-4 flex items-start gap-2 border border-line bg-ivory p-3">
          <Info size={13} className="mt-0.5 flex-shrink-0 text-ink-mute" />
          <ul className="space-y-0.5 text-xs leading-relaxed text-ink-mute">
            {profile.data_notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-3 text-[10px] leading-snug text-ink-mute/80">
        <AlertTriangle size={10} className="mr-1 inline" />
        Sources: {profile.sources.join(" · ")}. Drought values are a standardized annual rainfall
        anomaly, not a district-level official SPI/SPEI product.
      </p>
    </section>
  );
}