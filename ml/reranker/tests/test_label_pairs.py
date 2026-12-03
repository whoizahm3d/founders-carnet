"""Offline tests for ml.reranker.label_pairs."""

import json
import re
from pathlib import Path

import pytest
from ml.reranker.build_pairs import run_build_pairs
from ml.reranker.generate_profiles import write_profiles
from ml.reranker.label_pairs import (
    balanced_batch_sizes,
    build_batches,
    run_labeling,
    sample_second_batches,
    validate_batch_response,
)
from ml.reranker.labeler_client import (
    DailyQuotaExhaustedError,
    GeminiLabelerClient,
)
from ml.reranker.pilot import run_select
from ml.reranker.schemas import StudyPair


class FakeLabelerClient:
    """Deterministic offline labeler client returning valid JSON for any prompt."""

    def __init__(self, model_name: str = "fake-gemini", grade: int = 2) -> None:
        self.model_name = model_name
        self.grade = grade
        self.calls: list[str] = []

    def grade_batch(self, prompt: str) -> str:
        self.calls.append(prompt)
        cids = re.findall(r"Candidate ID:\s*(\S+)", prompt)
        payload = [
            {
                "candidate_id": cid,
                "grade": self.grade,
                "reason": "Sector and skills match the startup stage.",
            }
            for cid in cids
        ]
        return json.dumps(payload)


def test_balanced_batch_sizes_15_splits_8_and_7():
    assert balanced_batch_sizes(15, 10) == [8, 7]
    assert balanced_batch_sizes(10, 10) == [10]
    assert balanced_batch_sizes(12, 10) == [6, 6]


def test_validate_batch_response_rejects_bad_inputs():
    expected = ["M0001", "M0002"]

    with pytest.raises(ValueError):
        validate_batch_response("not json", expected)

    with pytest.raises(ValueError):
        validate_batch_response(
            json.dumps([{"candidate_id": "M0001", "grade": 2, "reason": "ok"}]),
            expected,
        )

    with pytest.raises(ValueError):
        validate_batch_response(
            json.dumps(
                [
                    {"candidate_id": "M0001", "grade": 2, "reason": "ok"},
                    {"candidate_id": "M0002", "grade": 2, "reason": "ok"},
                    {"candidate_id": "M0003", "grade": 2, "reason": "ok"},
                ]
            ),
            expected,
        )

    with pytest.raises(ValueError):
        validate_batch_response(
            json.dumps(
                [
                    {"candidate_id": "M0001", "grade": 4, "reason": "ok"},
                    {"candidate_id": "M0002", "grade": 2, "reason": "ok"},
                ]
            ),
            expected,
        )

    with pytest.raises(ValueError):
        validate_batch_response(
            json.dumps(
                [
                    {"candidate_id": "M0001", "grade": True, "reason": "ok"},
                    {"candidate_id": "M0002", "grade": 2, "reason": "ok"},
                ]
            ),
            expected,
        )


def test_dry_run_pilot_exclusion_and_resume(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, _ = run_build_pairs(data_dir=tmp_path, seed=42)
    pairs = [
        StudyPair.model_validate_json(line)
        for line in pairs_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    hard_rule_ids = {p.pair_id for p in pairs if p.label_source == "hard_rule"}
    assert hard_rule_ids

    run_select(data_dir=tmp_path, seed=42, pilot_startups=1)
    pilot_ids = set(json.loads((tmp_path / "pilot_pairs.json").read_text(encoding="utf-8")))
    assert pilot_ids

    # Dry run makes 0 calls and writes sample prompts.
    dry_client = FakeLabelerClient()
    dry_summary = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        pilot_only=True,
        dry_run=True,
        client=dry_client,
    )
    assert dry_client.calls == []
    assert dry_summary["calls_made"] == 0
    assert (tmp_path / "sample_prompt_mentor.txt").exists()

    # Pilot-only run labels pilot pairs only.
    pilot_client = FakeLabelerClient()
    run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        pilot_only=True,
        client=pilot_client,
    )
    assert len(pilot_client.calls) > 0
    labeled_rows = [
        json.loads(line)
        for line in (tmp_path / "labels_primary.jsonl")
        .read_text(encoding="utf-8")
        .splitlines()
        if line.strip()
    ]
    labeled_ids = {r["pair_id"] for r in labeled_rows}
    assert labeled_ids == pilot_ids
    assert not (labeled_ids & hard_rule_ids)

    # Normal run with limit=2 skips already-labeled pilot pairs and resumes cleanly.
    normal_client = FakeLabelerClient()
    res1 = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        limit_batches=2,
        client=normal_client,
    )
    assert res1["batches_done"] == 2
    assert res1["batches_skipped"] >= 1

    # Re-running with limit=2 skips the first 2 non-pilot batches and does 2 new ones.
    res2 = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        limit_batches=2,
        client=normal_client,
    )
    assert res2["batches_done"] == 2
    assert res2["batches_skipped"] >= 3


