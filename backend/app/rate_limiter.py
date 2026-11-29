import logging
from urllib.parse import urlsplit

from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)
AUTH_LIMIT = f"{settings.auth_rate_limit_per_minute}/minute"
AI_LIMIT = f"{settings.ai_rate_limit_per_minute}/minute"
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=settings.rate_limit_storage_uri or settings.redis_url,
    storage_options={"socket_connect_timeout": 0.2, "socket_timeout": 0.2},
    headers_enabled=False,
    enabled=settings.rate_limit_enabled,
    in_memory_fallback_enabled=True,
)


def configure_rate_limiter_storage() -> None:
    """Probe Redis before serving requests and select the memory fallback if needed."""
    storage_uri = settings.rate_limit_storage_uri or settings.redis_url
    scheme = urlsplit(storage_uri).scheme.casefold()
    if not settings.rate_limit_enabled:
        logger.info("Rate limiter disabled storage_scheme=%s", scheme)
        return
    if scheme not in {"redis", "rediss", "redis+unix", "valkey", "valkeys", "valkey+unix"}:
        logger.info("Rate limiter storage in use storage_scheme=%s", scheme or "memory")
        return

    storage = limiter._storage
    try:
        available = storage.check()
    except storage.base_exceptions as exc:
        available = False
        error_type = type(exc).__name__
    else:
        error_type = "unavailable"

    if available:
        logger.info("Rate limiter storage in use storage_scheme=%s", scheme)
        return

    if not limiter._in_memory_fallback_enabled or limiter._fallback_limiter is None:
        raise RuntimeError("Redis rate limit storage is unavailable and memory fallback is disabled")
    limiter._storage = limiter._fallback_storage
    limiter._limiter = limiter._fallback_limiter
    limiter._storage_uri = "memory://"
    limiter._storage_dead = False
    logger.warning(
        "Rate limiter storage=memory because Redis is unavailable error_type=%s",
        error_type,
    )
