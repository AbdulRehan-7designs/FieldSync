import { BadgeCheck, FileText, Lightbulb, HelpCircle } from "lucide-react";
import type { EvidenceStatus } from "@/types";

export const EVIDENCE_STYLES: Record<
  EvidenceStatus,
  { bg: string; text: string; border: string; icon: typeof BadgeCheck }
> = {
  verified: {
    bg: "bg-primary-50",
    text: "text-primary-700",
    border: "border-primary-200",
    icon: BadgeCheck,
  },
  reported: {
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    icon: FileText,
  },
  inferred: {
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-200",
    icon: Lightbulb,
  },
  unknown: {
    bg: "bg-gray-100",
    text: "text-gray-600",
    border: "border-gray-300",
    icon: HelpCircle,
  },
};

const LABELS: Record<EvidenceStatus, string> = {
  verified: "Verified",
  reported: "Reported",
  inferred: "Inferred",
  unknown: "Unknown",
};

const DEFINITIONS: Record<EvidenceStatus, string> = {
  verified: "Supported by a traceable, credible record or study.",
  reported: "Trait reported in a source but not independently confirmed by the platform.",
  inferred: "Possible relevance based on environmental or associated information, not direct proof.",
  unknown: "No adequate information available to determine the trait.",
};

export default function EvidenceStatusBadge({
  status,
  label,
  compact = false,
  showDefinition = false,
}: {
  status: EvidenceStatus;
  label?: string | null;
  compact?: boolean;
  showDefinition?: boolean;
}) {
  const style = EVIDENCE_STYLES[status] || EVIDENCE_STYLES.unknown;
  const Icon = style.icon;
  const text = label || LABELS[status] || "Unknown";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
      title={showDefinition ? DEFINITIONS[status] : undefined}
    >
      <Icon size={compact ? 12 : 14} />
      {text}
      {showDefinition && !compact ? (
        <span className="font-normal opacity-80">— {DEFINITIONS[status]}</span>
      ) : null}
    </span>
  );
}