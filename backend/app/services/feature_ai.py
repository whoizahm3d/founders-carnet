"""Configured embeddings and the sole Gemini gateway for Features 1, 3, and 4."""

import os
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException, status
from rag.compliance.embeddings import SentenceTransformerEncoder

from app.config import get_settings
from app.services.llm_cache import StructuredResponseDiskCache
from app.services.llm_gateway import GeminiGateway
from app.services.llm_gateway_logging import write_gateway_call_log

_REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
_RAG_MODEL_CACHE = _REPOSITORY_ROOT / "rag" / "cache" / "models"
_MODEL_WEIGHT_NAMES = ("model.safetensors", "pytorch_model.bin")


def _has_model_weights(folder: Path) -> bool:
    return any((folder / name).is_file() for name in _MODEL_WEIGHT_NAMES) or any(
        folder.glob("model-*-of-*.safetensors")
    )


def _model_is_cached(model_name: str) -> bool:
    local_model = Path(model_name)
    if (
        local_model.is_dir()
        and (local_model / "config.json").is_file()
        and _has_model_weights(local_model)
    ):
        return True

    model_cache = _RAG_MODEL_CACHE / f"models--{model_name.replace('/', '--')}"
    snapshots = model_cache / "snapshots"
    if not snapshots.is_dir():
        return False
    return any(
        (snapshot / "config.json").is_file()
        and _has_model_weights(snapshot)
        for snapshot in snapshots.iterdir()
        if snapshot.is_dir()
    )


@lru_cache(maxsize=1)
def get_gateway() -> GeminiGateway:
    settings = get_settings()
    if settings.gemini_api_key is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service is not configured",
        )
    configured_models = list(
        dict.fromkeys([*settings.gemini_models, *settings.gemini_fallback_models])
    )
    return GeminiGateway(
        api_key=settings.gemini_api_key.get_secret_value(),
        models=configured_models,
        request_timeout_ms=settings.gemini_request_timeout_ms,
        cache=StructuredResponseDiskCache(settings.llm_cache_dir),
        call_log_writer=write_gateway_call_log,
    )


@lru_cache(maxsize=1)
def get_encoder() -> SentenceTransformerEncoder:
    settings = get_settings()
    if not settings.embedding_model_name:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Embedding model is not configured",
        )
    if _model_is_cached(settings.embedding_model_name):
        os.environ["HF_HUB_OFFLINE"] = "1"
    return SentenceTransformerEncoder(settings.embedding_model_name)


def warm_feature_encoder() -> SentenceTransformerEncoder:
    """Load and warm the process-wide matching encoder during API startup."""
    encoder = get_encoder()
    encoder.encode(["Founders Carnet startup matching warmup"])
    return encoder


def clear_feature_clients() -> None:
    if get_gateway.cache_info().currsize:
        get_gateway().close()
    get_gateway.cache_clear()
    get_encoder.cache_clear()
