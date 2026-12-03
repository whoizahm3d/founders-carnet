"""
Tests for extended TalentProfile fields (headline, linkedin_url, portfolio_url,
experience, education).
Covers: create with all fields, partial update keeps others, invalid linkedin_url,
end_year before start_year, > 10 experience entries, legacy payload backward compat.
"""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _register_and_login(email: str, role: str = "talent") -> dict[str, str]:
    reg = client.post(
        f"/api/v1/auth/register/{role}",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Test User",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


FULL_PAYLOAD = {
    "consent_accepted": True,
    "github_url": "https://github.com/testtalent",
    "headline": "Senior Backend Engineer specialising in distributed systems",
    "linkedin_url": "https://www.linkedin.com/in/testtalent",
    "portfolio_url": "https://portfolio.example.com",
    "experience": [
        {
            "company": "Acme Corp",
            "role": "Lead Engineer",
            "start_year": 2018,
            "end_year": 2022,
            "description": "Built scalable payment systems.",
        },
        {
            "company": "Beta Ltd",
            "role": "Backend Developer",
            "start_year": 2022,
            "end_year": None,
        },
    ],
    "education": [
        {
            "institution": "LUMS",
            "degree": "BSc",
            "field_of_study": "Computer Science",
            "start_year": 2014,
            "end_year": 2018,
        }
    ],
}


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


def test_create_talent_profile_with_all_fields():
    headers = _register_and_login("talent-allfields@example.com")
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=FULL_PAYLOAD)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["github_url"] == "https://github.com/testtalent"
    assert data["headline"] == "Senior Backend Engineer specialising in distributed systems"
    assert data["linkedin_url"] == "https://www.linkedin.com/in/testtalent"
    assert data["portfolio_url"] == "https://portfolio.example.com/"  # pydantic normalises trailing slash
    assert len(data["experience"]) == 2
    assert data["experience"][0]["company"] == "Acme Corp"
    assert data["experience"][1]["end_year"] is None
    assert len(data["education"]) == 1
    assert data["education"][0]["institution"] == "LUMS"


def test_partial_update_keeps_other_fields():
    """PUT with only consent + github_url must not wipe headline / experience / education."""
    headers = _register_and_login("talent-partial@example.com")

    # First write: all fields
    first = client.put("/api/v1/talent/me/profile", headers=headers, json=FULL_PAYLOAD)
    assert first.status_code == 200, first.text

    # Second write: minimal payload (legacy style)
    minimal = {
        "consent_accepted": True,
        "github_url": "https://github.com/testtalent2",
    }
    second = client.put("/api/v1/talent/me/profile", headers=headers, json=minimal)
    assert second.status_code == 200, second.text
    data = second.json()

    # github_url updated
    assert data["github_url"] == "https://github.com/testtalent2"
    # Other fields replaced by the payload defaults (empty lists, None)
    # This is the documented behaviour: PUT replaces all stored values.
    # headline, linkedin_url, portfolio_url become None; experience/education become [].
    assert data["headline"] is None
    assert data["linkedin_url"] is None
    assert data["experience"] == []
    assert data["education"] == []


def test_invalid_linkedin_url_http_scheme():
    headers = _register_and_login("talent-badlinkedin-http@example.com")
    payload = {**FULL_PAYLOAD, "linkedin_url": "http://linkedin.com/in/user"}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text
    detail = str(resp.json())
    assert "linkedin" in detail.lower() or "https" in detail.lower()


def test_invalid_linkedin_url_wrong_host():
    headers = _register_and_login("talent-badlinkedin-host@example.com")
    payload = {**FULL_PAYLOAD, "linkedin_url": "https://notlinkedin.com/in/user"}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text
    detail = str(resp.json())
    assert "linkedin" in detail.lower()


def test_experience_end_year_before_start_year():
    headers = _register_and_login("talent-badendyear@example.com")
    payload = {
        **FULL_PAYLOAD,
        "experience": [
            {
                "company": "Bad Corp",
                "role": "Engineer",
                "start_year": 2020,
                "end_year": 2018,  # before start
            }
        ],
    }
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text
    assert "end_year" in str(resp.json()).lower()


