from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import StaticPool

from alembic import command

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_migrations_build_user_schema_from_empty_database():
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    engine = create_engine("sqlite://", poolclass=StaticPool)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")

        tables = inspect(connection).get_table_names()
        assert "users" in tables
        assert {
            "compliance_documents",
            "compliance_chunks",
            "compliance_queries",
            "compliance_citations",
            "founder_profiles",
            "startups",
            "ecosystem_profiles",
            "match_records",
            "readiness_assessments",
            "pitch_sessions",
            "pitch_turns",
            "market_research_reports",
            "resume_optimizations",
            "job_listings",
            "job_saves",
            "job_applications",
            "profile_verifications",
            "verification_appeals",
            "profile_reports",
            "verification_decisions",
            "consent_records",
            "contact_messages",
            "oauth_identities",
            "oauth_login_states",
            "password_reset_tokens",
            "password_reset_codes",
            "email_verification_codes",
            "talent_profiles",
            "verification_signals",
            "llm_gateway_call_logs",
            "startup_verification_requests",
        }.issubset(tables)
        assert "alembic_version" in tables
        document_constraints = inspect(connection).get_unique_constraints(
            "compliance_documents"
        )
        assert any(
            item["column_names"] == ["file_name", "content_sha256"]
            for item in document_constraints
        )
        active_document_index = next(
            item
            for item in inspect(connection).get_indexes("compliance_documents")
            if item["name"] == "uq_compliance_documents_active_file"
        )
        assert active_document_index["unique"]
        connection.execute(
            text(
                "INSERT INTO compliance_documents "
                "(file_name, title, issuing_body, document_type, source_url, "
                "content_sha256, scope_note, is_active) VALUES "
                "('sample.txt', 'Old source', 'FBR', 'guide', "
                "'https://example.test', :old_hash, 'test', 1)"
            ),
            {"old_hash": "a" * 64},
        )
        connection.execute(
            text(
                "UPDATE compliance_documents SET is_active = 0 "
                "WHERE file_name = 'sample.txt'"
            )
        )
        connection.execute(
            text(
                "INSERT INTO compliance_documents "
                "(file_name, title, issuing_body, document_type, source_url, "
                "content_sha256, scope_note, is_active) VALUES "
                "('sample.txt', 'Current source', 'FBR', 'guide', "
                "'https://example.test', :new_hash, 'test', 1)"
            ),
            {"new_hash": "b" * 64},
        )
        with pytest.raises(IntegrityError):
            connection.execute(
                text(
                    "INSERT INTO compliance_documents "
                    "(file_name, title, issuing_body, document_type, source_url, "
                    "content_sha256, scope_note, is_active) VALUES "
                    "('sample.txt', 'Another active source', 'FBR', 'guide', "
                    "'https://example.test', :other_hash, 'test', 1)"
                ),
                {"other_hash": "c" * 64},
            )
        assert {"id", "name", "email", "message", "created_at"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("contact_messages")}
        )
        assert {"provider", "state_hash", "expires_at", "used_at"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("oauth_login_states")}
        )
        assert {"user_id", "token_hash", "expires_at", "used_at"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("password_reset_tokens")}
        )
        assert len(set(tables) - {"alembic_version"}) == _documented_table_count()
        assert {"consent_version", "consented_at", "embedding"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("ecosystem_profiles")
            }
        )
        assert {
            "team_size",
            "is_registered",
            "offered_salary_min",
            "offered_salary_max",
            "work_mode",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("startups")
            }
        )
        assert {
            "factors",
            "similarity",
            "score",
            "founder_accepted",
            "candidate_accepted",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("match_records")
            }
        )
        assert {"request_status", "requester_user_id"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("match_records")
            }
        )
        assert {
            "question",
            "status",
            "interpretation",
            "evidence",
            "prompt_version",
            "model_name",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("market_research_reports")
            }
        )
        assert {
            "user_id",
            "storage_key",
            "file_sha256",
            "target_role",
            "processing_consent_version",
            "processing_consented_at",
            "status",
            "suggestions",
            "job_description",
            "tailored_result",
            "prompt_version",
            "model_name",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("resume_optimizations")
            }
        )
        assert {"id", "email", "hashed_password", "role"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("users")}
        )
        assert "token_version" in {
            column["name"] for column in inspect(connection).get_columns("users")
        }
        assert {
            "heading_path",
            "effective_date",
            "corpus_version",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("compliance_chunks")
            }
        )
        assert {"deletion_requested_at", "deletion_scheduled_for"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("users")}
        )
        assert {
            "user_id",
            "consent_type",
            "consent_version",
            "withdrawn_at",
            "source",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("consent_records")
            }
        )
        assert {"user_id", "provider", "provider_subject"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("oauth_identities")
            }
        )
        assert {
            "user_id",
            "github_url",
            "consent_version",
            "expected_salary_min",
            "expected_salary_max",
            "preferred_work_mode",
            "employment_type",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("talent_profiles")
            }
        )
        assert {
            "verification_id",
            "signal_name",
            "input_snapshot",
            "score",
            "outcome",
            "reason",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("verification_signals")
            }
        )
        assert {
            "request_id",
            "operation",
            "model_name",
            "prompt_version",
            "attempt_number",
            "queue_position",
            "passage_count",
            "approximate_prompt_chars",
            "cache_hit",
            "outcome",
            "failure_category",
            "elapsed_ms",
            "created_at",
        }.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("llm_gateway_call_logs")
            }
        )
        assert {"startup_id", "title", "employment_type", "status"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("job_listings")
            }
        )
        assert {"job_id", "user_id"}.issubset(
            {column["name"] for column in inspect(connection).get_columns("job_saves")}
        )
        assert {"job_id", "candidate_user_id", "status"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("job_applications")
            }
        )
        application_constraints = inspect(connection).get_check_constraints(
            "job_applications"
        )
        status_check = next(
            item["sqltext"]
            for item in application_constraints
            if item["name"] == "ck_job_applications_status"
        )
        assert "accepted" in status_check
        assert {"user_id", "score", "band", "signals", "status"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("profile_verifications")
            }
        )
        assert {"verification_id", "added_evidence", "status"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("verification_appeals")
            }
        )
        assert {"reporter_user_id", "target_user_id", "reason"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("profile_reports")
            }
        )
        assert {"reviewer_user_id", "decision", "threshold_version"}.issubset(
            {
                column["name"]
                for column in inspect(connection).get_columns("verification_decisions")
            }
        )

    engine.dispose()


