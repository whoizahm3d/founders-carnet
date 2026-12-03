from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _create_founder_headers(email: str) -> dict[str, str]:
    register = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Test Founder",
            "consent_accepted": True,
        },
    )
    assert register.status_code == 201, register.text
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    consent = client.put(
        "/api/v1/founders/me/profile",
        headers=headers,
        json={"consent_accepted": True},
    )
    assert consent.status_code == 200, consent.text
    return headers


def _base_startup_payload() -> dict[str, object]:
    return {
        "name": "Indus Ledger",
        "description": "Bookkeeping tools for small shops.",
        "sector": "fintech",
        "stage": "mvp",
        "location": "Lahore",
        "business_model": "Monthly PKR subscription",
        "traction_summary": "10 active shops",
        "customer_count": 10,
        "skills": ["python", "accounting"],
    }


def test_startup_defaults_for_team_size_and_is_registered():
    headers = _create_founder_headers("startup-defaults@example.com")
    response = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json=_base_startup_payload(),
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["team_size"] == 1
    assert body["is_registered"] is False


def test_startup_create_and_update_team_size_and_is_registered():
    headers = _create_founder_headers("startup-custom@example.com")
    payload = _base_startup_payload()
    payload["team_size"] = 12
    payload["is_registered"] = True

    created = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json=payload,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["team_size"] == 12
    assert body["is_registered"] is True

    updated = client.patch(
        f"/api/v1/founders/me/startups/{body['id']}",
        headers=headers,
        json={"team_size": 200, "is_registered": False},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["team_size"] == 200
    assert updated.json()["is_registered"] is False

    fetched = client.get("/api/v1/founders/me/startups", headers=headers)
    assert fetched.status_code == 200, fetched.text
    rows = fetched.json()
    assert len(rows) == 1
    assert rows[0]["team_size"] == 200
    assert rows[0]["is_registered"] is False


def test_startup_team_size_validation_limits_and_null_patch():
    headers = _create_founder_headers("startup-limits@example.com")

    for invalid_size in (0, -1, 201, 1.5, "abc"):
        bad_payload = _base_startup_payload()
        bad_payload["team_size"] = invalid_size
        res = client.post(
            "/api/v1/founders/me/startups",
            headers=headers,
            json=bad_payload,
        )
        assert res.status_code == 422

    created = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json=_base_startup_payload(),
    )
    assert created.status_code == 201
    startup_id = created.json()["id"]

    for invalid_size in (0, 201, 1.5, "abc"):
        res = client.patch(
            f"/api/v1/founders/me/startups/{startup_id}",
            headers=headers,
            json={"team_size": invalid_size},
        )
        assert res.status_code == 422

    clear_team = client.patch(
        f"/api/v1/founders/me/startups/{startup_id}",
        headers=headers,
        json={"team_size": None},
    )
    assert clear_team.status_code == 422

    clear_registered = client.patch(
        f"/api/v1/founders/me/startups/{startup_id}",
        headers=headers,
        json={"is_registered": None},
    )
    assert clear_registered.status_code == 422


def test_startup_salary_and_work_mode_round_trip_and_validation():
    headers = _create_founder_headers("startup-study-fields@example.com")

    default_res = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json=_base_startup_payload(),
    )
    assert default_res.status_code == 201, default_res.text
    default_body = default_res.json()
    assert default_body["offered_salary_min"] is None
    assert default_body["offered_salary_max"] is None
    assert default_body["work_mode"] is None

    updated = client.patch(
        f"/api/v1/founders/me/startups/{default_body['id']}",
        headers=headers,
        json={
            "offered_salary_min": 80000,
            "offered_salary_max": 200000,
            "work_mode": "hybrid",
        },
    )
    assert updated.status_code == 200, updated.text
    assert float(updated.json()["offered_salary_min"]) == 80000.0
    assert float(updated.json()["offered_salary_max"]) == 200000.0
    assert updated.json()["work_mode"] == "hybrid"

    fetched = client.get("/api/v1/founders/me/startups", headers=headers)
    assert fetched.status_code == 200
    assert float(fetched.json()[0]["offered_salary_min"]) == 80000.0
    assert float(fetched.json()[0]["offered_salary_max"]) == 200000.0
    assert fetched.json()[0]["work_mode"] == "hybrid"

    # 422 cases: negative, min > max, bad work_mode
    bad_range = {
        **_base_startup_payload(),
        "offered_salary_min": 300000,
        "offered_salary_max": 100000,
    }
    assert client.post("/api/v1/founders/me/startups", headers=headers, json=bad_range).status_code == 422

    bad_neg = {**_base_startup_payload(), "offered_salary_min": -1}
    assert client.post("/api/v1/founders/me/startups", headers=headers, json=bad_neg).status_code == 422

    bad_mode = {**_base_startup_payload(), "work_mode": "office"}
    assert client.post("/api/v1/founders/me/startups", headers=headers, json=bad_mode).status_code == 422

    assert client.patch(
        f"/api/v1/founders/me/startups/{default_body['id']}",
        headers=headers,
        json={"offered_salary_min": 250000},
    ).status_code == 422
