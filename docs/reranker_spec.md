# Re-ranker study specification (rubric v2)

## 1. Scope and honesty

This is an offline study on synthetic data labeled by an AI model. It is not evidence of real mentor, investor, or talent choices in Pakistan or anywhere else.

The study covers three matching pairs with one shared model using a `candidate_type` feature:

- startup to mentor
- startup to investor
- startup to talent

`offered_salary_min`, `offered_salary_max`, and `work_mode` are optional database columns on `startups` (migration `0025`). `expected_salary_min`, `expected_salary_max`, `preferred_work_mode`, and `employment_type` are optional database columns on `talent_profiles` (migration `0025`).

`team_size` and `is_registered` are stored in the database on `startups` (`team_size` integer 1 to 200, default 1; `is_registered` boolean, default false).

## 2. Feature tables

### Startup

| Feature | Type / allowed values | Storage |
| --- | --- | --- |
| `sector` | string | DB (`startups.sector`) |
| `stage` | `idea`, `mvp`, `growth`, `scaling` | DB (`startups.stage`) |
| `location` | `Lahore`, `Karachi`, `Islamabad`, `Rawalpindi`, `Faisalabad`, `Peshawar`, `Multan` | DB (`startups.location`) |
| `business_model` | string | DB (`startups.business_model`) |
| `customer_count` | int >= 0 | DB (`startups.customer_count`) |
| `monthly_revenue` | PKR, nullable >= 0 | DB (`startups.monthly_revenue`) |
| `skills` | list of needed skills | DB (`startups.skills`) |
| `funding_need_min` | PKR, nullable >= 0 | DB (`startups.funding_need_min`) |
| `funding_need_max` | PKR, nullable >= `funding_need_min` | DB (`startups.funding_need_max`) |
| `team_size` | int 1 to 200 (default 1) | DB (`startups.team_size`) |
| `is_registered` | bool, SECP or NTN (default false) | DB (`startups.is_registered`) |
| `offered_salary_min` | PKR per month, nullable | DB (`startups.offered_salary_min`) |
| `offered_salary_max` | PKR per month, nullable | DB (`startups.offered_salary_max`) |
| `work_mode` | `onsite`, `hybrid`, `remote`, nullable | DB (`startups.work_mode`) |

### Candidate side (`ecosystem_profiles`, all three roles)

| Feature | Type / allowed values | Storage |
| --- | --- | --- |
| `sector` | string | DB (`ecosystem_profiles.sector`) |
| `stages` | list from `idea`, `mvp`, `growth`, `scaling` | DB (`ecosystem_profiles.stages`) |
| `skills` | list of strings | DB (`ecosystem_profiles.skills`) |
| `availability` | `open`, `limited`, `closed` | DB (`ecosystem_profiles.availability`) |
| `ticket_min` | PKR, nullable (investor only) | DB (`ecosystem_profiles.ticket_min`) |
| `ticket_max` | PKR, nullable (investor only) | DB (`ecosystem_profiles.ticket_max`) |
| `location` | city string | DB (`ecosystem_profiles.location`) |
| `is_open` | bool | DB (`ecosystem_profiles.is_open`) |
| `summary` | text | DB (`ecosystem_profiles.summary`) |

### Talent extras

| Feature | Type / allowed values | Storage |
| --- | --- | --- |
| `has_github` | bool (derived from `github_url`) | Derived from DB (`talent_profiles.github_url`) |
| `years_experience` | int 0 to 20 (derived from `experience` JSON) | Derived from DB (`talent_profiles.experience`) |
| `expected_salary_min` | PKR per month, nullable | DB (`talent_profiles.expected_salary_min`) |
| `expected_salary_max` | PKR per month, nullable | DB (`talent_profiles.expected_salary_max`) |
| `preferred_work_mode` | `onsite`, `hybrid`, `remote`, nullable | DB (`talent_profiles.preferred_work_mode`) |
| `employment_type` | `full_time`, `part_time`, `internship`, nullable | DB (`talent_profiles.employment_type`) |

## 3. Model input contract

One re-ranker model scores all three candidate types using:

1. Five deterministic factor scores from `score_profile` in `backend/app/services/matching.py`:
   - `sector_fit` (0.0 or 1.0)
   - `stage_fit` (0.0 or 1.0)
   - `skill_overlap` (Jaccard overlap in `[0.0, 1.0]`)
   - `availability_fit` (`open` = 1.0, `limited` = 0.5, `closed` = 0.0)
   - `ticket_fit` (interval overlap 0.0 or 1.0 when ticket is set; constant `1.0` when `ticket_min` and `ticket_max` are both `None`, which makes `ticket_fit` a constant `1.0` for talent and mentors so it carries no signal for talent)
