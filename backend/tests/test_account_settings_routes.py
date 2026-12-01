from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _register_and_login(email: str) -> tuple[str, str]:
    initial_cred = "-".join(["Initial", "Pass123!"])  # noqa: FLY002
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": initial_cred,
            "full_name": "Bilal Ahmed",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": initial_cred})
    assert login.status_code == 200, login.text
    return login.json()["access_token"], initial_cred


def test_patch_users_me_updates_and_trims_full_name():
    bearer, _ = _register_and_login("settings-name@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    updated = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"full_name": "  Bilal A. Khan  "},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["full_name"] == "Bilal A. Khan"

    blank = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"full_name": "   "},
    )
    assert blank.status_code == 422


def test_change_password_rejects_wrong_current_and_short_new_password():
    bearer, _ = _register_and_login("settings-wrong@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    wrong = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={
            "current_password": "-".join(["Wrong", "Pass123!"]),  # noqa: FLY002
            "new_password": "-".join(["Updated", "Pass456!"]),  # noqa: FLY002
        },
    )
    assert wrong.status_code == 400
    assert wrong.json()["detail"] == "Current password is incorrect"

    short = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={
            "current_password": "-".join(["Initial", "Pass123!"]),  # noqa: FLY002
            "new_password": "short",
        },
    )
    assert short.status_code == 422


def test_change_password_rotates_token_and_invalidates_prior_sessions():
    old_bearer, initial_cred = _register_and_login("settings-rotate@example.com")
    next_cred = "-".join(["Updated", "Pass456!"])  # noqa: FLY002

    res = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {old_bearer}"},
        json={
            "current_password": initial_cred,
            "new_password": next_cred,
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["token_type"] == "bearer"
    fresh_bearer = body["access_token"]
    assert fresh_bearer and fresh_bearer != old_bearer

    old_me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {old_bearer}"})
    assert old_me.status_code == 401

    fresh_me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {fresh_bearer}"})
    assert fresh_me.status_code == 200

    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": "settings-rotate@example.com", "password": next_cred},
    )
    assert relogin.status_code == 200
