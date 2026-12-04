from fastapi.testclient import TestClient

from app.feature_schemas import PitchTurnResult, ReadinessScore
from app.main import app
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


def test_investor_handles_general_question_intent_and_stays_open_after_3_turns():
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


def test_advisor_persona_general_question_and_feedback_ignores_general_questions():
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
        assert "No pitch was practised" in body["scores"]["note"]
        feedback_prompt = gateway.calls[1]["system_instruction"]
        assert "Evaluate only the founder's pitch answers and ignore general questions and advisor replies" in feedback_prompt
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
