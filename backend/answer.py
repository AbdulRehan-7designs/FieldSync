"""Grounded Markdown answers, validated citations and deterministic fallback."""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from assistant import Document
from gemini import stream_content
from model_errors import ModelProviderError

MAX_ANSWER_CHARS = 6000
MAX_CITATIONS = 8
MAX_FALLBACK_RECORDS = 5

_INLINE_ID_RE = re.compile(r"\[(CATALOGUE|[VBR]:[^\]\s]+)\]")
_UUID_RE = re.compile(
    r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b",
    re.IGNORECASE,
)
_URL_RE = re.compile(r"https?://", re.IGNORECASE)
_MARKDOWN_LINK_RE = re.compile(r"\]\s*\(")
_DISALLOWED_PROVENANCE_RE = re.compile(
    r"\b(modell?ed|synthetic|simulated|demo)\b", re.IGNORECASE
)
_PRICE_INTENT_RE = re.compile(
    r"\b(price|prices|pricing|mandi|market\s+rate|market\s+price|cost|costs|"
    r"rupee|rupees|msp)\b|₹",
    re.IGNORECASE,
)
_FALLBACK_FACT_KEYS = frozenset(
    {
        "crop",
        "class",
        "origin",
        "state",
        "district",
        "primary stress",
        "secondary stresses",
        "vulnerability score",
        "average rainfall",
        "recorded accessions",
        "stress tolerances",
        "confidence",
    }
)


class AnswerValidationError(ValueError):
    """Raised when an answer is not safe, grounded Markdown."""


@dataclass(frozen=True)
class AnswerResult:
    answer: dict[str, Any]
    fallback: bool
    attempts: int
    reason: str | None = None


def _short_label(doc: Document) -> str:
    label = "FieldSync catalogue" if doc.kind == "aggregate" else doc.title
    return label.split(" — ")[0].strip() or label


def build_citation_lookup(
    documents: list[Document], aggregate: Document
) -> dict[str, dict[str, Any]]:
    """Map retrievable record IDs to browser-safe citation metadata."""
    lookup: dict[str, dict[str, Any]] = {}
    for doc in (aggregate, *documents):
        label = "FieldSync catalogue" if doc.kind == "aggregate" else doc.title
        lookup[doc.doc_id] = {
            "id": doc.doc_id,
            "label": label,
            "type": doc.kind,
            "href": doc.href,
        }
    return lookup