def test_second_labeler_sampling_is_deterministic(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, _ = run_build_pairs(data_dir=tmp_path, seed=42)
    pairs = [
        StudyPair.model_validate_json(line)
        for line in pairs_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    pending = [p for p in pairs if p.label_source == "pending_llm"]
    batches = build_batches(pending, is_pilot=False, seed=42)

    s1 = sample_second_batches(batches, seed=42)
    s2 = sample_second_batches(batches, seed=42)
    assert [b.batch_id for b in s1] == [b.batch_id for b in s2]
    assert len(s1) == round(len(batches) * 0.25)


class _QuotaError(RuntimeError):
    code = 429


class _RecordingModels:
    def __init__(self, exc: BaseException) -> None:
        self.exc = exc
        self.calls = 0

    def generate_content(self, **_kwargs):
        self.calls += 1
        raise self.exc


def test_gemini_client_fails_fast_on_daily_quota():
    inner = type("FakeGenAI", (), {})()
    inner.models = _RecordingModels(
        _QuotaError("429 RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel")
    )
    client = GeminiLabelerClient(
        model_name="gemini-2.5-pro",
        min_delay_seconds=0.0,
        max_retries=3,
        client=inner,
    )
    with pytest.raises(DailyQuotaExhaustedError):
        client.grade_batch("prompt")
    assert inner.models.calls == 1

    inner2 = type("FakeGenAI", (), {})()
    inner2.models = _RecordingModels(
        _QuotaError("429 RESOURCE_EXHAUSTED. Please retry in 300s.")
    )
    client2 = GeminiLabelerClient(
        model_name="gemini-2.5-pro",
        min_delay_seconds=0.0,
        max_retries=3,
        client=inner2,
    )
    with pytest.raises(DailyQuotaExhaustedError):
        client2.grade_batch("prompt")
    assert inner2.models.calls == 1


class _QuotaAfterOneBatchClient:
    model_name = "fake-gemini"

    def __init__(self) -> None:
        self.calls = 0

    def grade_batch(self, prompt: str) -> str:
        self.calls += 1
        if self.calls == 2:
            raise DailyQuotaExhaustedError("Daily quota exhausted")
        cids = re.findall(r"Candidate ID:\s*(\S+)", prompt)
        return json.dumps(
            [
                {
                    "candidate_id": cid,
                    "grade": 2,
                    "reason": "Matched sector and stage.",
                }
                for cid in cids
            ]
        )


def test_quota_exhausted_stops_cleanly_and_resumes(tmp_path: Path, capsys):
    write_profiles(output_dir=tmp_path, seed=42)
    run_build_pairs(data_dir=tmp_path, seed=42)
    run_select(data_dir=tmp_path, seed=42, pilot_startups=1)

    quota_client = _QuotaAfterOneBatchClient()
    summary = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        pilot_only=True,
        client=quota_client,
    )
    assert summary["batches_done"] == 1
    assert summary["quota_exhausted"] == 1
    captured = capsys.readouterr().out
    assert "Daily quota exhausted for" in captured
    assert "Resume later with the same command; finished batches are kept." in captured

    raw_rows = [
        json.loads(line)
        for line in (tmp_path / "labels_primary_raw.jsonl")
        .read_text(encoding="utf-8")
        .splitlines()
        if line.strip()
    ]
    assert raw_rows[-1]["status"] == "quota_exhausted"

    # Resume with a working client retries the quota_exhausted batch.
    resume_client = FakeLabelerClient()
    resumed = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        pilot_only=True,
        client=resume_client,
    )
    assert resumed["batches_skipped"] == 1
    assert resumed["batches_done"] >= 1


def test_max_batch_up_to_15_and_rejects_above_15(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    run_build_pairs(data_dir=tmp_path, seed=42)

    dry = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        max_batch=15,
        dry_run=True,
        client=FakeLabelerClient(),
    )
    assert dry["batches_planned"] > 0

    with pytest.raises(ValueError, match="max_batch"):
        run_labeling(
            data_dir=tmp_path,
            labeler="primary",
            max_batch=16,
            dry_run=True,
            client=FakeLabelerClient(),
        )


def test_batch_ids_differ_by_max_batch_and_labeler(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, _ = run_build_pairs(data_dir=tmp_path, seed=42)
    pairs = [
        StudyPair.model_validate_json(line)
        for line in pairs_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    pending = [p for p in pairs if p.label_source == "pending_llm"]

    b10 = build_batches(pending, is_pilot=False, seed=42, max_size=10, labeler="primary")
    b15 = build_batches(pending, is_pilot=False, seed=42, max_size=15, labeler="primary")
    b10_sec = build_batches(
        pending, is_pilot=False, seed=42, max_size=10, labeler="second"
    )
    assert {b.batch_id for b in b10} != {b.batch_id for b in b15}
    assert {b.batch_id for b in b10} != {b.batch_id for b in b10_sec}


class _BadJsonClient:
    model_name = "fake-gemini"

    def grade_batch(self, prompt: str) -> str:
        return "not valid json"


def test_missing_labels_count_on_failed_batch(tmp_path: Path, capsys):
    write_profiles(output_dir=tmp_path, seed=42)
    run_build_pairs(data_dir=tmp_path, seed=42)
    run_select(data_dir=tmp_path, seed=42, pilot_startups=1)

    summary = run_labeling(
        data_dir=tmp_path,
        labeler="primary",
        pilot_only=True,
        max_validation_retries=1,
        client=_BadJsonClient(),
    )
    assert summary["batches_failed"] > 0
    assert summary["missing_labels"] > 0
    out = capsys.readouterr().out
    assert f"Missing target labels: {summary['missing_labels']}" in out
