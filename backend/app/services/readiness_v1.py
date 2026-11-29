"""Load the canonical ML readiness prompt and rubric for backend scoring."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, model_validator

_READINESS_DIR = Path(__file__).resolve().parents[3] / "ml" / "readiness"
_PROMPT_PATH = _READINESS_DIR / "prompt_v1.py"
_RUBRIC_PATH = _READINESS_DIR / "rubric_v1.json"

_spec = importlib.util.spec_from_file_location(
    "carnet_readiness_prompt_v1", _PROMPT_PATH
)
if _spec is None or _spec.loader is None:
    raise RuntimeError(f"Cannot load canonical readiness prompt: {_PROMPT_PATH}")
_prompt_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_prompt_module)
with _RUBRIC_PATH.open(encoding="utf-8") as _rubric_file:
    READINESS_RUBRIC: dict[str, object] = json.load(_rubric_file)

PROMPT_VERSION: str = _prompt_module.PROMPT_VERSION
_build_prompt = _prompt_module.build_prompt

ReadinessDimension = Literal[
    "problem_clarity",
    "market_definition",
    "differentiation",
    "business_model",
    "traction",
    "team",
    "scalability",
]
READINESS_DIMENSIONS = tuple(item["name"] for item in READINESS_RUBRIC["dimensions"])


class ReadinessV1Dimension(BaseModel):
    dimension: ReadinessDimension
    score: int = Field(ge=1, le=5)
    reasoning: str = Field(min_length=1, max_length=1200)
    next_action: str = Field(min_length=1, max_length=500)


class ReadinessV1Result(BaseModel):
    dimensions: list[ReadinessV1Dimension] = Field(min_length=7, max_length=7)
    rubric_version: Literal["readiness-v1"] = "readiness-v1"

    @model_validator(mode="after")
    def require_all_dimensions_once(self) -> ReadinessV1Result:
        actual = [item.dimension for item in self.dimensions]
        if set(actual) != set(READINESS_DIMENSIONS) or len(actual) != len(set(actual)):
            raise ValueError("All seven readiness dimensions must appear exactly once")
        return self


def build_readiness_prompt(profile: dict[str, object]) -> str:
    """Build a prompt from the canonical v1 prompt source and rubric."""
    return _build_prompt(profile, READINESS_RUBRIC)


def to_api_dimensions(result: ReadinessV1Result) -> list[dict[str, object]]:
    """Translate the v1 rubric's business_model name to the stable API field."""
    return [
        {
            "dimension": (
                "business_model_coherence"
                if item.dimension == "business_model"
                else item.dimension
            ),
            "score": item.score,
            "reasoning": item.reasoning,
            "next_action": item.next_action,
        }
        for item in result.dimensions
    ]
