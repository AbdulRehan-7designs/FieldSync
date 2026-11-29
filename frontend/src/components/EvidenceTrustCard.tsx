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
    <div className="flex items-start gap-2">
      <Icon size={14} className="mt-0.5 flex-shrink-0 text-gray-400" />
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
          {label}
        </dt>
        <dd className="text-sm text-gray-700">{value}</dd>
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
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {showVariety && (
            <h4 className="font-display text-base font-bold text-gray-900">{card.variety_name}</h4>
          )}
          <p className="text-sm font-medium text-gray-600">{card.trait}</p>
        </div>
        <EvidenceStatusBadge status={card.status} label={card.status_label} />
      </div>

      <p className="mt-2 text-xs text-gray-500">{card.status_reason}</p>

      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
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
        <div className="mt-4 rounded-lg bg-amber-50 p-3">
          <p className="flex items-center gap-1 text-xs font-semibold text-amber-800">
            <AlertTriangle size={12} /> Limitations
          </p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-amber-800">
            {card.limitations.map((limitation) => (
              <li key={limitation}>{limitation}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}