"""Offline tests for ml.reranker.finalize."""

import json
import re
from pathlib import Path

import pytest
from ml.reranker.build_pairs import run_build_pairs
from ml.reranker.embed_pairs import embed_and_score_pairs
from ml.reranker.finalize import finalize_dataset
from ml.reranker.generate_profiles import write_profiles
from ml.reranker.label_pairs import run_labeling


class _FakeEncoder:
    def encode(self, texts):
        return [[0.6, 0.8] for _ in texts]


class _FakeClient:
    model_name = "fake-gemini"

    def grade_batch(self, prompt: str) -> str:
        cids = re.findall(r"Candidate ID:\s*(\S+)", prompt)
        return json.dumps(
            [
                {
                    "candidate_id": cid,
                    "grade": idx % 4,
                    "reason": "Matched sector and stage.",
                }
                for idx, cid in enumerate(cids)
            ]
        )


def test_finalize_fails_when_pending_remain(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    run_build_pairs(data_dir=tmp_path, seed=42)
    embed_and_score_pairs(
        data_dir=tmp_path, model_name="fake-e5", encoder=_FakeEncoder()
    )

    with pytest.raises(RuntimeError, match="missing_pending_labels"):
        finalize_dataset(data_dir=tmp_path, artifacts_dir=tmp_path / "artifacts")


def test_finalize_writes_dataset_summary_and_manifest(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    run_build_pairs(data_dir=tmp_path, seed=42)
    embed_and_score_pairs(
        data_dir=tmp_path, model_name="fake-e5", encoder=_FakeEncoder()
    )
    run_labeling(data_dir=tmp_path, labeler="primary", client=_FakeClient())

    artifacts_dir = tmp_path / "artifacts"
    labeled_path, summary_path, manifest_path = finalize_dataset(
        data_dir=tmp_path, artifacts_dir=artifacts_dir, seed=42
    )
    assert labeled_path.exists()
    assert summary_path.exists()
    assert manifest_path.exists()

    labeled_rows = [
        json.loads(line)
        for line in labeled_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert labeled_rows
    for row in labeled_rows:
        assert "hand_grade" not in row
        assert row["label_source"] in ("hard_rule", "primary")
        assert row["label"] in (0, 1, 2, 3)

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for key in (
        "dataset_name",
        "rubric_version",
        "seed",
        "generator_git_commit",
        "embedding_model",
        "labelers",
        "num_calls",
        "labeling_date_range",
        "artifacts_sha256",
        "counts",
        "honesty_statement",
    ):
        assert key in manifest
    assert labeled_path.name in manifest["artifacts_sha256"]
    assert summary_path.name in manifest["artifacts_sha256"]
