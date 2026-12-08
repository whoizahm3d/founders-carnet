from datetime import UTC, datetime, timedelta
from pathlib import Path

from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.pool import StaticPool

from alembic import command
from app.database import get_db
from app.feature_models import ActionItem, PitchSession, ReadinessAssessment
from app.main import app
from app.models import Startup
from app.routes.intelligence import _collect_readiness_evidence
from app.services.feature_ai import get_gateway
from app.services.llm_cache import StructuredResponseDiskCache
from app.services.readiness_v1 import ReadinessV1Dimension, ReadinessV1Result

client = TestClient(app)


def _setup_founder_and_startup(email: str) -> tuple[dict[str, str], int]:
    cred = "Founder" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Bilal Ahmed",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert (
        client.put(
            "/api/v1/founders/me/profile",
            headers=headers,
            json={"consent_accepted": True},
        ).status_code
        == 200
    )
    startup = client.post(
        "/api/v1/founders/me/startups",
        headers=headers,
        json={
            "name": "Karachi Ledger",
            "description": "Bookkeeping for SMEs in Karachi.",
            "sector": "fintech",
            "stage": "mvp",
            "location": "Karachi",
            "business_model": "Subscription",
            "traction_summary": "10 pilot shops",
            "customer_count": 10,
        },
    )
    assert startup.status_code == 201, startup.text
    return headers, startup.json()["id"]


def _make_readiness_result(scores: dict[str, int]) -> ReadinessV1Result:
    return ReadinessV1Result(
        dimensions=[
            ReadinessV1Dimension(
                dimension=dim,
                score=scores[dim],
                reasoning=f"Grounded in profile for {dim}.",
                next_action=f"Strengthen {dim} evidence in your profile.",
            )
            for dim in (
                "problem_clarity",
                "market_definition",
                "differentiation",
                "business_model",
                "traction",
                "team",
                "scalability",
            )
        ]
    )


class _RecordingGateway:
    model_name = "stub-model"

    def __init__(self, responses: list[ReadinessV1Result]):
        self.responses = list(responses)
        self.calls: list[dict[str, object]] = []

    def generate_structured(self, **kwargs):
        self.calls.append(kwargs)
        return self.responses.pop(0)


def test_readiness_evidence_dimension_tag_cap_20_since_last_score_and_profile_flag():
    headers, startup_id = _setup_founder_and_startup("evidence-founder@example.com")
    base_scores = {
        "problem_clarity": 3,
        "market_definition": 3,
        "differentiation": 2,
        "business_model": 2,
        "traction": 2,
        "team": 3,
        "scalability": 2,
    }
    improved_scores = {**base_scores, "traction": 3}
    gw = _RecordingGateway(
        [_make_readiness_result(base_scores), _make_readiness_result(improved_scores)]
    )
    app.dependency_overrides[get_gateway] = lambda: gw
    try:
        # 1. First score -> since_last_score is None, and readiness next_actions are tagged with dimension
        first = client.post(
            f"/api/v1/startups/{startup_id}/readiness", headers=headers
        )
        assert first.status_code == 201, first.text
        assert first.json()["since_last_score"] is None

        items_res = client.get("/api/v1/founders/me/action-items", headers=headers)
        assert items_res.status_code == 200
        tagged = {item["dimension"] for item in items_res.json()}
        assert "traction" in tagged
        assert "business_model_coherence" in tagged

        # 2. Seed >20 completed action items (some older than first score, 22 newer) + 1 completed pitch session
        db_gen = app.dependency_overrides[get_db]()
        db = next(db_gen)
        try:
            first_row = db.get(ReadinessAssessment, first.json()["id"])
            startup = db.get(Startup, startup_id)
            first_row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=10)
            old_time = first_row.created_at - timedelta(days=2)
            new_time = first_row.created_at + timedelta(minutes=5)
            # Keep startup.updated_at before first_row.created_at to test profile_changed=False
            startup.updated_at = old_time

            db.add(
                ActionItem(
                    user_id=items_res.json()[0]["user_id"],
                    startup_id=startup_id,
                    session_id=None,
                    text="Older completed action",
                    dimension="team",
                    status="done",
                    created_at=old_time,
                    completed_at=old_time,
                )
            )
            for idx in range(22):
                db.add(
                    ActionItem(
                        user_id=items_res.json()[0]["user_id"],
                        startup_id=startup_id,
                        session_id=None,
                        text=f"Completed traction action {idx}",
                        dimension="traction",
                        status="done",
                        created_at=new_time,
                        completed_at=new_time + timedelta(seconds=idx),
                    )
                )
            db.add(
                PitchSession(
                    user_id=items_res.json()[0]["user_id"],
                    startup_id=startup_id,
                    persona="Local angel investor",
                    status="completed",
                    scores={"clarity": {"score": 4, "reasoning": "Clear"}},
                    rubric_version="pitch-v1",
                    created_at=new_time,
                    completed_at=new_time + timedelta(minutes=1),
                )
            )
            db.commit()

            evidence_block, _hash_a, count_actions, count_sessions = _collect_readiness_evidence(
                db, startup_id, first_row.created_at
            )
            assert count_actions == 20
            assert count_sessions == 1
            titles = [a["title"] for a in evidence_block["completed_actions"]]
            assert "Older completed action" not in titles
            assert "Completed traction action 21" in titles
        finally:
            try:
                next(db_gen)
            except StopIteration:
                pass

        # 3. Second score -> since_last_score populated, evidence_used True, profile_changed False
        second = client.post(
            f"/api/v1/startups/{startup_id}/readiness", headers=headers
        )
        assert second.status_code == 201, second.text
        sls = second.json()["since_last_score"]
        assert sls is not None
        assert sls["evidence_used"] is True
        assert sls["completed_actions_count"] == 22
        assert sls["practice_sessions_count"] == 1
        assert sls["profile_changed_since_last_score"] is False
        assert sls["dimension_deltas"]["traction"] == 1
        assert sls["overall_delta"] > 0
        assert "Founder-reported progress since last score" in gw.calls[1]["system_instruction"]

        # History endpoint returns since_last_score on latest and None on first
        hist = client.get(f"/api/v1/startups/{startup_id}/readiness", headers=headers)
        assert hist.status_code == 200
        assert hist.json()[0]["since_last_score"] is not None
        assert hist.json()[1]["since_last_score"] is None
    finally:
        app.dependency_overrides.pop(get_gateway, None)


def test_readiness_cache_key_changes_when_evidence_changes(tmp_path):
    cache = StructuredResponseDiskCache(tmp_path)
    key_1 = cache.make_key(
        operation="startup_readiness",
        prompt_version="readiness-v1+evidence-v2",
        system_instruction="sys",
        payload={"evidence_hash": "hash-1"},
        schema={"type": "object"},
        output_instruction="out",
    )
    key_2 = cache.make_key(
        operation="startup_readiness",
        prompt_version="readiness-v1+evidence-v2",
        system_instruction="sys",
        payload={"evidence_hash": "hash-2"},
        schema={"type": "object"},
        output_instruction="out",
    )
    assert key_1 != key_2


def test_migration_0033_upgrade_and_downgrade_action_items_dimension():
    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))
    engine = create_engine("sqlite://", poolclass=StaticPool)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0033")
        cols_up = {c["name"] for c in inspect(connection).get_columns("action_items")}
        assert "dimension" in cols_up

        command.downgrade(config, "0032")
        cols_down = {c["name"] for c in inspect(connection).get_columns("action_items")}
        assert "dimension" not in cols_down
