"""Tests for the OpenRouter streaming provider."""

import asyncio
import json

import httpx
import pytest

from main import assistant_status, app
from openrouter import OPENROUTER_URL, OpenRouterError, stream_content


def _collect(stream):
    async def consume():
        return "".join([chunk async for chunk in stream])

    return asyncio.run(consume())


def test_stream_content_uses_fallback_models_and_translates_messages():
    def handler(request):
        body = json.loads(request.content)
        assert str(request.url) == OPENROUTER_URL
        assert request.headers["Authorization"] == "Bearer test-key"
        assert body["models"] == ["model-a:free", "model-b:free"]
        assert body["route"] == "fallback"
        assert body["messages"] == [
            {"role": "system", "content": "Use retrieved data only."},
            {"role": "assistant", "content": "Earlier answer."},
            {"role": "user", "content": "What varieties are listed?"},
        ]
        return httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            text=(
                "data: "
                + json.dumps({"choices": [{"delta": {"content": '{"summary":'}}]})
                + "\n\n"
                + "data: "
                + json.dumps({"choices": [{"delta": {"content": '"listed"}'}}]})
                + "\n\n"
                + "data: [DONE]\n\n"
            ),
        )

    result = _collect(
        stream_content(
            "test-key",
            "model-a:free,model-b:free",
            "Use retrieved data only.",
            [
                {"role": "model", "parts": [{"text": "Earlier answer."}]},
                {"role": "user", "parts": [{"text": "What varieties are listed?"}]},
            ],
            transport=httpx.MockTransport(handler),
        )
    )

    assert result == '{"summary":"listed"}'


def test_stream_content_surfaces_rate_limit_without_echoing_upstream_body():
    def handler(_request):
        return httpx.Response(
            429,
            json={"error": {"message": "sensitive prompt contents"}},
        )

    with pytest.raises(OpenRouterError, match="rate limit") as exc_info:
        _collect(
            stream_content(
                "test-key",
                "model-a:free",
                "system",
                [],
                transport=httpx.MockTransport(handler),
            )
        )

    assert "sensitive prompt contents" not in str(exc_info.value)
    assert exc_info.value.kind == "upstream"


def test_stream_content_rejects_empty_response():
    def handler(_request):
        return httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            text='data: {"choices":[{"delta":{}}]}\n\ndata: [DONE]\n\n',
        )

    with pytest.raises(OpenRouterError, match="without answer text") as exc_info:
        _collect(
            stream_content(
                "test-key",
                "model-a:free",
                "system",
                [],
                transport=httpx.MockTransport(handler),
            )
        )

    assert exc_info.value.kind == "empty"


def test_assistant_status_reports_openrouter_configuration(monkeypatch):
    monkeypatch.setenv("ASSISTANT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.setenv("OPENROUTER_MODELS", "model-a:free,model-b:free")
    monkeypatch.setattr("main._assistant_catalogue", lambda: ([], [], []))

    status = assistant_status()

    assert status.configured is True
    assert status.provider == "openrouter"
    assert status.model == "model-a:free"
    assert status.models == ["model-a:free", "model-b:free"]


def test_openrouter_is_the_default_assistant_provider(monkeypatch):
    monkeypatch.delenv("ASSISTANT_PROVIDER", raising=False)

    from main import _assistant_provider

    assert _assistant_provider() == "openrouter"


def test_chat_rejects_an_unconfigured_model(monkeypatch):
    from fastapi.testclient import TestClient

    monkeypatch.setenv("ASSISTANT_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_MODELS", "model-a:free,model-b:free")

    response = TestClient(app).post(
        "/api/assistant/chat",
        json={"message": "Test", "model": "not-configured:free"},
    )

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "The selected model is not configured for the assistant."
    )
