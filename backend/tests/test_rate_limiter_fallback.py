import logging
import socket
import time

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from limits.storage import storage_from_string
from redis.exceptions import ConnectionError as RedisConnectionError

from app import rate_limiter
from app.main import app
from app.models import User
from app.rate_limiter import REDIS_TIMEOUT_SECONDS, limiter
from app.security import hash_password

client = TestClient(app)


def test_unreachable_redis_selects_memory_and_logs(monkeypatch, caplog):
    def fail_probe(_storage_uri):
        raise RedisConnectionError("Redis unavailable")

    monkeypatch.setattr(rate_limiter.settings, "rate_limit_enabled", True)
    monkeypatch.setattr(rate_limiter, "_probe_redis", fail_probe)
    with caplog.at_level(logging.WARNING, logger="app.rate_limiter"):
        selected = rate_limiter._select_storage_uri("redis://localhost:6379/0")

    assert selected == "memory://"
    assert "Rate limit storage selected: in-memory" in caplog.text


def test_redis_storage_probe_has_bounded_timeouts(monkeypatch):
    from app import rate_limiter

    captured = {}

    class FakeRedis:
        def ping(self):
            return True

        def close(self):
            return None

    def fake_from_url(_uri, **options):
        captured.update(options)
        return FakeRedis()

    monkeypatch.setattr(rate_limiter.Redis, "from_url", staticmethod(fake_from_url))
    rate_limiter._probe_redis("redis://localhost:6379/0")

    assert captured == {
        "socket_connect_timeout": REDIS_TIMEOUT_SECONDS,
        "socket_timeout": REDIS_TIMEOUT_SECONDS,
    }


def test_wrong_password_login_uses_quick_memory_fallback_when_redis_is_down(
    monkeypatch,
):
    with TestSessionLocal() as session:
        session.add(
            User(
                email="rate-limit-fallback@example.com",
                full_name="Rate Limit Test",
                hashed_password=hash_password("CorrectPass123!"),
                role="founder",
                is_active=True,
            )
        )
        session.commit()

    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        unavailable_port = listener.getsockname()[1]

    redis_storage = storage_from_string(
        f"redis://127.0.0.1:{unavailable_port}/0",
        socket_connect_timeout=REDIS_TIMEOUT_SECONDS,
        socket_timeout=REDIS_TIMEOUT_SECONDS,
    )
    monkeypatch.setattr(limiter, "_storage", redis_storage)
    monkeypatch.setattr(limiter._limiter, "storage", redis_storage)
    monkeypatch.setattr(limiter, "_storage_dead", False)
    monkeypatch.setattr(limiter, "enabled", True)

    started = time.perf_counter()
    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "rate-limit-fallback@example.com",
            "password": "WrongPass123!",
        },
    )
    elapsed = time.perf_counter() - started

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid credentials"}
    assert limiter._storage_dead is True
    assert elapsed < 2.0