def validate_markdown_answer(
    raw: str, lookup: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    """Validate readable Markdown and replace model citation IDs with footnotes."""
    text = str(raw or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        raise AnswerValidationError("answer must not be blank")
    if text.startswith("{") or text.startswith("```"):
        raise AnswerValidationError("answer must be Markdown, not JSON or a code fence")
    if len(text) > MAX_ANSWER_CHARS:
        raise AnswerValidationError(f"answer exceeded {MAX_ANSWER_CHARS} characters")
    if _URL_RE.search(text) or _MARKDOWN_LINK_RE.search(text):
        raise AnswerValidationError("answer must not contain unverified links")
    if _DISALLOWED_PROVENANCE_RE.search(text):
        raise AnswerValidationError(
            "answer must not label catalogue records as modelled, synthetic, simulated or demo"
        )

    citations: list[dict[str, Any]] = []
    citation_numbers: dict[str, int] = {}

    def replace_citation(match: re.Match[str]) -> str:
        record_id = match.group(1)
        citation = lookup.get(record_id)
        if citation is None:
            raise AnswerValidationError(
                f"citation {record_id} is not among the retrieved records"
            )
        if record_id not in citation_numbers:
            if len(citations) >= MAX_CITATIONS:
                raise AnswerValidationError(f"at most {MAX_CITATIONS} citations are allowed")
            citations.append(dict(citation))
            citation_numbers[record_id] = len(citations)
        return f"[{citation_numbers[record_id]}]"

    text = _INLINE_ID_RE.sub(replace_citation, text)
    if _UUID_RE.search(text):
        raise AnswerValidationError("answer must not expose raw record identifiers")

    return {"markdown": text, "citations": citations, "fallback": False}


def _fallback_facts(doc: Document) -> list[str]:
    body = re.sub(r"^\[[^\]]+\]\s*", "", doc.text).strip()
    segments = [segment.strip() for segment in body.split(";") if segment.strip()]
    return [
        segment
        for segment in segments
        if segment.split(":", 1)[0].strip().lower() in _FALLBACK_FACT_KEYS
    ]


def build_fallback_answer(
    message: str,
    documents: list[Document],
    aggregate: Document,
    lookup: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Build a readable Markdown extract from retrieved rows only."""
    records = [doc for doc in documents if doc.doc_id != aggregate.doc_id]
    citations: list[dict[str, Any]] = []
    sections: list[str] = []

    for doc in records[:MAX_FALLBACK_RECORDS]:
        citation = lookup.get(doc.doc_id)
        if citation is None:
            continue
        citations.append(dict(citation))
        facts = _fallback_facts(doc)
        lines = [f"### {_short_label(doc)} [{len(citations)}]"]
        if facts:
            for fact in facts:
                key, value = fact.split(":", 1)
                lines.append(f"- **{key.strip().title()}:** {value.strip()}")
        else:
            lines.append("- No concise details are available in this record.")
        sections.append("\n".join(lines))

    if sections:
        markdown = (
            "I couldn’t produce a complete answer, but these retrieved catalogue "
            "records may help:\n\n" + "\n\n".join(sections)
        )
    else:
        citation = lookup.get(aggregate.doc_id)
        if citation:
            citations.append(dict(citation))
            marker = f" [{len(citations)}]"
        else:
            marker = ""
        markdown = (
            "I couldn’t find a matching record in FieldSync’s variety, climate-region "
            f"or seed-bank catalogue.{marker}"
        )

    if _PRICE_INTENT_RE.search(message):
        markdown += (
            "\n\nFieldSync does not have a verified market-price dataset, "
            "so I can’t quote a price or mandi rate."
        )

    return {"markdown": markdown, "citations": citations, "fallback": True}


StreamFn = Callable[..., Any]


async def generate_answer(
    *,
    api_key: str,
    model: str,
    system_instruction: str,
    contents: list[dict[str, Any]],
    lookup: dict[str, dict[str, Any]],
    documents: list[Document],
    aggregate: Document,
    message: str,
    stream_fn: StreamFn = stream_content,
) -> AnswerResult:
    """Generate grounded Markdown, retry once, then use retrieved rows only."""
    instruction = system_instruction
    reason: str | None = None

    for attempt in (1, 2):
        chunks: list[str] = []
        try:
            async for chunk in stream_fn(api_key, model, instruction, contents):
                chunks.append(chunk)
        except ModelProviderError as exc:
            if exc.kind not in ("empty", "truncated"):
                raise
            reason = f"the model returned no usable text ({exc.kind})"
        else:
            try:
                answer = validate_markdown_answer("".join(chunks), lookup)
            except AnswerValidationError as exc:
                reason = str(exc)
            else:
                return AnswerResult(answer=answer, fallback=False, attempts=attempt)

        if attempt == 1:
            instruction = (
                f"{system_instruction}\n\n"
                f"Your previous reply was rejected: {reason}.\n"
                "Return a concise, well-formatted Markdown answer. Do not output JSON, "
                "code fences, raw record IDs or URLs. Cite catalogue facts using only "
                "valid IDs from the provided context in the form [V:...], [R:...], "
                "[B:...] or [CATALOGUE]."
            )

    return AnswerResult(
        answer=build_fallback_answer(message, documents, aggregate, lookup),
        fallback=True,
        attempts=2,
        reason=reason,
    )
