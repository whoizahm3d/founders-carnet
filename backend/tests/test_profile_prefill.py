"""Tests for talent profile prefill from resume and resume freshness (FR-5, FR-6, NFR-7)."""

import io
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.database import get_db
from app.feature_models import ResumeOptimization
from app.main import app
from app.resume_schemas import (
    RawPrefillEducation,
    RawPrefillExperience,
    RawResumeProfilePrefill,
    ResumeLineSuggestion,
    ResumeOptimizationResult,
)
from app.services.feature_ai import get_gateway

client = TestClient(app)


def _make_sample_pdf(lines: list[str]) -> bytes:
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    text_cmds = ["BT", "/F1 12 Tf", "72 720 Td"]
    for idx, line in enumerate(lines):
        if idx > 0:
            text_cmds.append("0 -18 Td")
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        text_cmds.append(f"({escaped}) Tj")
    text_cmds.append("ET")
    stream = DecodedStreamObject()
    stream.set_data("\n".join(text_cmds).encode("latin-1"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font)})}
    )
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


class _FakeGateway:
    model_name = "fake-gemini"

    def __init__(self, responses: list | None = None, *, fail: bool = False):
        self._responses = list(responses or [])
        self._fail = fail
        self.calls: list[dict] = []

    def generate_structured(self, **kwargs):
        self.calls.append(kwargs)
        if self._fail:
            raise RuntimeError("mock gateway failure")
        return self._responses.pop(0)


