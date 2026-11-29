import { AlertTriangle, BookOpen, CalendarDays, MapPin, Shield } from "lucide-react";
import type { EvidenceCard } from "@/types";
import EvidenceStatusBadge from "./EvidenceStatusBadge";

function Field({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Shield;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5 border-t border-line/70 pt-3">
      <Icon size={13} className="mt-0.5 flex-shrink-0 text-ink-mute" />
      <div>
        <dt className="font-mono text-[9px] uppercase tracking-label text-ink-mute">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm leading-snug text-ink-soft">{value}</dd>
      </div>
    </div>
  );
}

export default function EvidenceTrustCard({
  card,
  showVariety = true,
}: {
  card: EvidenceCard;
  showVariety?: boolean;
}) {
  return (
    <div className="rounded-[2px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {showVariety && (
            <h4 className="font-display text-base font-medium text-ink">
              {card.variety_name}
            </h4>
          )}
          <p className="mt-0.5 text-sm text-ink-soft">{card.trait}</p>
        </div>
        <EvidenceStatusBadge status={card.status} label={card.status_label} />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-ink-mute">
        {card.status_reason}
      </p>

      <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Field
          icon={BookOpen}
          label="Source"
          value={card.source.length ? card.source.join("; ") : "No source recorded"}
        />
        <Field
          icon={Shield}
          label="Confidence"
          value={
            card.confidence
              ? card.confidence.charAt(0).toUpperCase() + card.confidence.slice(1)
              : "Not recorded"
          }
        />
        <Field
          icon={MapPin}
          label="Evaluation location"
          value={card.evaluation_location || "Not recorded"}
        />
        <Field
          icon={CalendarDays}
          label="Evaluation year"
          value={card.evaluation_year ? String(card.evaluation_year) : "Not recorded"}
        />
        <Field
          icon={Shield}
          label="Tolerance score"
          value={
            card.tolerance_score != null
              ? `${card.tolerance_score}/5`
              : "No score recorded"
          }
        />
      </dl>

      {card.limitations.length > 0 && (
        <div className="mt-4 border border-earth-300/60 bg-earth-50 p-3">
          <p className="flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-label text-earth-900">
            <AlertTriangle size={11} /> Limitations
          </p>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-earth-900/90">
            {card.limitations.map((limitation) => (
              <li key={limitation} className="flex gap-1.5">
                <span className="text-earth-600">—</span>
                {limitation}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}