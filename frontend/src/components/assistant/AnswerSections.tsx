"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, BarChart3, Landmark, MapPin, Sprout } from "lucide-react";
import type {
  AssistantAnswer,
  AssistantCitation,
  AssistantDocKind,
} from "@/types";

const CITATION_META: Record<
  AssistantDocKind,
  { icon: typeof Sprout; label: string }
> = {
  variety: { icon: Sprout, label: "Variety" },
  region: { icon: MapPin, label: "Region" },
  seed_bank: { icon: Landmark, label: "Seed bank" },
  aggregate: { icon: BarChart3, label: "Catalogue" },
};

export function answerPlainText(answer: AssistantAnswer): string {
  if (answer.citations.length === 0) return answer.markdown;
  const sources = answer.citations
    .map((citation, index) => `[${index + 1}] ${citation.label}`)
    .join("\n");
  return `${answer.markdown}\n\nSources:\n${sources}`;
}

function renderInline(text: string): ReactNode[] {
  const tokenPattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > cursor) {
      nodes.push(text.slice(cursor, match.index));
    }

    const token = match[0];
    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(
        <strong key={key++}>{token.slice(2, -2)}</strong>
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

type MarkdownBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "rule" };

function parseMarkdown(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push({ type: "list", ordered: list.ordered, items: list.items });
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      blocks.push({ type: "quote", text: quote.join(" ") });
      quote = [];
    }
  };
  const flushText = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      flushText();
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushText();
      blocks.push({
        type: "heading",
        level: heading[1].length,
        text: heading[2],
      });
      continue;
    }

    if (/^(---+|\*\*\*+)$/.test(line)) {
      flushText();
      blocks.push({ type: "rule" });
      continue;
    }

    const listItem = /^([-*+]|\d+[.)])\s+(.+)$/.exec(line);
    if (listItem) {
      flushParagraph();
      flushQuote();
      const ordered = /^\d/.test(listItem[1]);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push(listItem[2]);
      continue;
    }

    const quoteLine = /^>\s?(.*)$/.exec(line);
    if (quoteLine) {
      flushParagraph();
      flushList();
      quote.push(quoteLine[1]);
      continue;
    }

    flushList();
    flushQuote();
    paragraph.push(line);
  }

  flushText();
  return blocks;
}

function MarkdownAnswer({ text }: { text: string }) {
  const blocks = parseMarkdown(text);
  return (
    <div className="space-y-3 text-sm leading-7 text-gray-800">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          const className =
            block.level === 1
              ? "text-lg font-bold text-gray-900"
              : block.level === 2
                ? "text-base font-semibold text-gray-900"
                : "text-sm font-semibold text-gray-900";
          return (
            <h3 key={index} className={className}>
              {renderInline(block.text)}
            </h3>
          );
        }
        if (block.type === "paragraph") {
          return <p key={index}>{renderInline(block.text)}</p>;
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={index}
              className={
                block.ordered
                  ? "list-decimal space-y-1 pl-6"
                  : "list-disc space-y-1 pl-6"
              }
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="pl-1">
                  {renderInline(item)}
                </li>
              ))}
            </List>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote
              key={index}
              className="border-l-2 border-primary-300 pl-3 italic text-gray-600"
            >
              {renderInline(block.text)}
            </blockquote>
          );
        }
        return <hr key={index} className="border-gray-200" />;
      })}
    </div>
  );
}

function CitationChip({
  citation,
  number,
}: {
  citation: AssistantCitation;
  number: number;
}) {
  const meta = CITATION_META[citation.type] ?? CITATION_META.aggregate;
  const Icon = meta.icon;
  const body = (
    <>
      <span className="font-semibold text-gray-400">[{number}]</span>
      <Icon size={12} aria-hidden="true" className="flex-shrink-0 text-primary-500" />
      <span className="truncate">{citation.label}</span>
    </>
  );
  const className =
    "inline-flex max-w-full items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-primary-300 hover:text-primary-700";

  return citation.href ? (
    <Link
      href={citation.href}
      className={className}
      title={`${meta.label}: ${citation.label}`}
    >
      {body}
    </Link>
  ) : (
    <span className={className} title={`${meta.label}: ${citation.label}`}>
      {body}
    </span>
  );
}

export function AnswerSkeleton({ label }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3" aria-label="Preparing answer">
      <div className="h-3 w-11/12 animate-pulse rounded bg-gray-200" />
      <div className="h-3 w-full animate-pulse rounded bg-gray-200" />
      <div className="h-3 w-8/12 animate-pulse rounded bg-gray-200" />
      <span className="sr-only">
        {label ?? "Preparing a readable, catalogue-grounded answer…"}
      </span>
    </div>
  );
}

export function AnswerBody({ answer }: { answer: AssistantAnswer }) {
  return (
    <div className="space-y-4">
      {answer.fallback && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle size={13} aria-hidden="true" className="mt-0.5 flex-shrink-0 text-amber-500" />
          <span>
            A complete generated answer was unavailable; this is a catalogue-only extract.
          </span>
        </p>
      )}
      <MarkdownAnswer text={answer.markdown} />
      {answer.citations.length > 0 && (
        <div className="border-t border-gray-100 pt-3">
          <p className="mb-2 text-xs font-semibold text-gray-500">Sources</p>
          <div className="flex flex-wrap gap-1.5">
            {answer.citations.map((citation, index) => (
              <CitationChip
                key={citation.id}
                citation={citation}
                number={index + 1}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
