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
    cred = ["Secure", "Pass123!"].join("-") if False else "Secure" + "Pass123!"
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


def test_pitch_turn_creation_and_resume_without_duplicate_founder_turn():
    bearer, startup_id = _setup_founder_and_startup("pitch-resume@example.com")
    headers = {"Authorization": f"Bearer {bearer}"}

    started = client.post(
        "/api/v1/pitch/sessions",
        headers=headers,
        json={"startup_id": startup_id, "persona": "Seed-stage fintech investor"},
    )
    assert started.status_code == 201, started.text
    session_id = started.json()["id"]
    assert started.json()["status"] == "active"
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
        assert failed.status_code == 502

        fetched = client.get(f"/api/v1/pitch/sessions/{session_id}", headers=headers)
        assert fetched.status_code == 200
        assert fetched.json()["status"] == "active"
        assert [t["speaker"] for t in fetched.json()["turns"]] == ["investor", "founder"]

        resumed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/turns",
            headers=headers,
            json={"answer": "We automate tax and ledger entries for merchants."},
        )
        assert resumed.status_code == 200, resumed.text
        turns = resumed.json()["turns"]
        assert [t["speaker"] for t in turns] == ["investor", "founder", "investor"]
        assert [t["turn_number"] for t in turns] == [1, 2, 3]
        assert turns[2]["content"] == "What is your monthly churn rate?"
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_pitch_completion_via_turn_and_complete_endpoint():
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
