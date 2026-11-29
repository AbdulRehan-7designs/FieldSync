"""Minimal Gemini REST streaming client (no SDK dependency).

Uses ``streamGenerateContent?alt=sse`` over the pinned httpx version already in
the backend, so the Supabase/httpx dependency set stays untouched.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any

import httpx

from model_errors import ModelProviderError

logger = logging.getLogger("fieldsync.gemini")

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent"

DEFAULT_MODEL = "gemini-4-hydrogen"


class GeminiError(ModelProviderError):
    """Raised for configuration, safety or upstream failures."""


def friendly_status_error(status_code: int, model: str) -> str:
    if status_code in (401, 403):
        return "Gemini rejected the API key. Check GOOGLE_API_KEY in backend/.env."
    if status_code == 400:
        return "Gemini rejected the request. Check that GOOGLE_API_KEY is valid and GOOGLE_MODEL is supported."
    if status_code == 404:
        return f"Model '{model}' was not found for this API key. Set GOOGLE_MODEL in backend/.env to an available model."
    if status_code == 429:
        return "Gemini rate limit or quota reached. Wait a moment and retry."
    return f"Gemini returned HTTP {status_code}. Retry shortly; if it persists check the backend logs."


def extract_text(payload: dict[str, Any]) -> str:
    """Return streamed text from one Gemini SSE JSON payload ('' when absent).

    Handles the REST shape (``candidates[].content.parts[].text``), SDK-style
    convenience fields (``payload["text"]`` / ``candidate["text"]``) and skips
    reasoning parts flagged with ``thought: true``.
    """
    if not isinstance(payload, dict):
        return ""

    top_level = payload.get("text")
    if isinstance(top_level, str) and top_level:
        return top_level

    candidates = payload.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        return ""
    candidate = candidates[0]
    if not isinstance(candidate, dict):
        return ""

    direct = candidate.get("text")
    if isinstance(direct, str) and direct:
        return direct

    content = candidate.get("content")
    if isinstance(content, str):
        return content
    if not isinstance(content, dict):
        return ""
    parts = content.get("parts")
    if not isinstance(parts, list):
        return ""
    return "".join(
        part.get("text", "")
        for part in parts
        if isinstance(part, dict)
        and not part.get("thought")
        and isinstance(part.get("text"), str)
    )


def extract_text_from_body(decoded: Any) -> str:
    """Extract text from a cached non-SSE body (dict frame or list of frames)."""
    if isinstance(decoded, dict):
        return extract_text(decoded)
    if isinstance(decoded, list):
        return "".join(extract_text(item) for item in decoded if isinstance(item, dict))
    return ""


def blocked_reason(payload: dict[str, Any]) -> str | None:
    feedback = payload.get("promptFeedback")
    if isinstance(feedback, dict) and feedback.get("blockReason"):
        return str(feedback["blockReason"])
    candidates = payload.get("candidates")
    if isinstance(candidates, list) and candidates and isinstance(candidates[0], dict):
        finish = candidates[0].get("finishReason")
        if finish in ("SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST"):
            return str(finish)
    return None


def _parse_sse_line(line: str) -> dict[str, Any] | None:
    if not line.startswith("data:"):
        return None
    data = line[5:].strip()
    if not data or data == "[DONE]":
        return None
    try:
        parsed = json.loads(data)
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, dict) else None


def _payload_summary(payload: dict[str, Any]) -> dict[str, Any]:
    """Describe one Gemini payload without echoing prompt text or credentials."""
    summary: dict[str, Any] = {"raw_keys": sorted(payload.keys())}
    candidates = payload.get("candidates")
    if isinstance(candidates, list):
        summary["candidate_count"] = len(candidates)
        if candidates and isinstance(candidates[0], dict):
            candidate = candidates[0]
            summary["finish_reason"] = candidate.get("finishReason")
            content = candidate.get("content")
            summary["content_type"] = type(content).__name__
            parts = content.get("parts") if isinstance(content, dict) else None
            if isinstance(parts, list):
                summary["part_count"] = len(parts)
                summary["part_keys"] = [
                    sorted(part.keys()) if isinstance(part, dict) else type(part).__name__
                    for part in parts
                ]
                summary["text_lengths"] = [
                    len(part["text"])
                    for part in parts
                    if isinstance(part, dict) and isinstance(part.get("text"), str)
                ]
    feedback = payload.get("promptFeedback")
    if isinstance(feedback, dict):
        summary["prompt_feedback"] = feedback
    usage = payload.get("usageMetadata")
    if isinstance(usage, dict):
        summary["usage"] = usage
    return summary


async def stream_content(
    api_key: str,
    model: str,
    system_instruction: str,
    contents: list[dict[str, Any]],
    *,
    temperature: float = 0.2,
    # Thinking models draw reasoning tokens from this same budget; 1200 was
    # consumed almost entirely by thoughts and ended MAX_TOKENS with no text.
    max_output_tokens: int = 4096,
    read_timeout: float = 120.0,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AsyncIterator[str]:
    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        },
    }
    timeout = httpx.Timeout(read_timeout, connect=10.0, write=20.0, pool=10.0)
    logger.info(
        "gemini_request %s",
        json.dumps(
            {
                "provider": "google-generative-language",
                "model": model,
                "turn_count": len(contents),
                "system_chars": len(system_instruction),
                "temperature": temperature,
                "max_output_tokens": max_output_tokens,
            }
        ),
    )

    frame_count = 0
    text_chars = 0
    last_finish: str | None = None
    last_usage: dict[str, Any] | None = None
    non_sse_lines: list[str] = []

    async with httpx.AsyncClient(timeout=timeout, transport=transport) as client:
        async with client.stream(
            "POST",
            GEMINI_URL.format(model=model),
            params={"alt": "sse"},
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
            json=payload,
        ) as response:
            logger.info(
                "gemini_http_status %s",
                json.dumps(
                    {
                        "model": model,
                        "status": response.status_code,
                        "content_type": response.headers.get("content-type"),
                    }
                ),
            )
            if response.status_code >= 400:
                await response.aread()
                logger.error(
                    "gemini_http_error %s",
                    json.dumps(
                        {
                            "model": model,
                            "status": response.status_code,
                            "body": response.text[:1000],
                        }
                    ),
                )
                raise GeminiError(
                    friendly_status_error(response.status_code, model),
                    kind="config" if response.status_code in (400, 401, 403, 404) else "upstream",
                )

            async for line in response.aiter_lines():
                parsed = _parse_sse_line(line)
                if parsed is None:
                    if line.strip():
                        non_sse_lines.append(line)
                    continue
                frame_count += 1
                summary = _payload_summary(parsed)
                finish = summary.get("finish_reason")
                if finish:
                    last_finish = str(finish)
                usage = summary.get("usage")
                if isinstance(usage, dict):
                    last_usage = usage
                logger.debug("gemini_frame %s", json.dumps({"frame": frame_count, **summary}))
                logger.debug("gemini_frame_raw %s", json.dumps(parsed)[:4000])
                blocked = blocked_reason(parsed)
                if blocked:
                    logger.warning(
                        "gemini_blocked %s",
                        json.dumps({"model": model, "reason": blocked, "summary": summary}),
                    )
                    raise GeminiError(
                        f"The model declined this request (safety filter: {blocked}).",
                        kind="blocked",
                    )
                text = extract_text(parsed)
                if text:
                    text_chars += len(text)
                    yield text

    if frame_count == 0 and non_sse_lines:
        try:
            decoded = json.loads("\n".join(non_sse_lines))
        except json.JSONDecodeError:
            decoded = None
        fallback_text = extract_text_from_body(decoded)
        if fallback_text:
            logger.info(
                "gemini_structured_fallback %s",
                json.dumps({"model": model, "text_chars": len(fallback_text)}),
            )
            text_chars += len(fallback_text)
            yield fallback_text

    logger.info(
        "gemini_stream_end %s",
        json.dumps(
            {
                "model": model,
                "frames": frame_count,
                "text_chars": text_chars,
                "last_finish_reason": last_finish,
                "usage": last_usage,
            }
        ),
    )

    if text_chars == 0:
        empty_kind = "truncated" if last_finish == "MAX_TOKENS" else "empty"
        logger.error(
            "gemini_empty_response %s",
            json.dumps(
                {
                    "model": model,
                    "classification": empty_kind,
                    "frames": frame_count,
                    "last_finish_reason": last_finish,
                    "usage": last_usage,
                }
            ),
        )
        if empty_kind == "truncated":
            raise GeminiError(
                "The model used its whole output budget on internal reasoning "
                "before writing an answer. Retry, or ask a narrower question.",
                kind="truncated",
            )
        raise GeminiError(
            "Gemini completed the request without any answer text. Retry the question.",
            kind="empty",
        )