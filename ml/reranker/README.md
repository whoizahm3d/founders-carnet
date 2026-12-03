# Offline Re-ranker Study (`ml/reranker`)

This folder holds the offline re-ranker study for startup-to-mentor, startup-to-investor, and startup-to-talent matching. It uses synthetic profiles labeled by an AI model and is not evidence of real mentor, investor, or talent choices.

## Storage

- `ml/reranker/data/`: raw intermediates (`startups.jsonl`, `candidates.jsonl`, `pairs.jsonl`, `pairs_summary.json`), git-ignored.
- `ml/reranker/artifacts/`: committed final outputs (final labeled dataset, manifest, and evaluation results).

## How to run (Stages 1 to 3: profile and pair generation)

From the repository root using the `ml/.venv` environment:

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.generate_profiles
ml\.venv\Scripts\python.exe -m ml.reranker.build_pairs
ml\.venv\Scripts\python.exe -m pytest ml\reranker\tests -q
```

## Labeling workflow (rubric v2, cosine, AI pilot, agreement gate, full run, finalize)

Rubric `v2` appends a `Pre-computed facts (correct, do not recompute)` block to every rendered pair and tightens the `0` vs `1` boundary rules. Earlier `v1` pilot labels are discarded; delete any old `data/labels_*.jsonl` files before running `v2`.

Set your Gemini API key in PowerShell before calling the labeler (never commit or log keys):

```powershell
$env:GEMINI_API_KEY = $env:YOUR_KEY_VARIABLE  # load your key from backend\.env, never type it here
```

1. Compute profile embeddings and cosine similarity (`data/pairs_scored.jsonl`):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.embed_pairs
```

2. Dry run to check batch counts and write sample prompts (no API calls):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.label_pairs --labeler primary --dry-run
```

3. Select the whole-group AI pilot from the test split (default `--pilot-startups 3`, taking all pending pairs across all three candidate types for those startups):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.pilot select --pilot-startups 3
```

4. Run both labelers on the pilot pairs (with `--max-batch 15`, 3 startups x 3 types = 9 API calls per labeler; pairs already labeled by `primary` are skipped automatically):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.label_pairs --labeler primary --pilot-only --max-batch 15
ml\.venv\Scripts\python.exe -m ml.reranker.label_pairs --labeler second --pilot-only --max-batch 15
```

Note on Gemini free-tier daily limits: some models allow about 20 requests per day on the free tier. If a daily quota limit (`429 RESOURCE_EXHAUSTED` per-day or retry delay over 120 seconds) is hit, the labeler stops immediately without sleeping, records the unfinished batch as `quota_exhausted`, flushes all completed batches, and exits with code 1. Resume the next day with the exact same command (and optional `--max-batch` up to 15 or `--max-retries`); completed batches are skipped and `quota_exhausted` batches are retried.

5. Check pilot agreement (`artifacts/label_agreement.json`). Gate: do not scale to the full run until the pilot agreement is checked (`passes_gate: true` requires quadratic weighted kappa >= 0.6 and within-one agreement >= 0.9 for each candidate type with at least 10 pilot pairs):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.agreement
```

6. Run the primary labeler on all remaining pending pairs (~600 to 900 API calls total, resuming past already-labeled pilot pairs):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.label_pairs --labeler primary
```

7. Run the second labeler on the deterministic 25 percent batch sample (~150 to 225 API calls):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.label_pairs --labeler second
```

8. Recompute full agreement and finalize `artifacts/reranker_pairs_labeled.jsonl`, `artifacts/dataset_summary.json`, and `artifacts/manifest.json`:

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.agreement
ml\.venv\Scripts\python.exe -m ml.reranker.finalize
```

9. Train and evaluate the re-ranker on `artifacts/reranker_pairs_labeled.jsonl` (compares Ridge and HistGradientBoostingRegressor on validation NDCG@5, skips LightGBM when not in `ml/requirements.txt`, evaluates the chosen model, no-factors ablation, and baselines once on test, and writes `artifacts/reranker_results.json` and `artifacts/reranker_model.joblib`):

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.train
```

## 2026-12-04: Offline Study Results and Caveats

- **Dataset and labeling:** 200 synthetic startups, 140 candidates, 8,128 pairs (2,265 grade 0 by hard rule for closed or unverified; 5,863 eligible pairs graded 0 to 3 by `gemini-3.1-flash-lite` under rubric `v2` with pre-computed facts in the prompt and cosine/scores hidden). Second labeler `gemini-3.5-flash-lite` labeled 1,560 pairs (overall kappa 0.804, mentor 0.858, investor 0.831, talent 0.650, within-one 0.999; gate 0.6 / 0.9 passed). All-pair grades: 0 = 5731, 1 = 1856, 2 = 472, 3 = 69. Free-tier Gemini quota (~500 requests/day/model) slowed labeling; the labeler resumed safely after quota resets.
- **Evaluation decision:** Skip groups with no relevant item (NDCG undefined) and evaluate on eligible pairs only, matching the live system's hard filter on closed and unverified candidates. Earlier numbers (such as NDCG@5 0.758) must not be used anywhere.
- **Model and metrics:** `HistGradientBoostingRegressor` (default settings, no hyperparameter tuning) chosen over Ridge on validation NDCG@5; LightGBM skipped. Grouped 5-fold CV (200 startups, 507 eligible groups): NDCG@5 `hist_gb` 0.958 (95 percent CI 0.950 to 0.965), `live_score` 0.859 (+0.099, CI 0.085 to 0.113), `cosine_only` 0.865 (+0.093, CI 0.080 to 0.107), `random` 0.409; NDCG@3 0.953, 0.876 (+0.078, CI 0.062 to 0.094), 0.861 (+0.092, CI 0.074 to 0.112), 0.344. Hold-out test (30 startups, 75 eligible groups, 861 pairs, 7 grade 3 pairs): NDCG@5 `hist_gb` 0.952, `live_score` 0.830 (+0.122, CI 0.083 to 0.167), `cosine_only` 0.848, no-factors ablation 0.827, `random` 0.433. CV MRR at grade >= 2: 0.958 vs 0.914 live (talent 0.864 vs 0.575; mentors and investors about equal; no paired MRR test). Top validation permutation features: `skill_overlap`, `sector_fit`, `availability_fit`, `stage_fit`, `salary_fit`; `cosine_similarity` is low.
- **Caveats and planned check:** Labels are model-made and checked only by two Gemini models from the same family (no human labels yet). The model learns the rubric, which uses the same facts as the features, so results show agreement with the rubric rather than better matches for real users. Talent agreement is weakest (kappa 0.650). The re-ranker is not part of the live system (live matching still uses fixed weights). Planned, not done: blind human check where Ali, Shahzeb, and Taha each label about 40 pairs from the held-out test split without seeing model labels, then compute kappa against model labels and NDCG against human labels.
