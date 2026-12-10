import pytest
from fastapi.testclient import TestClient

from app.feature_schemas import PitchTurnResult, ReadinessScore
from app.main import app
from app.routes import intelligence
from app.services.compliance_assistant import (
    CitationResult,
    ComplianceAnswerResult,
)
from app.services.feature_ai import get_gateway

client = TestClient(app)


class _StubGateway:
    def __init__(self, responses: list[PitchTurnResult | Exception]):
        self._responses = list(responses)
        self.calls: list[dict] = []
        self.model_name = "stub-model"

    def generate_structured(self, **kwargs):
        self.calls.append(kwargs)
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


class _StubComplianceService:
    def __init__(self, result: ComplianceAnswerResult):
        self.result = result
        self.calls: list[dict[str, object]] = []

    def ask(
        self, _db, *, user_id: int, question: str, minimum_similarity: float | None = None
    ) -> ComplianceAnswerResult:
        self.calls.append(
            {
                "user_id": user_id,
                "question": question,
                "minimum_similarity": minimum_similarity,
            }
        )
        return self.result


def _grounded_compliance_result() -> ComplianceAnswerResult:
    return ComplianceAnswerResult(
        query_id=1,
        outcome="answered",
        answer="SECP is Pakistan's corporate regulator and company-registration authority.",
        message=None,
        abstention_reason=None,
        citations=(
            CitationResult(
                chunk_id="secp-1",
                document_title="SECP company registration guide",
                issuing_body="SECP",
                source_url="https://www.secp.gov.pk/",
                section="Company incorporation",
                page_number=1,
                effective_date="2026-01-01",
                consolidation_date=None,
                retrieved_at=None,
            ),
        ),
    )


@pytest.fixture(autouse=True)
def no_supporting_corpus_by_default(monkeypatch):
    """Keep ordinary pitch tests on the LLM-only path unless they opt into RAG."""
    service = _StubComplianceService(
        ComplianceAnswerResult(
            query_id=1,
            outcome="abstained",
            answer=None,
            message="No supporting passage was found.",
            abstention_reason="no_supporting_passage",
            citations=(),
        )
    )
    monkeypatch.setattr(intelligence, "get_compliance_answer_service", lambda: service)
    return service


def _setup_founder_and_startup(email: str) -> tuple[str, int]:
    cred = "Secure" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Pitch Founder",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    bearer = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {bearer}"}

    consent = client.put("/api/v1/founders/me/profile", headers=headers, json={"consent_accepted": True})
    assert consent.status_code == 200, consent.text

    startup_res = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json={
            "name": "Indus Ledger",
            "description": "Bookkeeping automation for Pakistani merchants",
            "sector": "fintech",
            "stage": "mvp",
            "location": "Karachi",
            "business_model": "Monthly SaaS subscription",
            "traction_summary": "15 paying SMEs",
            "customer_count": 15,
        },
    )
    assert startup_res.status_code == 201, startup_res.text
    return bearer, startup_res.json()["id"]


