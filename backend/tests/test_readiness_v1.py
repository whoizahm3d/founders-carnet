import pytest
from pydantic import ValidationError

from app.services.readiness_v1 import (
    READINESS_DIMENSIONS,
    ReadinessV1Result,
    build_readiness_prompt,
    to_api_dimensions,
)


def _valid_result():
    return {
        "dimensions": [
            {
                "dimension": name,
                "score": 3,
                "reasoning": "The provided profile supports this score.",
                "next_action": "Ask three target users to validate this claim.",
            }
            for name in READINESS_DIMENSIONS
        ]
    }


def test_readiness_v1_uses_canonical_rubric_and_profile_only():
    prompt = build_readiness_prompt({"name": "Example", "problem": None})

    assert "rubric_version: v1" in prompt
    assert "- Problem: NOT PROVIDED" in prompt
    assert "- Startup name: Example" in prompt
    assert "not a funding prediction" in prompt


def test_readiness_v1_requires_all_dimensions_once():
    payload = _valid_result()
    payload["dimensions"][-1]["dimension"] = "team"

    with pytest.raises(ValidationError):
        ReadinessV1Result.model_validate(payload)


def test_business_model_translation_preserves_public_api_name():
    result = ReadinessV1Result.model_validate(_valid_result())

    translated = to_api_dimensions(result)

    assert len(translated) == 7
    assert [item["dimension"] for item in translated] == [
        "business_model_coherence" if name == "business_model" else name
        for name in READINESS_DIMENSIONS
    ]
