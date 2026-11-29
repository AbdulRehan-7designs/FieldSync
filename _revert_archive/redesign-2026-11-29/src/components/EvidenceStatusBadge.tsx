import { BadgeCheck, FileText, Lightbulb, HelpCircle } from "lucide-react";
import type { EvidenceStatus } from "@/types";

export const EVIDENCE_STYLES: Record<
  EvidenceStatus,
  { bg: string; text: string; border: string; icon: typeof BadgeCheck }
> = {
  verified: {
    bg: "bg-primary-50",
    text: "text-primary-800",
    border: "border-primary-300/70",
    icon: BadgeCheck,
  },
  reported: {
    bg: "bg-[#EEF3F3]",
    text: "text-[#3F5E63]",
    border: "border-[#CBD8DB]",
    icon: FileText,
  },
  inferred: {
    bg: "bg-earth-50",
    text: "text-earth-800",
    border: "border-earth-300/70",
    icon: Lightbulb,
  },
  unknown: {
    bg: "bg-ivory",
    text: "text-ink-mute",
    border: "border-line",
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
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] ${style.bg} ${style.text} ${style.border}`}
      title={showDefinition ? DEFINITIONS[status] : undefined}
    >
      <Icon size={compact ? 11 : 12} />
      {text}
      {showDefinition && !compact ? (
        <span className="font-sans text-[10px] normal-case tracking-normal opacity-80">
          — {DEFINITIONS[status]}
        </span>
      ) : null}
    </span>
  );
}