def _setup_talent(email: str) -> dict[str, str]:
    cred = "Talent" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/talent",
        json={
            "email": email,
            "password": cred,
            "full_name": "Hamza Iqbal",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _upload_resume(headers: dict[str, str], lines: list[str]) -> dict:
    pdf_bytes = _make_sample_pdf(lines)
    initial_result = ResumeOptimizationResult(
        suggestions=[
            ResumeLineSuggestion(
                line_number=2,
                before=lines[1],
                after="Engineered FastAPI APIs for fintech payments",
                reasoning="Stronger action verb.",
            )
        ]
    )
    # Second call in /resumes/optimize is ATS enrichment; fail or return minimal to let upload succeed.
    gateway = _FakeGateway([initial_result])
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        res = client.post(
            "/api/v1/resumes/optimize?target_role=Backend+Engineer",
            headers={
                **headers,
                "Content-Type": "application/pdf",
                "X-Resume-Processing-Consent": "true",
            },
            content=pdf_bytes,
        )
        assert res.status_code == 201, res.text
        return res.json()
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_prefill_happy_path_drops_invalid_and_persists_nothing(tmp_path, monkeypatch):
    monkeypatch.setenv("RESUME_STORAGE_DIR", str(tmp_path))
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        headers = _setup_talent("prefill-happy@example.com")
        lines = [
            "Hamza Iqbal | Lahore",
            "Built FastAPI APIs at PayPak (2022-2025)",
            "BSc Computer Science at FAST NUCES (2018-2022)",
        ]
        uploaded = _upload_resume(headers, lines)
        opt_id = uploaded["id"]

        raw_prefill = RawResumeProfilePrefill(
            headline="Backend Engineer specializing in FastAPI",
            skills=[
                "Python",
                "python",  # duplicate case-insensitive -> dropped
                "FastAPI",
                "x" * 45,  # > 40 chars -> dropped
            ],
            experience=[
                RawPrefillExperience(
                    company="PayPak",
                    role="Backend Engineer",
                    start_year=2022,
                    end_year=2025,
                    description="Built FastAPI APIs.",
                ),
                RawPrefillExperience(
                    company="Invalid Co",
                    role="Developer",
                    start_year=2024,
                    end_year=2020,  # end_year < start_year -> dropped
                ),
                RawPrefillExperience(
                    company="",  # empty -> dropped
                    role="Intern",
                    start_year=2021,
                ),
            ],
            education=[
                RawPrefillEducation(
                    institution="FAST NUCES",
                    degree="BS",
                    field_of_study="Computer Science",
                    start_year=2018,
                    end_year=2022,
                ),
                RawPrefillEducation(
                    institution="Ancient Uni",
                    degree="BA",
                    start_year=1900,  # < 1950 -> dropped
                ),
            ],
        )
        gateway = _FakeGateway([raw_prefill])
        app.dependency_overrides[get_gateway] = lambda: gateway
        try:
            res = client.post(
                f"/api/v1/talent/profile/prefill-from-resume/{opt_id}",
                headers={**headers, "X-Resume-Processing-Consent": "true"},
            )
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["optimization_id"] == opt_id
            assert body["headline"] == "Backend Engineer specializing in FastAPI"
            assert body["skills"] == ["Python", "FastAPI"]
            assert len(body["experience"]) == 1
            assert body["experience"][0]["company"] == "PayPak"
            assert body["experience"][0]["role"] == "Backend Engineer"
            assert len(body["education"]) == 1
            assert body["education"][0]["institution"] == "FAST NUCES"

            # Cache key inputs include optimization_id and prompt_version
            assert len(gateway.calls) == 1
            assert gateway.calls[0]["payload"]["optimization_id"] == opt_id
            assert gateway.calls[0]["prompt_version"] == "talent-profile-prefill-v1"

            # Nothing persisted to talent profile
            profile_res = client.get("/api/v1/talent/me/profile", headers=headers)
            assert profile_res.status_code == 404
        finally:
            app.dependency_overrides.pop(get_gateway, None)
    finally:
        get_settings.cache_clear()


def test_prefill_ownership_consent_and_gateway_failure(tmp_path, monkeypatch):
    monkeypatch.setenv("RESUME_STORAGE_DIR", str(tmp_path))
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        headers_a = _setup_talent("prefill-owner@example.com")
        headers_b = _setup_talent("prefill-other@example.com")
        uploaded = _upload_resume(
            headers_a,
            ["Hamza Iqbal", "Built settlement APIs"],
        )
        opt_id = uploaded["id"]

        # Missing consent header -> 403
        app.dependency_overrides[get_gateway] = lambda: _FakeGateway([])
        try:
            no_consent = client.post(
                f"/api/v1/talent/profile/prefill-from-resume/{opt_id}",
                headers=headers_a,
            )
            assert no_consent.status_code == 403

            # Foreign optimization id -> 404
            foreign = client.post(
                f"/api/v1/talent/profile/prefill-from-resume/{opt_id}",
                headers={**headers_b, "X-Resume-Processing-Consent": "true"},
            )
            assert foreign.status_code == 404
        finally:
            app.dependency_overrides.pop(get_gateway, None)

        # Gateway failure -> 502 with standard detail shape
        app.dependency_overrides[get_gateway] = lambda: _FakeGateway(fail=True)
        try:
            failed = client.post(
                f"/api/v1/talent/profile/prefill-from-resume/{opt_id}",
                headers={**headers_a, "X-Resume-Processing-Consent": "true"},
            )
            assert failed.status_code == 502
            assert "detail" in failed.json()
            assert isinstance(failed.json()["detail"], str)
        finally:
            app.dependency_overrides.pop(get_gateway, None)
    finally:
        get_settings.cache_clear()


def test_resume_freshness_and_90_day_boundary(tmp_path, monkeypatch):
    monkeypatch.setenv("RESUME_STORAGE_DIR", str(tmp_path))
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        headers = _setup_talent("prefill-fresh@example.com")
        uploaded = _upload_resume(
            headers,
            ["Hamza Iqbal", "Built payment services"],
        )
        opt_id = uploaded["id"]
        assert uploaded["resume_freshness"]["days_since_analysis"] == 0
        assert uploaded["resume_freshness"]["is_stale"] is False

        db_gen = app.dependency_overrides[get_db]()
        db = next(db_gen)
        try:
            row = db.get(ResumeOptimization, opt_id)
            assert row is not None

            # Exactly 90 days -> not stale
            row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=90, hours=1)
            db.commit()

            hist_90 = client.get("/api/v1/resumes/history", headers=headers)
            assert hist_90.status_code == 200
            freshness_90 = hist_90.json()[0]["resume_freshness"]
            assert freshness_90["days_since_analysis"] == 90
            assert freshness_90["is_stale"] is False

            # 91 days -> stale
            row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=91, hours=1)
            db.commit()

            hist_91 = client.get("/api/v1/resumes/history", headers=headers)
            assert hist_91.status_code == 200
            freshness_91 = hist_91.json()[0]["resume_freshness"]
            assert freshness_91["days_since_analysis"] == 91
            assert freshness_91["is_stale"] is True
        finally:
            db_gen.close()
    finally:
        get_settings.cache_clear()
