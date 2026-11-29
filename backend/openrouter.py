"""OpenRouter Chat Completions streaming adapter."""

from __future__ import annotations

import json
import logging
import os
from collections.abc import AsyncIterator
from typing import Any

import httpx

from model_errors import ModelProviderError

logger = logging.getLogger("fieldsync.openrouter")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
DEFAULT_MODELS = (
    "nvidia/nemotron-3.5-lightning:free",
    "google/gemma-4-26b-a4b-it:free",
    "google/gemma-4-31b-it:free",
)


class OpenRouterError(ModelProviderError):
    """Raised for OpenRouter configuration or upstream failures."""


def friendly_status_error(status_code: int) -> str:
    if status_code in (401, 403):
        return "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in backend/.env."
    if status_code == 402:
        return "OpenRouter could not serve this request. Check account limits and model availability."
    if status_code == 400:
        return "OpenRouter rejected the request. Check the configured model IDs and request limits."
    if status_code == 404:
        return "An OpenRouter model was not found. Check OPENROUTER_MODELS in backend/.env."
    if status_code == 429:
        return "OpenRouter rate limit or free-model capacity reached. Retry or configure additional free models."
    if status_code in (502, 503, 504):
        return "OpenRouter has no available provider for the configured models. Retry shortly."
    return f"OpenRouter returned HTTP {status_code}. Retry shortly and check the backend logs."


def _request_models(model: str) -> list[str]:
    models = list(dict.fromkeys(part.strip() for part in model.split(",") if part.strip()))
    if not models:
        raise OpenRouterError("No OpenRouter model is configured.", kind="config")
    return models


def _chat_messages(
    system_instruction: str,
    contents: list[dict[str, Any]],
) -> list[dict[str, str]]:
    messages = [{"role": "system", "content": system_instruction}]
    for item in contents:
        role = "assistant" if item.get("role") == "model" else item.get("role")
        if role not in ("assistant", "user"):
            continue
        parts = item.get("parts")
        if not isinstance(parts, list):
            continue
        text = "".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
        if text:
            messages.append({"role": role, "content": text})
    return messages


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


def _extract_text(payload: dict[str, Any]) -> str:
    choices = payload.get("choices")
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        return ""
    choice = choices[0]
    delta = choice.get("delta")
    if not isinstance(delta, dict):
        delta = choice.get("message")
    if not isinstance(delta, dict):
        return ""
    content = delta.get("content")
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            part.get("text", "")
            for part in content
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
    return ""


def _finish_reason(payload: dict[str, Any]) -> str | None:
    choices = payload.get("choices")
    if isinstance(choices, list) and choices and isinstance(choices[0], dict):
        reason = choices[0].get("finish_reason")
        return str(reason) if reason else None
    return None


async def stream_content(
    api_key: str,
    model: str,
    system_instruction: str,
    contents: list[dict[str, Any]],
    *,
    temperature: float = 0.2,
    max_output_tokens: int = 4096,
    read_timeout: float = 120.0,
    transport: httpx.AsyncBaseTransport | None = None,
) -> AsyncIterator[str]:
    """Stream OpenAI-compatible chat completions from OpenRouter."""
    models = _request_models(model)
    payload: dict[str, Any] = {
        "messages": _chat_messages(system_instruction, contents),
        "stream": True,
        "temperature": temperature,
        "max_tokens": max_output_tokens,
    }
    if len(models) == 1:
        payload["model"] = models[0]
    else:
        payload["models"] = models
        payload["route"] = "fallback"

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-OpenRouter-Title": os.getenv("OPENROUTER_APP_NAME", "FieldSync"),
    }
    referer = os.getenv("OPENROUTER_HTTP_REFERER", "").strip()
    if referer:
        headers["HTTP-Referer"] = referer

    timeout = httpx.Timeout(read_timeout, connect=10.0, write=20.0, pool=10.0)
    logger.info(
        "openrouter_request %s",
        json.dumps({"models": models, "turn_count": len(contents), "stream": True}),
    )
    frame_count = 0
    text_chars = 0
    last_finish: str | None = None

    async with httpx.AsyncClient(timeout=timeout, transport=transport) as client:
        async with client.stream(
            "POST",
            OPENROUTER_URL,
            headers=headers,
            json=payload,
        ) as response:
            if response.status_code >= 400:
                await response.aread()
                logger.warning(
                    "openrouter_http_error %s",
                    json.dumps({"status": response.status_code, "models": models}),
                )
                raise OpenRouterError(
                    friendly_status_error(response.status_code),
                    kind=(
                        "config"
                        if response.status_code in (400, 401, 403, 404)
                        else "upstream"
                    ),
                )

            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                parsed = _parse_sse_line(line)
                if parsed is None:
                    continue
                if parsed.get("error"):
                    raise OpenRouterError(
                        "OpenRouter reported an error while streaming the response.",
                        kind="upstream",
                    )
                frame_count += 1
                last_finish = _finish_reason(parsed) or last_finish
                text = _extract_text(parsed)
                if text:
                    text_chars += len(text)
                    yield text

    logger.info(
        "openrouter_stream_end %s",
        json.dumps(
            {
                "models": models,
                "frames": frame_count,
                "text_chars": text_chars,
                "finish_reason": last_finish,
            }
        ),
    )
    if text_chars == 0:
        if last_finish in ("length", "max_tokens"):
            raise OpenRouterError(
                "The model used its output budget before returning an answer. Retry with a narrower question.",
                kind="truncated",
            )
        raise OpenRouterError(
            "OpenRouter completed the request without answer text. Retry the question.",
            kind="empty",
        )
