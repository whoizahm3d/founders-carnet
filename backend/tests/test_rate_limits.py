import time
from types import SimpleNamespace

from conftest import TestSessionLocal
from fastapi.testclient import TestClient

import app.rate_limiter as rate_limiter_module
from app.main import app
from app.models import User
from app.rate_limiter import limiter
from app.security import hash_password


def test_register_limit_returns_generic_429_without_internals():
    limiter.reset()
    limiter.enabled = True
    client = TestClient(app)
    try:
        responses = [
            client.post("/api/v1/auth/register/founder", json={
                "email": f"limit-{number}@example.com",
                "password": "SecurePass123!",
                "full_name": "Rate Limit User",
                "consent_accepted": True,
            })
            for number in range(11)
        ]
    finally:
        limiter.enabled = False
        limiter.reset()

    assert [response.status_code for response in responses[:10]] == [201] * 10
    assert responses[10].status_code == 429
    assert responses[10].json() == {"detail": "Rate limit exceeded"}


def test_unreachable_redis_switches_to_memory_before_auth_request(caplog):
    class UnavailableStorage:
        base_exceptions = ConnectionError

        def check(self):
            raise ConnectionError("Redis is unavailable")

    previous_settings = rate_limiter_module.settings
    previous_storage = limiter._storage
    previous_strategy = limiter._limiter
    previous_storage_uri = limiter._storage_uri
    previous_storage_dead = limiter._storage_dead
    previous_enabled = limiter.enabled
    with TestSessionLocal() as session:
        session.add(
            User(
                email="redis-fallback@example.com",
                full_name="Rate Limit Test",
                hashed_password=hash_password("SecurePass123!"),
                role="founder",
            )
        )
        session.commit()

    limiter._storage = UnavailableStorage()
    rate_limiter_module.settings = SimpleNamespace(
        rate_limit_enabled=True,
        rate_limit_storage_uri=None,
        redis_url="redis://127.0.0.1:6379/0",
    )
    limiter.enabled = True
    limiter._storage_dead = False
    limiter._fallback_storage.reset()
    try:
        with caplog.at_level("WARNING", logger="app.rate_limiter"):
            rate_limiter_module.configure_rate_limiter_storage()
        started = time.perf_counter()
        response = TestClient(app).post(
            "/api/v1/auth/login",
            json={"email": "redis-fallback@example.com", "password": "WrongPass123!"},
        )
        elapsed = time.perf_counter() - started

        assert response.status_code == 401
        assert elapsed < 0.5
        assert limiter._storage_uri == "memory://"
        assert any("storage=memory" in record.message for record in caplog.records)
    finally:
        limiter._storage = previous_storage
        limiter._limiter = previous_strategy
        limiter._storage_uri = previous_storage_uri
        limiter._storage_dead = previous_storage_dead
        limiter.enabled = previous_enabled
        rate_limiter_module.settings = previous_settings
        limiter.reset()