def test_migration_repairs_legacy_0016_with_existing_profile_source_hash():
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    engine = create_engine("sqlite://", poolclass=StaticPool)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0016")
        connection.execute(
            text("ALTER TABLE ecosystem_profiles ADD COLUMN source_hash VARCHAR(64)")
        )
        command.upgrade(config, "head")

        assert connection.execute(
            text("SELECT version_num FROM alembic_version")
        ).scalar_one() == "0036"
        source_hash_columns = [
            column["name"]
            for column in inspect(connection).get_columns("ecosystem_profiles")
        ]
        assert source_hash_columns.count("source_hash") == 1
        assert inspect(connection).get_table_names().count("contact_messages") == 1

    engine.dispose()


def _documented_table_count() -> int:
    dictionary = (BACKEND_ROOT.parent / "docs" / "data_dictionary.md").read_text(encoding="utf-8")
    return sum(line.startswith("| `") for line in dictionary.splitlines())


def test_migrations_upgrade_head_then_downgrade_base_on_empty_sqlite():
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    engine = create_engine("sqlite://", poolclass=StaticPool)
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        assert "users" in inspect(connection).get_table_names()
        command.downgrade(config, "base")
        assert set(inspect(connection).get_table_names()) <= {"alembic_version"}
    engine.dispose()


