"""Labeler client protocol and Gemini implementation for offline pair grading."""

from __future__ import annotations

import os
import re
import time
from typing import Any, Protocol

from ml.reranker.config import (
    DEFAULT_API_KEY_ENV,
    DEFAULT_MAX_RETRIES,
    DEFAULT_MIN_DELAY_SECONDS,
    DEFAULT_TIMEOUT_SECONDS,
)


class LabelerClient(Protocol):
    """Minimal protocol for an LLM batch grader."""

    model_name: str

    def grade_batch(self, prompt: str) -> str:
        """Send a prompt and return the raw model text response."""
        ...


def _status_code(exc: BaseException) -> int | None:
    value = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    try:
        return int(value) if value is not None else None
    except (TypeError, ValueError):
        return None


class DailyQuotaExhaustedError(RuntimeError):
    """Raised when the API reports a per-day quota limit or long retry delay."""


def _extract_retry_delay_seconds(message: str) -> float | None:
    match = re.search(
        r"retry(?:\s+in|\s*delay[:\s'\"]+)\s*([0-9]+(?:\.[0-9]+)?)\s*s",
        message,
        flags=re.IGNORECASE,
    )
    if match:
        return float(match.group(1))
    return None


def _is_daily_quota_error(exc: BaseException) -> bool:
    code = _status_code(exc)
    msg = str(exc)
    lowered = msg.lower()
    is_rate_limit = code == 429 or any(
        term in lowered for term in ("429", "resource_exhausted", "quota")
    )
    if not is_rate_limit:
        return False
    if any(
        term in lowered
        for term in (
            "per_day",
            "per day",
            "perday",
            "daily",
            "requestsperday",
        )
    ):
        return True
    delay = _extract_retry_delay_seconds(msg)
    return delay is not None and delay > 120.0


def _is_retriable(exc: BaseException) -> bool:
    if _is_daily_quota_error(exc):
        return False
    code = _status_code(exc)
    if code in {401, 403, 404}:
        return False
    if code in {408, 429, 500, 502, 503, 504}:
        return True
    msg = str(exc).lower()
    if any(term in msg for term in ("429", "quota", "rate", "timeout", "unavailable")):
        return True
    return isinstance(exc, (TimeoutError, ConnectionError, OSError))


class GeminiLabelerClient:
    """Gemini client reusing the repo's google-genai SDK pattern and retry style."""

    def __init__(
        self,
        *,
        model_name: str,
        api_key_env: str = DEFAULT_API_KEY_ENV,
        temperature: float = 0.0,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        max_retries: int = DEFAULT_MAX_RETRIES,
        min_delay_seconds: float = DEFAULT_MIN_DELAY_SECONDS,
        client: Any | None = None,
    ) -> None:
        if not model_name.strip():
            raise ValueError("model_name must not be empty")
        self.model_name = model_name.strip()
        self.api_key_env = api_key_env
        self.temperature = temperature
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.min_delay_seconds = min_delay_seconds
        self._client = client
        self._last_call_ts: float | None = None

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        api_key = os.environ.get(self.api_key_env, "").strip()
        if not api_key:
            raise RuntimeError(
                f"Environment variable {self.api_key_env} is required for Gemini calls."
            )
        from google import genai
        from google.genai import types

        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(
                api_version="v1",
                timeout=int(self.timeout_seconds * 1000),
                retry_options={"attempts": 1},
            ),
        )
        return self._client

    def _pace(self) -> None:
        if self.min_delay_seconds <= 0 or self._last_call_ts is None:
            return
        elapsed = time.monotonic() - self._last_call_ts
        remaining = self.min_delay_seconds - elapsed
        if remaining > 0:
            time.sleep(remaining)

    def grade_batch(self, prompt: str) -> str:
        client = self._get_client()
        last_exc: BaseException | None = None
        for attempt in range(self.max_retries):
            self._pace()
            self._last_call_ts = time.monotonic()
            try:
                response = client.models.generate_content(
                    model=self.model_name,
                    contents=prompt,
                    config={
                        "temperature": self.temperature,
                        "response_mime_type": "application/json",
                    },
                )
                text = getattr(response, "text", None)
                if not isinstance(text, str) or not text.strip():
                    raise ValueError("Gemini returned an empty response")
                return text
            except Exception as exc:
                last_exc = exc
                if _is_daily_quota_error(exc):
                    raise DailyQuotaExhaustedError(
                        f"Daily quota exhausted for {self.model_name}: {exc}"
                    ) from exc
                if not _is_retriable(exc) or attempt + 1 >= self.max_retries:
                    raise
                backoff = min(30.0, 1.0 * (2**attempt))
                time.sleep(backoff)
        if last_exc is not None:
            raise last_exc
        raise RuntimeError("Gemini call failed without an exception")
