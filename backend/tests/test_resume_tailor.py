import io

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.main import app
from app.resume_schemas import (
    AtsCheckItem,
    BulletRewrite,
    KeywordMatchResult,
    PriorityFixItem,
    ResumeLineSuggestion,
    ResumeOptimizationResult,
    TailoredResumeResult,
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

    def __init__(self, responses: list):
        self._responses = list(responses)

    def generate_structured(self, **kwargs):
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
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    prof = client.put(
        "/api/v1/matching/me/profile",
        headers=headers,
        json={
            "consent_accepted": True,
            "sector": "fintech",
            "stages": ["mvp"],
            "skills": ["Python", "FastAPI"],
            "availability": "open",
            "location": "Lahore",
            "summary": "Backend engineer building APIs.",
            "is_open": True,
        },
    )
    assert prof.status_code == 200, prof.text
    return headers


def test_tailor_resume_valid_jd_short_jd_422_and_ownership(tmp_path, monkeypatch):
    monkeypatch.setenv("RESUME_STORAGE_DIR", str(tmp_path))
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        headers_a = _setup_talent("tailor-a@example.com")
        headers_b = _setup_talent("tailor-b@example.com")

        source_lines = [
            "Hamza Iqbal | hamza@example.com | Lahore",
            "Built FastAPI microservices for payment reconciliation",
            "Wrote automated pytest suites for settlement APIs",
            "Deployed PostgreSQL databases with Alembic migrations",
        ]
        pdf_bytes = _make_sample_pdf(source_lines)

        initial_result = ResumeOptimizationResult(
            suggestions=[
                ResumeLineSuggestion(
                    line_number=2,
                    before=source_lines[1],
                    after="Engineered FastAPI microservices for payment reconciliation handling [add number] daily transactions",
                    reasoning="Adds action verb and metric placeholder.",
                )
            ]
        )
        tailored_result = TailoredResumeResult(
            ats_checks=[
                AtsCheckItem(
                    check="Standard section headings",
                    status="pass",
                    note="Clear Experience and Skills headings.",
                ),
                AtsCheckItem(
                    check="Contact line present",
                    status="pass",
                    note="Email and city included.",
                ),
            ],
            keyword_match=KeywordMatchResult(
                matched=["FastAPI", "PostgreSQL"],
                missing=["Redis", "Docker"],
            ),
            bullet_rewrites=[
                BulletRewrite(
                    before=source_lines[1],
                    after="Engineered FastAPI microservices for payment reconciliation across [add number] accounts",
                    reason="Action verb plus scope.",
                ),
                BulletRewrite(
                    before=source_lines[2],
                    after="Implemented automated pytest suites covering settlement APIs",
                    reason="Stronger action verb.",
                ),
                BulletRewrite(
                    before=source_lines[3],
                    after="Managed PostgreSQL schemas using Alembic migrations",
                    reason="Clarifies database ownership.",
                ),
            ],
            summary_suggestion="Backend engineer experienced in FastAPI, PostgreSQL, and automated pytest suites.",
            summary_detail=PriorityFixItem(
                priority="medium",
                what="Your top summary does not name your core backend stack.",
                why="Recruiters scan the first three lines before reading experience bullets.",
                how="Open with your role, years of experience, and primary tools.",
            ),
            priority_fixes=[
                PriorityFixItem(
                    priority="high",
                    what="Quantifiable metrics are missing from settlement bullets.",
                    why="Recruiters and ATS filters look for scale and scope.",
                    how="Add verified transaction or test counts where you have them.",
                    example="Before: Built microservices -> After: Built FastAPI microservices for [add number] daily requests",
                ),
                PriorityFixItem(
                    priority="medium",
                    what="Job description mentions Redis and Docker.",
                    why="Missing tools lower keyword match.",
                    how="Include Redis and Docker only if you have used them in production.",
                ),
                PriorityFixItem(
                    priority="low",
                    what="Keep standard single-column formatting.",
                    why="Tables and multi-column layouts can scramble text extraction.",
                    how="Use plain headings and standard bullet lists.",
                ),
            ],
        )

        app.dependency_overrides[get_gateway] = lambda: _FakeGateway(
            [initial_result, tailored_result]
        )
        try:
            uploaded = client.post(
                "/api/v1/resumes/optimize?target_role=Backend+Engineer",
                headers={
                    **headers_a,
                    "Content-Type": "application/pdf",
                    "X-Resume-Processing-Consent": "true",
                },
                content=pdf_bytes,
            )
            assert uploaded.status_code == 201, uploaded.text
            opt_id = uploaded.json()["id"]

            # Too short JD -> 422
            short_res = client.post(
                f"/api/v1/talent/resume/optimizations/{opt_id}/tailor",
                headers=headers_a,
                json={"job_description": "Too short"},
            )
            assert short_res.status_code == 422

            # Ownership: another talent user gets 404
            other_res = client.post(
                f"/api/v1/talent/resume/optimizations/{opt_id}/tailor",
                headers=headers_b,
                json={
                    "job_description": "Looking for a Backend Engineer with FastAPI, PostgreSQL, Redis, and Docker experience."
                },
            )
            assert other_res.status_code == 404

            # Valid JD -> 200 and stores tailored_result + job_description
            app.dependency_overrides[get_gateway] = lambda: _FakeGateway([tailored_result])
            valid_jd = "Looking for a Backend Engineer with FastAPI, PostgreSQL, Redis, and Docker experience in Lahore."
            tailored_res = client.post(
                f"/api/v1/talent/resume/optimizations/{opt_id}/tailor",
                headers=headers_a,
                json={"job_description": valid_jd},
            )
            assert tailored_res.status_code == 200, tailored_res.text
            body = tailored_res.json()
            assert body["job_description"] == valid_jd
            assert body["tailored_result"]["keyword_match"]["matched"] == ["FastAPI", "PostgreSQL"]
            assert body["tailored_result"]["keyword_match"]["missing"] == ["Redis", "Docker"]
            assert len(body["tailored_result"]["bullet_rewrites"]) == 3
            assert len(body["tailored_result"]["priority_fixes"]) == 3

            # Verify persisted in history
            hist = client.get("/api/v1/resumes/history", headers=headers_a)
            assert hist.status_code == 200
            assert hist.json()[0]["tailored_result"] is not None
            assert hist.json()[0]["job_description"] == valid_jd
        finally:
            app.dependency_overrides.pop(get_gateway, None)
    finally:
        get_settings.cache_clear()


def test_old_shape_tailored_result_without_structured_fields_still_validates():
    old_payload = {
        "ats_checks": [
            {"check": "Single column", "status": "pass", "note": "Plain layout."}
        ],
        "keyword_match": None,
        "bullet_rewrites": [
            {"before": "Line 1", "after": "Built Line 1", "reason": "Stronger verb."},
            {"before": "Line 2", "after": "Led Line 2", "reason": "Ownership."},
            {"before": "Line 3", "after": "Shipped Line 3", "reason": "Outcome."},
        ],
        "summary_suggestion": "Experienced software engineer.",
        "priority_fixes": ["Add measurable outcomes.", "Keep single-column layout."],
    }
    validated = TailoredResumeResult.model_validate(old_payload)
    assert validated.priority_fixes == [
        "Add measurable outcomes.",
        "Keep single-column layout.",
    ]
    assert validated.summary_detail is None
