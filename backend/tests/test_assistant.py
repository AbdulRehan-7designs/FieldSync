"""Tests for the retrieval-grounded catalogue assistant."""

import asyncio
import json

import httpx
import pytest

from assistant import (
    MAX_HISTORY_TURNS,
    build_contents,
    build_context,
    build_index,
    build_system_instruction,
    get_retriever,
    rewrite_query,
    sse_event,
)
from gemini import (
    GeminiError,
    blocked_reason,
    extract_text,
    extract_text_from_body,
    friendly_status_error,
    stream_content,
)

VARIETIES = [
    {
        "id": "v1",
        "name": "Pokkali",
        "local_names": ["Pokkali"],
        "crop_type": "Rice",
        "category": "Landrace",
        "origin_state": "Kerala",
        "growing_seasons": ["Kharif"],
        "suitable_soils": ["Saline Clay"],
        "drought_tolerance": 2,
        "salinity_tolerance": 5,
        "flood_tolerance": 4,
        "data_confidence": "Medium",
        "source_reference": "Genesys IRGC 10194 evaluation, 2019",
    },
    {
        "id": "v2",
        "name": "Sona Masuri",
        "crop_type": "Rice",
        "category": "Released variety",
        "origin_state": "Karnataka",
        "drought_tolerance": 2,
        "data_confidence": "High",
    },
    {
        "id": "v3",
        "name": "Kala Jeera",
        "crop_type": "Rice",
        "category": "Landrace",
        "origin_state": "West Bengal",
        "salinity_tolerance": 3,
        "data_confidence": "Medium",
    },
    {
        "id": "v4",
        "name": "Rajasthan Barley Landrace",
        "crop_type": "Wheat",
        "category": "Landrace",
        "origin_state": "Rajasthan",
        "drought_tolerance": 4,
        "data_confidence": "Medium",
    },
]

REGIONS = [
    {
        "id": "r1",
        "name": "Wayanad",
        "state": "Kerala",
        "primary_stress": "flood",
        "secondary_stresses": ["drought"],
        "vulnerability_score": 0.72,
        "avg_rainfall_mm": 2400,
    },
    {
        "id": "r2",
        "name": "Jaisalmer",
        "state": "Rajasthan",
        "primary_stress": "drought",
        "vulnerability_score": 0.81,
    },
]

BANKS = [
    {"id": "b1", "name": "NBPGR Regional Station Thrissur", "state": "Kerala", "district": "Thrissur", "varieties_count": 1204},
    {"id": "b2", "name": "District Community Seed Bank, Panna", "state": "Madhya Pradesh", "district": "Panna", "varieties_count": 80},
]


@pytest.fixture()
def index():
    return build_index(VARIETIES, REGIONS, BANKS)


@pytest.fixture()
def retriever(index):
    return get_retriever(index, "lexical")


def test_salinity_rice_in_kerala_ranks_pokkali_first(retriever):
    docs = retriever.search("salt tolerant rice in Kerala")
    assert docs, "expected catalogue hits"
    assert docs[0].doc_id == "V:v1"
    assert docs[0].kind == "variety"
    assert docs[0].href == "/varieties/v1"


def test_structured_state_boost_surfaces_kerala_bank(retriever):
    docs = retriever.search("seed banks in Kerala")
    banks = [doc for doc in docs if doc.kind == "seed_bank"]
    assert banks and banks[0].doc_id == "B:b1"


def test_stress_question_ranks_tolerant_varieties_first(retriever):
    docs = retriever.search("salinity tolerant rice")
    ids = [doc.doc_id for doc in docs]
    assert "V:v1" in ids
    assert ids.index("V:v1") < ids.index("V:v2")


def test_aggregate_intent_includes_catalogue_snapshot(retriever):
    docs = retriever.search("how many varieties are in the catalogue")
    ids = [doc.doc_id for doc in docs]
    assert "CATALOGUE" in ids
    snapshot = next(doc for doc in docs if doc.doc_id == "CATALOGUE")
    assert "4 varieties" in snapshot.text


def test_unmatched_query_returns_no_documents(retriever):
    assert retriever.search("zzz qqq") == []