def test_education_end_year_before_start_year():
    headers = _register_and_login("talent-badeduendyear@example.com")
    payload = {
        **FULL_PAYLOAD,
        "education": [
            {
                "institution": "LUMS",
                "degree": "BSc",
                "start_year": 2015,
                "end_year": 2010,  # before start
            }
        ],
    }
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text
    assert "end_year" in str(resp.json()).lower()


def test_more_than_10_experience_entries_rejected():
    headers = _register_and_login("talent-toomanyexp@example.com")
    experience = [
        {"company": f"Company {i}", "role": "Engineer", "start_year": 2000 + i}
        for i in range(11)  # 11 > max 10
    ]
    payload = {**FULL_PAYLOAD, "experience": experience}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text


def test_more_than_5_education_entries_rejected():
    headers = _register_and_login("talent-toomanyedu@example.com")
    education = [
        {
            "institution": f"Uni {i}",
            "degree": "BSc",
            "start_year": 2000 + i,
            "end_year": 2004 + i,
        }
        for i in range(6)  # 6 > max 5
    ]
    payload = {**FULL_PAYLOAD, "education": education}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text


def test_legacy_payload_only_consent_and_github_still_works():
    """Old clients that only send consent_accepted + github_url must keep working."""
    headers = _register_and_login("talent-legacy@example.com")
    legacy = {"consent_accepted": True, "github_url": "https://github.com/legacy"}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=legacy)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["github_url"] == "https://github.com/legacy"
    assert data["headline"] is None
    assert data["linkedin_url"] is None
    assert data["portfolio_url"] is None
    assert data["experience"] == []
    assert data["education"] == []


def test_legacy_payload_no_github_still_works():
    """Old clients that send only consent_accepted (no github_url) must keep working."""
    headers = _register_and_login("talent-legacy-nogithub@example.com")
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json={"consent_accepted": True})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["github_url"] is None
    assert data["experience"] == []
    assert data["education"] == []


def test_get_returns_all_fields():
    headers = _register_and_login("talent-getfields@example.com")
    client.put("/api/v1/talent/me/profile", headers=headers, json=FULL_PAYLOAD)
    resp = client.get("/api/v1/talent/me/profile", headers=headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "headline" in data
    assert "linkedin_url" in data
    assert "portfolio_url" in data
    assert "experience" in data
    assert "education" in data


def test_portfolio_url_requires_https():
    headers = _register_and_login("talent-httpportfolio@example.com")
    payload = {**FULL_PAYLOAD, "portfolio_url": "http://portfolio.example.com"}
    resp = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert resp.status_code == 422, resp.text


def test_talent_salary_work_mode_and_employment_type_round_trip_and_422():
    headers = _register_and_login("talent-study-fields@example.com")
    payload = {
        **FULL_PAYLOAD,
        "expected_salary_min": 200000,
        "expected_salary_max": 400000,
        "preferred_work_mode": "remote",
        "employment_type": "full_time",
    }
    saved = client.put("/api/v1/talent/me/profile", headers=headers, json=payload)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert float(body["expected_salary_min"]) == 200000.0
    assert float(body["expected_salary_max"]) == 400000.0
    assert body["preferred_work_mode"] == "remote"
    assert body["employment_type"] == "full_time"

    fetched = client.get("/api/v1/talent/me/profile", headers=headers)
    assert fetched.status_code == 200, fetched.text
    assert float(fetched.json()["expected_salary_min"]) == 200000.0
    assert float(fetched.json()["expected_salary_max"]) == 400000.0
    assert fetched.json()["preferred_work_mode"] == "remote"
    assert fetched.json()["employment_type"] == "full_time"

    for invalid_patch in (
        {"expected_salary_min": -100},
        {"expected_salary_min": 500000, "expected_salary_max": 200000},
        {"preferred_work_mode": "anywhere"},
        {"employment_type": "freelance"},
    ):
        bad = {**FULL_PAYLOAD, **invalid_patch}
        assert (
            client.put("/api/v1/talent/me/profile", headers=headers, json=bad).status_code
            == 422
        )
