"""Tests for user onboarding timestamps and guided tour state (migration 0034)."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register_and_login(email: str) -> dict[str, str]:
    cred = "Onboarding" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Bilal Ahmed",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_onboarding_unauthenticated_returns_401():
    res_event = client.post("/api/v1/users/me/onboarding", json={"event": "seen"})
    assert res_event.status_code == 401

    res_reset = client.post("/api/v1/users/me/onboarding/reset")
    assert res_reset.status_code == 401


def test_onboarding_defaults_seen_completed_idempotency_and_reset():
    headers = _register_and_login("onboarding-flow@example.com")

    me_initial = client.get("/api/v1/users/me", headers=headers)
    assert me_initial.status_code == 200
    assert me_initial.json()["onboarding_seen_at"] is None
    assert me_initial.json()["tour_completed_at"] is None

    # seen sets onboarding_seen_at only
    seen_res = client.post(
        "/api/v1/users/me/onboarding", headers=headers, json={"event": "seen"}
    )
    assert seen_res.status_code == 200
    first_seen_at = seen_res.json()["onboarding_seen_at"]
    assert first_seen_at is not None
    assert seen_res.json()["tour_completed_at"] is None

    # idempotent seen does not overwrite
    seen_again = client.post(
        "/api/v1/users/me/onboarding", headers=headers, json={"event": "seen"}
    )
    assert seen_again.status_code == 200
    assert seen_again.json()["onboarding_seen_at"] == first_seen_at

    # tour_completed sets tour_completed_at and keeps onboarding_seen_at
    comp_res = client.post(
        "/api/v1/users/me/onboarding", headers=headers, json={"event": "tour_completed"}
    )
    assert comp_res.status_code == 200
    first_completed_at = comp_res.json()["tour_completed_at"]
    assert first_completed_at is not None
    assert comp_res.json()["onboarding_seen_at"] == first_seen_at

    # idempotent tour_completed
    comp_again = client.post(
        "/api/v1/users/me/onboarding", headers=headers, json={"event": "tour_completed"}
    )
    assert comp_again.status_code == 200
    assert comp_again.json()["tour_completed_at"] == first_completed_at

    # reset clears tour_completed_at only
    reset_res = client.post("/api/v1/users/me/onboarding/reset", headers=headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["tour_completed_at"] is None
    assert reset_res.json()["onboarding_seen_at"] == first_seen_at


def test_onboarding_tour_dismissed_sets_both_if_null():
    headers = _register_and_login("onboarding-dismiss@example.com")

    dismiss_res = client.post(
        "/api/v1/users/me/onboarding", headers=headers, json={"event": "tour_dismissed"}
    )
    assert dismiss_res.status_code == 200
    body = dismiss_res.json()
    assert body["onboarding_seen_at"] is not None
    assert body["tour_completed_at"] is not None