def test_region_document_links_to_state_gap_view(retriever):
    docs = retriever.search("flood prone Wayanad")
    region = next(doc for doc in docs if doc.kind == "region")
    assert region.doc_id == "R:r1"
    assert region.href == "/gaps?state=Kerala"


def test_context_always_contains_snapshot_and_citations(index):
    docs = get_retriever(index, "lexical").search("Pokkali")
    context = build_context(docs, index.aggregate)
    assert "[CATALOGUE]" in context
    assert "[V:v1]" in context
    instruction = build_system_instruction(context)
    assert "Use the CONTEXT for FieldSync-specific facts" in instruction
    assert "[V:v1]" in instruction
    assert "clear, friendly Markdown" in instruction
    assert "never JSON or code fences" in instruction
    assert "General crop guidance does not need a citation" in instruction


def test_contents_truncate_history_and_map_roles(index):
    history = [
        {"role": "user" if i % 2 == 0 else "assistant", "content": f"turn {i}"}
        for i in range(12)
    ]
    contents = build_contents("final question", history)
    assert len(contents) == MAX_HISTORY_TURNS + 1
    assert contents[0]["role"] == "user"
    assert contents[1]["role"] == "model"
    assert contents[-1] == {"role": "user", "parts": [{"text": "final question"}]}


def test_contents_bound_per_turn_and_total_chars():
    history = [
        {"role": "user", "content": ("x" * 5000)},
        {"role": "assistant", "content": ("y" * 5000)},
        {"role": "user", "content": "recent question"},
    ]
    contents = build_contents("final", history)
    bodies = [turn["parts"][0]["text"] for turn in contents[:-1]]
    assert max(len(body) for body in bodies) <= 800
    assert sum(len(body) for body in bodies) <= 2400
    assert bodies[-1] == "recent question"


def test_rewrite_query_drops_stopwords_and_caps_tokens():
    rewritten = rewrite_query(
        "Could you please tell me which rice varieties record the strongest salinity tolerance across the whole catalogue?"
    )
    tokens = rewritten.split()
    assert "rice" in tokens and "salinity" in tokens
    assert "could" not in tokens and "the" not in tokens and "please" not in tokens
    assert len(tokens) <= 12
    long_query = rewrite_query(" ".join(f"word{i}" for i in range(40)))
    assert len(long_query.split()) == 12


def test_rewrite_query_keeps_aggregate_marker():
    tokens = rewrite_query("How many varieties and seed banks are in the catalogue?").split()
    assert tokens[0] == "total"
    assert "varieties" in tokens


def test_rewrite_query_canonicalises_synonyms():
    assert rewrite_query("salt tolerant rice in Kerala") == "salinity tolerances rice kerala"
    assert rewrite_query("dryland crops") == "drought crops"


def test_rewrite_query_handles_empty_input():
    assert rewrite_query("   ") == ""
    assert rewrite_query("Pokkali") == "pokkali"


def test_unknown_retriever_name_raises(index):
    with pytest.raises(ValueError):
        get_retriever(index, "vector")


def test_env_selected_retriever(index, monkeypatch):
    monkeypatch.setenv("ASSISTANT_RETRIEVER", "lexical")
    assert get_retriever(index).name == "lexical"
    monkeypatch.setenv("ASSISTANT_RETRIEVER", "nope")
    with pytest.raises(ValueError):
        get_retriever(index)


def test_sse_event_framing():
    frame = sse_event("delta", {"text": "hello"})
    assert frame == 'event: delta\ndata: {"text":"hello"}\n\n'
    assert "\r" not in frame


def test_extract_text_reads_parts():
    payload = {"candidates": [{"content": {"parts": [{"text": "Hello "}, {"text": "world"}]}}]}
    assert extract_text(payload) == "Hello world"
    assert extract_text({"candidates": []}) == ""
    assert extract_text({}) == ""
    assert extract_text({"text": "SDK style"}) == "SDK style"
    assert (
        extract_text(
            {"candidates": [{"content": {"parts": [{"text": "secret", "thought": True}, {"text": "answer"}]}}]}
        )
        == "answer"
    )
    assert extract_text({"candidates": [{"content": {"parts": [{"text": ""}]}}]}) == ""
    assert extract_text_from_body([{"candidates": [{"content": {"parts": [{"text": "a"}]}}]}, {"text": "b"}]) == "ab"