2. `cosine_similarity`: embedding similarity between startup and candidate text.
3. `candidate_type`: `mentor`, `investor`, or `talent`.
4. `same_city` (0 or 1): derived from `location` fields the product already collects on startups and candidate profiles.
5. Startup pass-through features:
   - `team_size`
   - `is_registered`
   - `customer_count` (log scale, e.g. `log1p`)
   - `monthly_revenue` (log scale, e.g. `log1p`, 0 when null)
6. Talent-only features (zero or neutral default for mentor and investor):
   - `salary_fit` (1.0 if offered and expected salary intervals overlap, 0.0 otherwise)
   - `work_mode_fit` (1.0 if same mode, 0.5 if either is `hybrid`, 0.0 if `onsite` against `remote`)
   - `has_github` (0 or 1)
   - `years_experience` (int 0 to 20)

## 4. Traction levels and PKR ranges

### Traction levels (monthly, PKR)

- `none`: no revenue (`monthly_revenue` is null or 0) and 0 customers.
- `early`: 1 to 49 customers or revenue under 100,000.
- `moderate`: 50 to 499 customers or revenue 100,000 to 1,000,000.
- `strong`: 500 or more customers or revenue 1,000,000 or more.

If the customer count and monthly revenue signals fall in different levels, use the higher level.

### Typical investor ticket by stage (PKR)

| Stage | Min (PKR) | Max (PKR) |
| --- | ---: | ---: |
| `idea` | 500,000 | 5,000,000 |
| `mvp` | 2,000,000 | 20,000,000 |
| `growth` | 10,000,000 | 100,000,000 |
| `scaling` | 50,000,000 | 500,000,000 |

### Salary bands (PKR per month)

| Band | Min (PKR) | Max (PKR) |
| --- | ---: | ---: |
| `intern` | 25,000 | 60,000 |
| `junior` | 80,000 | 200,000 |
| `mid` | 200,000 | 400,000 |
| `senior` | 400,000 | 800,000 |

## 5. Label rubric (`rubric_version`: `"v2"`)

Labels are integers from `0` to `3`.

### Pre-computed facts block given to labelers

`render_for_labeler` appends a `Pre-computed facts (correct, do not recompute)` block after the startup and candidate profiles, computed with the same logic as `factors.py` and `hard_rules.py` in plain words (no cosine or factor scores):

- `Same sector`: `yes` or `no`
- `Candidate preferred stages include the startup stage`: `yes` or `no`
- `Shared skills`: sorted list of overlapping skills, or `none`
- `Same city`: `yes` or `no`
- `Ticket range vs funding need` (`investor` only): `fits`, `below need`, or `above need`
- `Salary overlap (inclusive, touching ranges count as overlap)` (`talent` only): `yes` or `no`
- `Work mode` (`talent` only): `match`, `hybrid compromise`, or `clash`

Labelers must cite the pre-computed facts in their reason and never contradict them.

### Hard rules in code

Hard rules run before any LLM call. When a pair hits a hard rule, assign label `0` and set the reason to `hard_rule:<name>`. Pairs that hit a hard rule are marked labeled and are never sent to the LLM labeler.

1. `location_mismatch`: applies to `talent` only when startup `work_mode` is `onsite`, talent `preferred_work_mode` is `onsite`, and the cities differ. If either side is `remote` or `hybrid`, no hard rule applies. Never applies to `mentor` or `investor`.
2. `candidate_closed`: `is_open` is false or `availability` is `closed`.
3. `startup_not_verified` or `candidate_not_verified`: startup `is_verified` is false, or for mentor and investor candidates, candidate `is_verified` is false. Talent skips candidate verification, matching the live route.

### Mentor and investor

- `3`: sector fits, stage is in the candidate `stages`, and ticket overlaps (investor) or skills overlap (mentor); traction fits the candidate stage.
- `2`: two or three key criteria fit, with one weak or partial.
- `1`: one criterion fits, or adjacent sector only.
- `0`: sector and stage both miss, or ticket or skills clearly do not fit.

Mandatory boundary rules (`v2`) for mentor and investor:

- No sector match AND no shared skills means grade `0`, even if stage matches or the city is the same.
- No sector match but at least 1 shared skill means at most `1`.
- Grade `2` needs sector match plus (stage match or at least 1 shared skill).
- Grade `3` needs sector match, stage match, and at least 1 shared skill (investor also needs ticket fits).
- Investor ticket not fitting caps the grade at `1`.
- A different city never moves a pair across the `0` and `1` line and lowers a `3` to a `2` at most.

Modifiers for mentor and investor:

