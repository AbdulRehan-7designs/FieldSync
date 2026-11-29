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
    <p className="mt-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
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
      <Icon size={16} className="mt-0.5 text-primary-600" />
      <div>
        <h4 className="text-sm font-bold text-gray-800">{title}</h4>
        <p className="text-[11px] uppercase tracking-wide text-gray-400">{subtitle}</p>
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
    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-gray-900">
            Regional climate &amp; stress profile
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {[profile.region_name, profile.district, profile.state]
              .filter(Boolean)
              .join(" · ")}
            {profile.climate_zone ? ` · ${profile.climate_zone} zone` : ""}
          </p>
        </div>
        <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-700">
          Source-labelled · no estimated values
        </span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {/* Rainfall */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <TileHeader icon={CloudRain} title="Rainfall profile" subtitle="Seasonal / historical" />
          {rainfall.status === "available" ? (
            <>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {rainfall.annual_mm?.toLocaleString()}{" "}
                <span className="text-xs font-medium text-gray-500">mm / year</span>
              </p>
              <p className="text-xs text-gray-500">
                {rainfall.monsoon_share_pct != null
                  ? `${rainfall.monsoon_share_pct}% falls in Jun–Sep`
                  : "Monsoon share not computed"}
                {rainfall.matched_district ? ` · ${rainfall.matched_district}` : ""}
              </p>
              {maxMonthly > 0 && (
                <div className="mt-3 flex h-16 items-end gap-0.5" aria-hidden="true">
                  {(rainfall.monthly || []).map((month) => (
                    <div key={month.month} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full rounded-sm bg-primary-400/80"
                        style={{ height: `${Math.max(2, (month.mm / maxMonthly) * 52)}px` }}
                        title={`${month.month}: ${month.mm} mm`}
                      />
                      <span className="text-[8px] text-gray-400">{month.month.charAt(0)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500">
                <span>Wettest: {rainfall.wettest_month?.month} ({rainfall.wettest_month?.mm} mm)</span>
                <span>Driest: {rainfall.driest_month?.month} ({rainfall.driest_month?.mm} mm)</span>
              </div>
            </>
          ) : (
            <Unavailable reason={rainfall.reason} />
          )}
        </div>

        {/* Drought */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <TileHeader icon={Droplets} title="Drought indicator" subtitle="SPI / SPEI" />
          {drought.status === "available" ? (
            <>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {drought.latest_standardized_anomaly}{" "}
                <span className="text-xs font-medium text-gray-500">std. anomaly</span>
              </p>
              <p className="text-xs text-gray-500">
                {drought.latest_category} in {drought.latest_year} · {drought.subdivision}
              </p>
              <dl className="mt-2 space-y-0.5 text-[11px] text-gray-500">
                <div className="flex justify-between gap-2">
                  <dt>Variability (CV)</dt>
                  <dd className="font-semibold text-gray-700">{drought.variability_cv_pct}%</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Trend per decade</dt>
                  <dd className="font-semibold text-gray-700">
                    {drought.trend_per_decade_mm} mm
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Series</dt>
                  <dd className="font-semibold text-gray-700">{drought.available_years}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[10px] leading-snug text-gray-400">{drought.note}</p>
            </>
          ) : (
            <Unavailable reason={drought.reason} />
          )}
        </div>

        {/* Temperature */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <TileHeader icon={ThermometerSun} title="Temperature" subtitle="Historical profile" />
          {temperature.status === "available" ? (
            <>
              <p className="mt-3 text-2xl font-bold text-gray-900">
                {temperature.mean_annual_c}
                <span className="text-xs font-medium text-gray-500"> °C mean annual</span>
              </p>
              <p className="mt-1 text-[10px] leading-snug text-gray-400">{temperature.note}</p>
            </>
          ) : (
            <Unavailable reason={temperature.reason} />
          )}
        </div>

        {/* Soil */}
        <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <TileHeader icon={Sprout} title="Soil profile" subtitle="Catalogued properties" />
          {soil.status === "available" ? (
            <>
              <div className="mt-3 flex flex-wrap gap-1">
                {(soil.types || []).map((type) => (
                  <span
                    key={type}
                    className="rounded-full bg-earth-100 px-2 py-0.5 text-[11px] font-medium text-earth-700"
                  >
                    {type}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-snug text-gray-400">{soil.note}</p>
            </>
          ) : (
            <Unavailable reason={soil.reason} />
          )}
        </div>
      </div>

      {/* Detected concerns */}
      <div className="mt-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-gray-800">
          <TrendingDown size={16} className="text-amber-500" /> Detected environmental concerns
        </h3>
        {profile.concerns.length > 0 ? (
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {profile.concerns.map((concern) => (
              <li
                key={concern.label}
                className="rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2"
              >
                <p className="text-sm font-semibold text-amber-900">{concern.label}</p>
                <p className="text-xs text-amber-800">{concern.basis}</p>
                <p className="text-[10px] uppercase tracking-wide text-amber-600">
                  {concern.source}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gray-500">
            No environmental concern could be derived from the catalogued profile.
          </p>
        )}
      </div>

      {profile.data_notes.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-gray-50 p-3">
          <Info size={14} className="mt-0.5 flex-shrink-0 text-gray-400" />
          <ul className="space-y-0.5 text-xs text-gray-500">
            {profile.data_notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-3 text-[10px] leading-snug text-gray-400">
        <AlertTriangle size={10} className="mr-1 inline" />
        Sources: {profile.sources.join(" · ")}. Drought values are a standardized annual rainfall
        anomaly, not a district-level official SPI/SPEI product.
      </p>
    </section>
  );
}