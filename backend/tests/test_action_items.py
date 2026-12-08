from fastapi.testclient import TestClient

from app.feature_schemas import AdvisorSummaryResult, PitchTurnResult
from app.main import app
from app.services.feature_ai import get_gateway

client = TestClient(app)


class _SummaryGateway:
    def __init__(self, summary: AdvisorSummaryResult):
        self.summary = summary
        self.model_name = "stub-model"

    def generate_structured(self, **kwargs):
        for value in kwargs.values():
            if value is PitchTurnResult:
                    return PitchTurnResult(
                        finished=False,
                        next_question="What is your monthly revenue so far?",
                    )
        return self.summary


def _setup_founder_and_startup(email: str) -> tuple[dict[str, str], int]:
    cred = "Secure" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Action Founder",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    consent = client.put(
        "/api/v1/founders/me/profile", headers=headers, json={"consent_accepted": True}
    )
    assert consent.status_code == 200, consent.text

    startup_res = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json={
            "name": "ActionPay",
            "description": "Digital invoicing for Pakistani SMEs.",
            "sector": "fintech",
            "stage": "mvp",
            "location": "Lahore",
            "business_model": "Subscription",
            "traction_summary": "12 active pilots",
            "customer_count": 12,
            "skills": ["python"],
            "team_size": 3,
            "is_registered": False,
        },
    )
    assert startup_res.status_code == 201, startup_res.text
    return headers, startup_res.json()["id"]


def test_action_items_create_list_patch_ownership_and_no_duplicates():
    headers_a, startup_a = _setup_founder_and_startup("action-a@example.com")
    headers_b, _ = _setup_founder_and_startup("action-b@example.com")

    summary = AdvisorSummaryResult(
        key_takeaways=["Focus on pilot conversion."],
        what_went_well=["Clear target customer."],
        what_to_improve=["Quantify unit economics."],
        next_steps=[
            "Interview five pilot customers about renewal pricing.",
            "Document monthly churn rate in your startup profile.",
        ],
    )
    app.dependency_overrides[get_gateway] = lambda: _SummaryGateway(summary)
    try:
        started = client.post(
            "/api/v1/pitch/sessions",
            headers=headers_a,
            json={"startup_id": startup_a, "persona": "Startup advisor, general questions"},
        )
        assert started.status_code == 201, started.text
        session_id = started.json()["id"]

        for answer in (
                "We serve 12 SMEs in Lahore with monthly invoicing.",
                "Our monthly churn is about 4 percent across pilots.",
                "We charge PKR 15,000 per month per business.",
            ):
                client.post(
                    f"/api/v1/pitch/sessions/{session_id}/turns",
                    headers=headers_a,
                    json={"answer": answer},
                )
        # Complete session (mock gateway returns summary directly)
        completed = client.post(
            f"/api/v1/pitch/sessions/{session_id}/complete",
            headers=headers_a,
        )
        assert completed.status_code == 200, completed.text
    finally:
        app.dependency_overrides.pop(get_gateway, None)

    # Auto-created items should be listed for founder A
    listed = client.get("/api/v1/founders/me/action-items", headers=headers_a)
    assert listed.status_code == 200, listed.text
    items = listed.json()
    assert len(items) == 2
    assert {item["text"] for item in items} == {
        "Interview five pilot customers about renewal pricing.",
        "Document monthly churn rate in your startup profile.",
    }
    assert all(item["status"] == "todo" for item in items)

    # Calling POST /sessions/{id}/action-items again must not duplicate rows
    resync = client.post(
        f"/api/v1/founders/me/sessions/{session_id}/action-items",
        headers=headers_a,
    )
    assert resync.status_code == 201, resync.text
    assert len(resync.json()) == 2

    listed_after = client.get("/api/v1/founders/me/action-items", headers=headers_a)
    assert len(listed_after.json()) == 2

    # Patch status to done and back to todo
    item_id = items[0]["id"]
    patched_done = client.patch(
        f"/api/v1/founders/me/action-items/{item_id}",
        headers=headers_a,
        json={"status": "done"},
    )
    assert patched_done.status_code == 200, patched_done.text
    assert patched_done.json()["status"] == "done"
    assert patched_done.json()["completed_at"] is not None

    patched_todo = client.patch(
        f"/api/v1/founders/me/action-items/{item_id}",
        headers=headers_a,
        json={"status": "todo"},
    )
    assert patched_todo.status_code == 200
    assert patched_todo.json()["status"] == "todo"
    assert patched_todo.json()["completed_at"] is None

    # Ownership: founder B cannot see, sync, or patch founder A's items/session
    other_list = client.get("/api/v1/founders/me/action-items", headers=headers_b)
    assert other_list.status_code == 200
    assert other_list.json() == []

    other_patch = client.patch(
        f"/api/v1/founders/me/action-items/{item_id}",
        headers=headers_b,
        json={"status": "done"},
    )
    assert other_patch.status_code == 404

    other_sync = client.post(
        f"/api/v1/founders/me/sessions/{session_id}/action-items",
        headers=headers_b,
    )
    assert other_sync.status_code == 404


def test_extract_session_action_texts_skips_low_score_reasoning_and_keeps_imperatives():
    from app.routes.intelligence import extract_session_action_texts

    scores = {
        "clarity": {
            "score": 2,
            "reasoning": "The founder admitted they had no pricing model.",
            "next_action": "Write a one-page pricing sheet for your pilot customers.",
        },
        "confidence": {
            "score": 2,
            "reasoning": "The founder sounded hesitant when asked about churn.",
            "next_action": None,
        },
        "evidence": {
            "score": 1,
            "reasoning": "The founder cited no customer interviews.",
        },
        "summary": {
            "next_steps": [
                "Talk to five pilot users about renewal terms.",
                "Write a one-page pricing sheet for your pilot customers.",
            ]
        },
    }

    texts = extract_session_action_texts(scores)
    assert texts == [
        "Talk to five pilot users about renewal terms.",
        "Write a one-page pricing sheet for your pilot customers.",
    ]
    assert all("admitted" not in t and "hesitant" not in t and "cited" not in t for t in texts)