- A different city (`same_city == 0`) lowers the grade by 1 (minimum 0) and never forces 0.
- For `growth` and `scaling` startups, `is_registered == false` lowers the grade by 1 (minimum 0).
- An investor focused on `growth` or `scaling` cannot give a `3` to a startup with traction level `none` or `early` (capped at `2`).

### Talent

- `3`: at least half of the needed startup skills match, sector fits, `availability` is `open`, salary bands overlap, and work mode is compatible.
- `2`: skills match partly, or one of salary, work mode, or sector is off.
- `1`: only one criterion fits.
- `0`: no skill overlap, or salary bands do not overlap and work mode clashes.

Mandatory boundary rules (`v2`) for talent:

- No shared skills AND no sector match means grade `0`.
- Salary overlap `no` caps the grade at `1`.
- Grade `2` needs shared skills, salary overlap `yes`, and work mode not `clash`.
- Grade `3` needs grade `2` plus sector match.

Modifiers for talent:

- A city mismatch (`same_city == 0`) with `hybrid` on either side lowers the grade by 1 (minimum 0).
- `has_github` and more than 2 `years_experience` can lift a `2` to a `3` only if skills already match strongly.
- `is_registered == false` lowers the grade by 1 (minimum 0) for `full_time` roles only.
- A startup with `team_size` 1 to 3 cannot get a `3` for a senior salary band unless offered salary overlaps the talent expected salary (capped at `2`).

## 6. Storage

- `ml/reranker/data/`: holds raw intermediates (`startups.jsonl`, `candidates.jsonl`, `pairs.jsonl`, `pairs_summary.json`) and is git-ignored.
- `ml/reranker/artifacts/`: holds the final labeled dataset, the manifest, and evaluation results, and is committed to git.

## 7. 2026-12-04: Offline Study Results and Evaluation Rules

- **Dataset and labeling:** 200 synthetic startups, 140 candidates, 8,128 pairs. 2,265 pairs got grade 0 by hard rule (closed or unverified). 5,863 eligible pairs were graded 0 to 3 by `gemini-3.1-flash-lite` under rubric `v2` (pre-computed facts in the prompt, cosine and factor scores hidden). Second labeler `gemini-3.5-flash-lite` labeled 1,560 pairs with agreement: overall kappa 0.804, mentor 0.858, investor 0.831, talent 0.650, within-one 0.999 (gate 0.6 / 0.9 passed). Grade counts over all 8,128 pairs: 0 = 5731, 1 = 1856, 2 = 472, 3 = 69. Free-tier Gemini quota (~500 requests per day per model) slowed labeling, and the labeler resumed safely after quota resets.
- **Evaluation rules:** Skip groups with no relevant item (NDCG undefined) and evaluate on eligible pairs only, matching the live hard filter on closed and unverified candidates. Earlier numbers that counted empty groups as 0 and kept ineligible pairs (such as NDCG@5 0.758) must not be used anywhere.
- **Model and results:** `HistGradientBoostingRegressor` (default settings, no tuning) was chosen over Ridge on validation NDCG@5; LightGBM was skipped. Grouped 5-fold CV (200 startups, 507 eligible groups): NDCG@5 `hist_gb` 0.958 (95 percent CI 0.950 to 0.965), `live_score` 0.859 (+0.099, CI 0.085 to 0.113), `cosine_only` 0.865 (+0.093, CI 0.080 to 0.107), `random` 0.409; NDCG@3 `0.953`, `0.876` (+0.078, CI 0.062 to 0.094), `0.861` (+0.092, CI 0.074 to 0.112), `0.344`. Hold-out test (30 startups, 75 eligible groups, 861 pairs, 7 grade 3 pairs): NDCG@5 `hist_gb` 0.952, `live_score` 0.830 (+0.122, CI 0.083 to 0.167), `cosine_only` 0.848, no-factors ablation 0.827, `random` 0.433. CV MRR at grade >= 2: 0.958 vs 0.914 live (talent 0.864 vs 0.575; mentors and investors about equal; no paired MRR test). Top validation permutation features: `skill_overlap`, `sector_fit`, `availability_fit`, `stage_fit`, `salary_fit`; `cosine_similarity` is low.
- **Caveats and planned check:** Labels are model-made and checked only by two Gemini models from the same family, with no human labels yet. Because the rubric uses the same facts as the features, results show agreement with the rubric rather than better matches for real users. Talent agreement is weakest (kappa 0.650). The re-ranker is not part of the live system (live matching still uses fixed weights). Planned, not done: blind human check where Ali, Shahzeb, and Taha each label about 40 pairs from the held-out test split without seeing model labels, then compute kappa against model labels and NDCG against human labels.