def test_pitch_uses_grounded_compliance_answer_with_citations(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-grounded@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}
    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Seed-stage fintech investor"},
    )
    service = _StubComplianceService(_grounded_compliance_result())
    monkeypatch.setattr(intelligence, "get_compliance_answer_service", lambda: service)
    app.dependency_overrides[get_gateway] = lambda: _StubGateway([])
    try:
        response = client.post(
            f"/api/v1/pitch/sessions/{started.json()['id']}/turns",
            headers=headers,
            json={"answer": "What is SECP registration?"},
        )

        assert response.status_code == 200, response.text
        assert service.calls[0]["question"] == "What is SECP registration?"
        assert service.calls[0]["minimum_similarity"] == 0.0
        answer = response.json()["turns"][-1]["content"]
        assert "Pakistan's corporate regulator" in answer
        assert "Sources:" in answer
        assert "SECP company registration guide" in answer
        assert "2026-01-01" in answer
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_retrieves_the_corpus_for_document_questions_without_agency_names(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-corpus-first@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}
    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Startup advisor, general questions"},
    )
    service = _StubComplianceService(_grounded_compliance_result())
    monkeypatch.setattr(intelligence, "get_compliance_answer_service", lambda: service)
    app.dependency_overrides[get_gateway] = lambda: _StubGateway([])
    question = "What official document explains annual returns for a private company?"
    try:
        response = client.post(
            f"/api/v1/pitch/sessions/{started.json()['id']}/turns",
            headers=headers,
            json={"answer": question},
        )

        assert response.status_code == 200, response.text
        assert len(service.calls) == 1
        assert service.calls[0]["question"] == question
        assert "Sources:" in response.json()["turns"][-1]["content"]
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_skips_corpus_for_a_standard_investor_question(no_supporting_corpus_by_default):
    bearer, startup_id = _setup_founder_and_startup("pitch-no-rag-needed@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}
    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Seed-stage fintech investor"},
    )
    gateway = _StubGateway(
        [
            PitchTurnResult(
                finished=False,
                next_question="What evidence shows that restaurants will pay for this service?",
            )
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        response = client.post(
            f"/api/v1/pitch/sessions/{started.json()['id']}/turns",
            headers=headers,
            json={"answer": "How should I demonstrate early traction to investors?"},
        )

        assert response.status_code == 200, response.text
        assert no_supporting_corpus_by_default.calls == []
        assert len(gateway.calls) == 1
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_schema_accepts_a_detailed_multi_part_answer():
    detailed_answer = "A" * 6_000

    result = PitchTurnResult(finished=False, note=detailed_answer)

    assert result.next_question == detailed_answer + "\n\nCould you tell me more about that?"


def test_pitch_falls_back_to_llm_when_corpus_has_no_support(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-no-corpus-hit@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}
    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Startup advisor, general questions"},
    )
    service = _StubComplianceService(
        ComplianceAnswerResult(
            query_id=1,
            outcome="abstained",
            answer=None,
            message="No supporting passage was found.",
            abstention_reason="no_supporting_passage",
            citations=(),
        )
    )
    gateway = _StubGateway(
        [
            PitchTurnResult(
                finished=False,
                next_question="SECP is the corporate regulator in Pakistan. What structure are you considering?",
            )
        ]
    )
    monkeypatch.setattr(intelligence, "get_compliance_answer_service", lambda: service)
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        response = client.post(
            f"/api/v1/pitch/sessions/{started.json()['id']}/turns",
            headers=headers,
            json={"answer": "What is SECP?"},
        )
        assert response.status_code == 200, response.text
        assert len(gateway.calls) == 1
        assert "corporate regulator" in response.json()["turns"][-1]["content"]
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_rejects_a_generic_follow_up_without_an_automatic_retry(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-repair@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}
    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Startup advisor, general questions"},
    )
    gateway = _StubGateway(
        [
            PitchTurnResult(finished=False, next_question="Could you tell me more about that?"),
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        response = client.post(
            f"/api/v1/pitch/sessions/{started.json()['id']}/turns",
            headers=headers,
            json={"answer": "How should I structure a five minute pitch"},
        )
        assert response.status_code == 503, response.text
        assert len(gateway.calls) == 1
        assert response.json()["detail"] == "The AI returned an incomplete reply. Please try again."
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_llm_unreachable_returns_503_without_half_turn():
    bearer, startup_id = _setup_founder_and_startup("pitch-503@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Seed-stage fintech investor"},
    )
    assert started.status_code == 201, started.text
    session_id = started.json()["id"]
    assert started.json()["status"] == "active"
    assert started.json()["turns_used"] == 0
    assert started.json()["max_turns"] == 8
    assert len(started.json()["turns"]) == 1

    gateway = _StubGateway(
        [
            RuntimeError("temporary upstream failure"),
            PitchTurnResult(
                finished=False,
                next_question="What is your monthly churn rate?",
            ),
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        failed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "We automate tax and ledger entries for merchants."},
        )
        assert failed.status_code == 503

        fetched = client.get(f"/api/v1/pitch/sessions/{session_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["status"] == "active"
        assert fetched.json()["turns_used"] == 1
        assert [t["speaker"] for t in fetched.json()["turns"]] == ["investor", "founder"]

        resumed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "We automate tax and ledger entries for merchants."},
        )
        assert resumed.status_code == 200, resumed.text
        turns = resumed.json()["turns"]
        assert resumed.json()["turns_used"] == 1
        assert [t["speaker"] for t in turns] == ["investor", "founder", "investor"]
        assert [t["turn_number"] for t in turns] == [1, 2, 3]
        assert turns[2]["content"] == "What is your monthly churn rate?"
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_investor_handles_general_question_intent_and_stays_open_after_3_turns(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-intent@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Seed-stage fintech investor"},
    )
    assert started.status_code == 201
    session_id = started.json()["id"]

    gateway = _StubGateway(
        [
            PitchTurnResult(
                finished=False,
                next_question="SECP is the Securities and Exchange Commission of Pakistan, which registers companies. General information only, confirm with SECP, FBR or a qualified professional. How is your startup currently registered?",
            ),
            PitchTurnResult(
                finished=False,
                next_question="Who is your primary buyer?",
            ),
            PitchTurnResult(
                finished=False,
                next_question="What is your monthly revenue?",
            ),
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    monkeypatch.setattr(
        intelligence,
        "get_compliance_answer_service",
        lambda: _StubComplianceService(
            ComplianceAnswerResult(
                query_id=1,
                outcome="abstained",
                answer=None,
                message="No supporting passage was found.",
                abstention_reason="no_supporting_passage",
                citations=(),
            )
        ),
    )
    try:
        t1 = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "hey what is secp"},
        )
        assert t1.status_code == 200
        assert t1.json()["status"] == "active"
        assert t1.json()["turns_used"] == 1
        assert t1.json()["max_turns"] == 8
        system_prompt = gateway.calls[0]["system_instruction"]
        assert "Handle each founder message by intent" in system_prompt
        assert "Never reply with 'I need you to explain what X does'" in system_prompt

        t2 = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "We are a private limited company."},
        )
        assert t2.status_code == 200
        assert t2.json()["status"] == "active"

        t3 = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "Retail shop owners in Lahore."},
        )
        assert t3.status_code == 200
        assert t3.json()["status"] == "active"
        assert t3.json()["turns_used"] == 3
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_advisor_persona_general_question_and_feedback_ignores_general_questions(monkeypatch):
    bearer, startup_id = _setup_founder_and_startup("pitch-advisor@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Startup advisor, general questions"},
    )
    assert started.status_code == 201
    session_id = started.json()["id"]
    assert started.json()["max_turns"] == 20

    gateway = _StubGateway(
        [
            PitchTurnResult(
                finished=False,
                next_question="PSEB registers IT and IT-enabled service companies in Pakistan. General information only, confirm with SECP, FBR or a qualified professional. Are you exporting software services?",
            ),
            PitchTurnResult(
                finished=True,
                next_question=None,
                note="No pitch was practised in this session. Start a session with an investor persona to receive rubric scores.",
            ),
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    monkeypatch.setattr(
        intelligence,
        "get_compliance_answer_service",
        lambda: _StubComplianceService(
            ComplianceAnswerResult(
                query_id=1,
                outcome="abstained",
                answer=None,
                message="No supporting passage was found.",
                abstention_reason="no_supporting_passage",
                citations=(),
            )
        ),
    )
    try:
        turn1 = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "What is PSEB registration?"},
        )
        assert turn1.status_code == 200
        assert turn1.json()["turns_used"] == 1
        assert turn1.json()["max_turns"] == 20
        assert turn1.json()["status"] == "active"

        completed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/complete",
            headers=headers,
        )
        assert completed.status_code == 200, completed.text
        body = completed.json()
        assert body["status"] == "completed"
        assert "Answer at least 3 questions" in body["scores"]["note"]
        assert len(gateway.calls) == 1
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_turn_limit_and_validation_and_newlines():
    bearer, startup_id = _setup_founder_and_startup("pitch-limit@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Growth VC investor"},
    )
    assert started.status_code == 201
    session_id = started.json()["id"]

    responses = [
        PitchTurnResult(finished=False, next_question=f"Follow up {i}?")
        for i in range(1, 8)
    ] + [
        PitchTurnResult(
            finished=True,
            next_question=None,
            clarity=ReadinessScore(score=4, reasoning="Clear framing."),
            confidence=ReadinessScore(score=4, reasoning="Direct answers."),
            content=ReadinessScore(score=3, reasoning="Add CAC metrics."),
        )
    ]
    gateway = _StubGateway(responses)
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        # Empty and over-2000 char validation
        empty_res = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "   \n  "},
        )
        assert empty_res.status_code == 422

        too_long_res = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "a" * 2001},
        )
        assert too_long_res.status_code == 422

        multiline = "  Line one\nLine two\nLine three  "
        first = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": multiline},
        )
        assert first.status_code == 200
        founder_turn = next(t for t in first.json()["turns"] if t["speaker"] == "founder")
        assert founder_turn["content"] == "Line one\nLine two\nLine three"

        for i in range(2, 8):
            res = client.post(
                f"/api/v1/pitch/sessions/{session_id}/turns",
                headers=headers,
                json={"answer": f"Answer {i}"},
            )
            assert res.status_code == 200
            assert res.json()["status"] == "active"
            assert res.json()["turns_used"] == i

        final_turn = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "Final answer 8"},
        )
        assert final_turn.status_code == 200
        assert final_turn.json()["status"] == "completed"
        assert final_turn.json()["turns_used"] == 8
        assert final_turn.json()["max_turns"] == 8

        after_limit = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "Turn 9 should fail"},
        )
        assert after_limit.status_code == 409
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_completion_via_complete_endpoint():
    bearer, startup_id = _setup_founder_and_startup("pitch-complete@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Growth VC investor"},
    )
    assert started.status_code == 201
    session_id = started.json()["id"]

    gateway = _StubGateway(
        [
            PitchTurnResult(
                finished=False,
                next_question="How do you acquire new merchants?",
            ),
            PitchTurnResult(
                finished=True,
                next_question=None,
                clarity=ReadinessScore(score=4, reasoning="Clear problem framing."),
                confidence=ReadinessScore(score=4, reasoning="Direct answers."),
                content=ReadinessScore(score=3, reasoning="Add CAC metrics."),
            ),
        ]
    )
    app.dependency_overrides[get_gateway] = lambda: gateway
    try:
        turn1 = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "We serve 15 merchants in Karachi."},
        )
        assert turn1.status_code == 200
        assert turn1.json()["status"] == "active"

        completed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/complete",
            headers=headers,
        )
        assert completed.status_code == 200, completed.text
        body = completed.json()
        assert body["status"] == "completed"
        assert body["scores"]["clarity"]["score"] == 4
        assert body["scores"]["confidence"]["score"] == 4
        assert body["scores"]["content"]["score"] == 3
    finally:
        app.dependency_overrides.pop(get_gateway, None)
