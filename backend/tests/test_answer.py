"""Tests for readable, citation-validated assistant answers."""

import asyncio

import pytest

from answer import (
    AnswerValidationError,
    build_citation_lookup,
    build_fallback_answer,
    generate_answer,
    validate_markdown_answer,
)
from assistant import build_index, get_retriever
from gemini import GeminiError
from openrouter import OpenRouterError

GENESYS_UUID = "567b14d8-7721-481b-9b90-e252cb747031"

VARIETIES = [
    {
        "id": "v1",
        "name": "Pokkali",
        "crop_type": "Rice",
        "category": "Landrace",
        "origin_state": "Kerala",
        "salinity_tolerance": 5,
        "flood_tolerance": 4,
        "data_confidence": "Medium",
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
]

REGIONS = [
    {
        "id": "r1",
        "name": "Wayanad",
        "state": "Kerala",
        "primary_stress": "flood",
        "vulnerability_score": 0.72,
    }
]

BANKS = [
    {
        "id": "b1",
        "name": "NBPGR Regional Station Thrissur",
        "state": "Kerala",
        "district": "Thrissur",
        "varieties_count": 1204,
    }
]


@pytest.fixture()
def index():
    return build_index(VARIETIES, REGIONS, BANKS)


@pytest.fixture()
def documents(index):
    return get_retriever(index, "lexical").search("Pokkali")


@pytest.fixture()
def lookup(index, documents):
    return build_citation_lookup(documents, index.aggregate)


def test_validate_markdown_replaces_only_retrieved_citation_ids(lookup):
    answer = validate_markdown_answer(
        "**Pokkali** is recorded with salinity tolerance 5/5 [V:v1].",
        lookup,
    )

    assert answer["markdown"] == "**Pokkali** is recorded with salinity tolerance 5/5 [1]."
    assert answer["citations"] == [
        {
            "id": "V:v1",
            "label": "Pokkali — Rice from Kerala",
            "type": "variety",
            "href": "/varieties/v1",
        }
    ]
    assert answer["fallback"] is False


def test_validate_markdown_supports_uuid_backed_record_ids():
    record_id = f"V:{GENESYS_UUID}"
    lookup = {
        record_id: {
            "id": record_id,
            "label": "Traditional rice variety",
            "type": "variety",
            "href": "/varieties/example",
        }
    }

    answer = validate_markdown_answer(f"Recorded rice variety [{record_id}].", lookup)

    assert GENESYS_UUID not in answer["markdown"]
    assert answer["markdown"].endswith("[1].")


def test_validate_markdown_allows_general_crop_guidance_without_citations(lookup):
    answer = validate_markdown_answer(
        "**Maize** grows best in warm conditions with well-drained soil.",
        lookup,
    )

    assert answer["markdown"].startswith("**Maize**")
    assert answer["citations"] == []


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ('{"summary":"not markdown"}', "Markdown"),
        ("Unknown record [V:999].", "not among the retrieved"),
        ("Source [V:v1](https://example.com).", "unverified links"),
        ("A modelled record [V:v1].", "must not label"),
    ],
)
def test_validate_markdown_rejects_unformatted_or_unsupported_content(
    lookup, text, reason
):
    with pytest.raises(AnswerValidationError, match=reason):
        validate_markdown_answer(text, lookup)


def test_fallback_is_readable_markdown_with_linked_citations(index, documents, lookup):
    answer = build_fallback_answer(
        "Tell me about Pokkali", documents, index.aggregate, lookup
    )

    assert answer["fallback"] is True
    assert answer["markdown"].startswith(
        "I couldn’t produce a complete answer, but these retrieved catalogue records"
    )
    assert "### Pokkali [1]" in answer["markdown"]
    assert "**Crop:** Rice" in answer["markdown"]
    assert answer["citations"][0]["id"] == "V:v1"


def test_fallback_without_matches_explains_catalogue_scope_and_price_gap(index, lookup):
    answer = build_fallback_answer(
        "What is the market price of basmati rice?",
        [],
        index.aggregate,
        lookup,
    )

    assert "couldn’t find a matching record" in answer["markdown"]
    assert "does not have a verified market-price dataset" in answer["markdown"]
    assert answer["citations"][0]["id"] == "CATALOGUE"


def test_generate_answer_retries_invalid_markdown_then_falls_back(
    index, documents, lookup
):
    calls = []

    async def fake_stream(api_key, model, instruction, contents, **kwargs):
        calls.append(instruction)
        yield '{"summary":"not markdown"}'

    result = asyncio.run(
        generate_answer(
            api_key="k",
            model="m",
            system_instruction="base",
            contents=[],
            lookup=lookup,
            documents=documents,
            aggregate=index.aggregate,
            message="Tell me about Pokkali",
            stream_fn=fake_stream,
        )
    )

    assert result.fallback is True
    assert result.attempts == 2
    assert len(calls) == 2
    assert "previous reply was rejected" in calls[1]
    assert "Pokkali" in result.answer["markdown"]


def test_generate_answer_accepts_valid_markdown_on_retry(index, documents, lookup):
    outputs = ["Unknown record [V:999].", "**Pokkali** is recorded as rice [V:v1]."]

    async def fake_stream(api_key, model, instruction, contents, **kwargs):
        yield outputs.pop(0)

    result = asyncio.run(
        generate_answer(
            api_key="k",
            model="m",
            system_instruction="base",
            contents=[],
            lookup=lookup,
            documents=documents,
            aggregate=index.aggregate,
            message="Tell me about Pokkali",
            stream_fn=fake_stream,
        )
    )

    assert result.fallback is False
    assert result.attempts == 2
    assert result.answer["markdown"] == "**Pokkali** is recorded as rice [1]."


def test_generate_answer_accepts_general_answer_without_sources(index, documents, lookup):
    async def fake_stream(api_key, model, instruction, contents, **kwargs):
        yield "Rice seedlings need consistent moisture while establishing."

    result = asyncio.run(
        generate_answer(
            api_key="k",
            model="m",
            system_instruction="base",
            contents=[],
            lookup=lookup,
            documents=documents,
            aggregate=index.aggregate,
            message="How should I water newly transplanted rice?",
            stream_fn=fake_stream,
        )
    )

    assert result.fallback is False
    assert result.attempts == 1
    assert result.answer["citations"] == []


def test_generate_answer_retries_empty_openrouter_response(index, documents, lookup):
    calls = []

    async def fake_stream(api_key, model, instruction, contents, **kwargs):
        calls.append(instruction)
        if len(calls) == 1:
            raise OpenRouterError("empty response", kind="empty")
        yield "Pokkali is recorded as rice [V:v1]."

    result = asyncio.run(
        generate_answer(
            api_key="k",
            model="m",
            system_instruction="base",
            contents=[],
            lookup=lookup,
            documents=documents,
            aggregate=index.aggregate,
            message="Tell me about Pokkali",
            stream_fn=fake_stream,
        )
    )

    assert result.fallback is False
    assert result.attempts == 2
    assert len(calls) == 2


def test_generate_answer_does_not_mask_provider_config_errors(index, documents, lookup):
    async def fake_stream(api_key, model, instruction, contents, **kwargs):
        raise GeminiError("bad key", kind="config")
        yield  # pragma: no cover

    with pytest.raises(GeminiError):
        asyncio.run(
            generate_answer(
                api_key="k",
                model="m",
                system_instruction="base",
                contents=[],
                lookup=lookup,
                documents=documents,
                aggregate=index.aggregate,
                message="Tell me about Pokkali",
                stream_fn=fake_stream,
            )
        )
