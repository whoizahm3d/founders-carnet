from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app

client = TestClient(app)

VALID_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
VALID_JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
VALID_WEBP = b"RIFF" + b"\x24\x00\x00\x00" + b"WEBP" + b"\x00" * 24


def _register_founder(email: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Photo Tester",
            "consent_accepted": True,
        },
    )
    assert response.status_code == 201, response.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"})
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_profile_photo_requires_authentication():
    assert client.get("/api/v1/users/me/photo").status_code == 401
    assert (
        client.post(
            "/api/v1/users/me/photo",
            headers={"Content-Type": "image/png"},
            content=VALID_PNG,
        ).status_code
        == 401
    )
    assert client.delete("/api/v1/users/me/photo").status_code == 401


def test_profile_photo_upload_get_replace_and_delete(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(get_settings(), "photo_storage_dir", tmp_path)
    headers = _register_founder("photo-flow@example.com")

    # Initial /users/me has no photo
    me_before = client.get("/api/v1/users/me", headers=headers)
    assert me_before.status_code == 200
    assert me_before.json()["has_photo"] is False
    assert me_before.json()["photo_url"] is None
    assert client.get("/api/v1/users/me/photo", headers=headers).status_code == 404

    # Upload PNG
    uploaded = client.post(
        "/api/v1/users/me/photo",
        headers={**headers, "Content-Type": "image/png"},
        content=VALID_PNG,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["has_photo"] is True
    assert uploaded.json()["photo_url"] == "/api/v1/users/me/photo"

    fetched = client.get("/api/v1/users/me/photo", headers=headers)
    assert fetched.status_code == 200
    assert fetched.headers["content-type"].startswith("image/png")
    assert fetched.content == VALID_PNG

    files_after_first = list(tmp_path.rglob("*.*"))
    assert len(files_after_first) == 1
    first_file = files_after_first[0]

    # Replace with WebP (previous file should be removed)
    replaced = client.post(
        "/api/v1/users/me/photo",
        headers={**headers, "Content-Type": "image/webp"},
        content=VALID_WEBP,
    )
    assert replaced.status_code == 200, replaced.text
    assert not first_file.exists()
    files_after_replace = list(tmp_path.rglob("*.*"))
    assert len(files_after_replace) == 1

    fetched_webp = client.get("/api/v1/users/me/photo", headers=headers)
    assert fetched_webp.status_code == 200
    assert fetched_webp.headers["content-type"].startswith("image/webp")
    assert fetched_webp.content == VALID_WEBP

    # Delete photo
    deleted = client.delete("/api/v1/users/me/photo", headers=headers)
    assert deleted.status_code == 204
    assert list(tmp_path.rglob("*.*")) == []

    me_after = client.get("/api/v1/users/me", headers=headers)
    assert me_after.json()["has_photo"] is False
    assert me_after.json()["photo_url"] is None
    assert client.get("/api/v1/users/me/photo", headers=headers).status_code == 404


def test_profile_photo_rejects_wrong_content_type_and_spoofed_signature(
    tmp_path: Path, monkeypatch
):
    monkeypatch.setattr(get_settings(), "photo_storage_dir", tmp_path)
    headers = _register_founder("photo-invalid@example.com")

    wrong_header = client.post(
        "/api/v1/users/me/photo",
        headers={**headers, "Content-Type": "application/pdf"},
        content=b"%PDF-1.4\n",
    )
    assert wrong_header.status_code == 415

    spoofed_bytes = client.post(
        "/api/v1/users/me/photo",
        headers={**headers, "Content-Type": "image/jpeg"},
        content=b"not-actually-a-jpeg-file",
    )
    assert spoofed_bytes.status_code == 415
    assert list(tmp_path.rglob("*.*")) == []


def test_profile_photo_rejects_oversize_upload(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(get_settings(), "photo_storage_dir", tmp_path)
    headers = _register_founder("photo-oversize@example.com")

    too_big = VALID_JPEG + (b"\x00" * (2 * 1024 * 1024))
    response = client.post(
        "/api/v1/users/me/photo",
        headers={**headers, "Content-Type": "image/jpeg"},
        content=too_big,
    )
    assert response.status_code == 413
    assert list(tmp_path.rglob("*.*")) == []
