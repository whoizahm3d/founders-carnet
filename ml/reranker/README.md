# Offline Re-ranker Study (`ml/reranker`)

This folder holds the offline re-ranker study for startup-to-mentor, startup-to-investor, and startup-to-talent matching. It uses synthetic profiles labeled by an AI model and is not evidence of real mentor, investor, or talent choices.

## Storage

- `ml/reranker/data/`: raw intermediates (`startups.jsonl`, `candidates.jsonl`, `pairs.jsonl`, `pairs_summary.json`), git-ignored.
- `ml/reranker/artifacts/`: committed final outputs (final labeled dataset, manifest, and evaluation results).

## How to run (Stages 1 to 3)

From the repository root using the `ml/.venv` environment:

```powershell
ml\.venv\Scripts\python.exe -m ml.reranker.generate_profiles
ml\.venv\Scripts\python.exe -m ml.reranker.build_pairs
ml\.venv\Scripts\python.exe -m pytest ml\reranker\tests -q
```