def test_stream_content_classifies_budget_exhausted_thoughts():
    body = (
        "data: "
        + json.dumps(
            {
                "candidates": [
                    {"content": {"parts": [{"text": ""}]}, "finishReason": "MAX_TOKENS"}
                ],
                "usageMetadata": {
                    "promptTokenCount": 1816,
                    "candidatesTokenCount": 3,
                    "thoughtsTokenCount": 1197,
                },
            }
        )
        + "\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=body)

    async def collect():
        return [
            chunk
            async for chunk in stream_content(
                "test-key", "m", "s", [], transport=httpx.MockTransport(handler)
            )
        ]

    with pytest.raises(GeminiError) as excinfo:
        asyncio.run(collect())
    assert excinfo.value.kind == "truncated"
    assert "output budget" in str(excinfo.value)


def test_stream_content_classifies_empty_answer():
    body = (
        "data: "
        + json.dumps(
            {"candidates": [{"content": {"parts": [{"text": ""}]}, "finishReason": "STOP"}]}
        )
        + "\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=body)

    async def collect():
        return [
            chunk
            async for chunk in stream_content(
                "test-key", "m", "s", [], transport=httpx.MockTransport(handler)
            )
        ]

    with pytest.raises(GeminiError) as excinfo:
        asyncio.run(collect())
    assert excinfo.value.kind == "empty"


def test_stream_content_falls_back_to_structured_body():
    body = json.dumps(
        [
            {"candidates": [{"content": {"parts": [{"text": "Pokkali "}]}}]},
            {"candidates": [{"content": {"parts": [{"text": "tolerates salinity."}]}}]},
        ]
    )

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers={"content-type": "application/json"}, content=body)

    async def collect():
        return [
            chunk
            async for chunk in stream_content(
                "test-key", "m", "s", [], transport=httpx.MockTransport(handler)
            )
        ]

    assert asyncio.run(collect()) == ["Pokkali tolerates salinity."]


def test_blocked_reason_detects_safety_stop():
    assert blocked_reason({"promptFeedback": {"blockReason": "SAFETY"}}) == "SAFETY"
    assert blocked_reason({"candidates": [{"finishReason": "PROHIBITED_CONTENT"}]}) == "PROHIBITED_CONTENT"
    assert blocked_reason({"candidates": [{"finishReason": "STOP"}]}) is None


def test_friendly_status_errors_never_echo_payload():
    assert "GOOGLE_API_KEY" in friendly_status_error(403, "gemini-4-hydrogen")
    assert "gemini-4-hydrogen" in friendly_status_error(404, "gemini-4-hydrogen")
    assert "rate limit" in friendly_status_error(429, "m").lower()


def test_json_payload_is_single_line():
    frame = sse_event("meta", {"documents": [{"id": "V:1", "title": "A\nB"}]})
    data_line = frame.splitlines()[1]
    assert data_line.startswith("data: ")
    json.loads(data_line[6:])


def test_stream_content_relays_gemini_sse_text():
    body = (
        'data: {"candidates":[{"content":{"parts":[{"text":"Pokkali "}]}}]}\n\n'
        'data: {"candidates":[{"content":{"parts":[{"text":"tolerates salinity."}]}}]}\n\n'
    )

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-goog-api-key"] == "test-key"
        assert "alt=sse" in str(request.url)
        return httpx.Response(200, headers={"content-type": "text/event-stream"}, content=body)

    async def collect():
        return [
            chunk
            async for chunk in stream_content(
                "test-key",
                "gemini-4-hydrogen",
                "system",
                [{"role": "user", "parts": [{"text": "q"}]}],
                transport=httpx.MockTransport(handler),
            )
        ]

    assert asyncio.run(collect()) == ["Pokkali ", "tolerates salinity."]


def test_stream_content_raises_config_error_on_auth_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, json={"error": {"message": "bad key"}})

    async def collect():
        return [
            chunk
            async for chunk in stream_content(
                "bad", "m", "s", [], transport=httpx.MockTransport(handler)
            )
        ]

    with pytest.raises(GeminiError) as excinfo:
        asyncio.run(collect())
    assert excinfo.value.kind == "config"
    assert "GOOGLE_API_KEY" in str(excinfo.value)