def test_match_request_migration_backfills_existing_acceptance_flags():
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    engine = create_engine("sqlite://", poolclass=StaticPool)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "0004")
        connection.execute(
            text(
                """
                INSERT INTO users (id, email, full_name, hashed_password, role)
                VALUES (1, 'founder@example.com', 'Founder', 'hash', 'founder'),
                       (2, 'candidate-2@example.com', 'Candidate 2', 'hash', 'mentor'),
                       (3, 'candidate-3@example.com', 'Candidate 3', 'hash', 'mentor'),
                       (4, 'candidate-4@example.com', 'Candidate 4', 'hash', 'talent'),
                       (5, 'candidate-5@example.com', 'Candidate 5', 'hash', 'investor')
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO founder_profiles (id, user_id, consent_version)
                VALUES (1, 1, 'founder-profile-v1')
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO startups (
                    id, founder_profile_id, name, description, sector, stage, location,
                    business_model, traction_summary, skills
                ) VALUES (
                    1, 1, 'Demo Startup', 'Demo description', 'logistics', 'mvp', 'Lahore',
                    'Subscription', 'Pilot users', '[]'
                )
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO match_records (
                    id, startup_id, candidate_user_id, factors, score,
                    founder_accepted, candidate_accepted
                ) VALUES
                    (1, 1, 2, '{}', 0.5, false, false),
                    (2, 1, 3, '{}', 0.5, true, false),
                    (3, 1, 4, '{}', 0.5, false, true),
                    (4, 1, 5, '{}', 0.5, true, true)
                """
            )
        )

        command.upgrade(config, "head")
        states = connection.execute(
            text(
                """
                SELECT request_status, requester_user_id
                FROM match_records
                ORDER BY id
                """
            )
        ).all()

    assert states == [
        ("recommended", None),
        ("pending", 1),
        ("pending", 4),
        ("accepted", 1),
    ]
    engine.dispose()


def test_study_fields_migration_check_constraints():
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    engine = create_engine("sqlite://", poolclass=StaticPool)

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        connection.execute(
            text(
                "INSERT INTO users (id, email, full_name, hashed_password, role) "
                "VALUES (1, 'f@example.com', 'Founder', 'h', 'founder'), "
                "(2, 't@example.com', 'Talent', 'h', 'talent')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO founder_profiles (id, user_id, consent_version) "
                "VALUES (1, 1, 'founder-profile-v1')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO startups ("
                "id, founder_profile_id, name, description, sector, stage, location, "
                "business_model, traction_summary, skills, offered_salary_min, "
                "offered_salary_max, work_mode"
                ") VALUES ("
                "1, 1, 'Demo', 'Desc', 'fintech', 'mvp', 'Lahore', "
                "'Sub', 'Early', '[]', 80000, 200000, 'hybrid'"
                ")"
            )
        )
        connection.execute(
            text(
                "INSERT INTO talent_profiles ("
                "id, user_id, consent_version, expected_salary_min, "
                "expected_salary_max, preferred_work_mode, employment_type"
                ") VALUES (1, 2, 'talent-profile-v1', 200000, 400000, 'remote', 'full_time')"
            )
        )

        with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(
                text(
                    "UPDATE startups SET offered_salary_min = 300000, "
                    "offered_salary_max = 100000 WHERE id = 1"
                )
            )

        with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(
                text("UPDATE startups SET work_mode = 'office' WHERE id = 1")
            )

        with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(
                text(
                    "UPDATE talent_profiles SET employment_type = 'contract' "
                    "WHERE id = 1"
                )
            )

        user_columns = {
            column["name"] for column in inspect(connection).get_columns("users")
        }
        assert {"onboarding_seen_at", "tour_completed_at"}.issubset(user_columns)

        command.downgrade(config, "0033")
        user_columns_down = {
            column["name"] for column in inspect(connection).get_columns("users")
        }
        assert "onboarding_seen_at" not in user_columns_down
        assert "tour_completed_at" not in user_columns_down
        command.upgrade(config, "head")

    engine.dispose()

