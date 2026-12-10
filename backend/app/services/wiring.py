from functools import lru_cache

from fastapi import HTTPException, status

from app.config import get_settings
from app.services.compliance_assistant import ComplianceAnswerService
from app.services.feature_ai import get_encoder
from app.services.llm_gateway import GeminiGateway
from app.services.llm_gateway_logging import write_gateway_call_log


@lru_cache(maxsize=1)
def get_compliance_answer_service() -> ComplianceAnswerService:
    settings = get_settings()
    if settings.gemini_api_key is None or settings.embedding_model_name is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Compliance assistant is not configured",
        )

    configured_models = list(
        dict.fromkeys([*settings.gemini_models, *settings.gemini_fallback_models])
    )
    gateway = GeminiGateway(
        api_key=settings.gemini_api_key.get_secret_value(),
        models=configured_models,
        request_timeout_ms=settings.gemini_request_timeout_ms,
        call_log_writer=write_gateway_call_log,
    )
    return ComplianceAnswerService(
        # Reuse the API lifespan's warmed embedding model. Creating another
        # encoder here reloads the same weights on the first RAG question.
        encoder=get_encoder(),
        gateway=gateway,
        embedding_model=settings.embedding_model_name,
        top_k=settings.compliance_top_k,
        minimum_similarity=settings.compliance_refusal_threshold,
    )


def close_compliance_answer_service() -> None:
    if get_compliance_answer_service.cache_info().currsize:
        get_compliance_answer_service().close()
    get_compliance_answer_service.cache_clear()
