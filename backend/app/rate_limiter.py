import logging
from urllib.parse import urlsplit

from redis import Redis
from redis.exceptions import RedisError
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger(__name__)
AUTH_LIMIT = f"{settings.auth_rate_limit_per_minute}/minute"
AI_LIMIT = f"{settings.ai_rate_limit_per_minute}/minute"
REDIS_TIMEOUT_SECONDS = 0.1


def _probe_redis(storage_uri: str) -> None:
    client = Redis.from_url(
        storage_uri,
        socket_connect_timeout=REDIS_TIMEOUT_SECONDS,
        socket_timeout=REDIS_TIMEOUT_SECONDS,
    )
    try:
        client.ping()
    finally:
        client.close()


def _select_storage_uri(storage_uri: str) -> str:
    if not settings.rate_limit_enabled:
        logger.info("Rate limiting is disabled")
        return "memory://"

    if storage_uri == "memory://":
        logger.info("Rate limit storage selected: in-memory")
        return storage_uri

    if not storage_uri.startswith(("redis://", "rediss://")):
        logger.info("Rate limit storage selected: configured backend")
        return storage_uri

    try:
        _probe_redis(storage_uri)
    except RedisError as exc:
        logger.warning(
            "Rate limit storage selected: in-memory; Redis was unavailable at startup (%s)",
            type(exc).__name__,
        )
        return "memory://"

    logger.info("Rate limit storage selected: Redis, with in-memory fallback enabled")
    return storage_uri


storage_uri = _select_storage_uri(
    settings.rate_limit_storage_uri or settings.redis_url
)
storage_options = (
    {
        "socket_connect_timeout": REDIS_TIMEOUT_SECONDS,
        "socket_timeout": REDIS_TIMEOUT_SECONDS,
    }
    if storage_uri.startswith(("redis://", "rediss://"))
    else {}
)
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=storage_uri,
    storage_options=storage_options,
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
        active_scheme = urlsplit(limiter._storage_uri or '').scheme.casefold() or scheme
        logger.info("Rate limiter storage in use storage_scheme=%s", active_scheme)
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
