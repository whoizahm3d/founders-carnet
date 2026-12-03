# Datasets

Record every dataset here before it is used. `CLAUDE.md` says no dataset is used unless it is listed. For each one, say what the supervisor will ask: what it contains, why it was chosen, and which user input it serves.

Rules that apply to all of them (see the data rules in `CLAUDE.md`):

- External datasets are for profiling, schema design, aggregate baselines and, for three FINAL datasets only, training supporting classifiers (see "Supporting classifiers" below). None of them trains the deployed re-ranker, the compliance assistant or the prompted LLM features.
- Age and gender are never matching features.
- Do not store names, birth dates, or contact fields from external datasets.
- Do not redistribute a dataset. Raw data stays out of git.
- No data without consent.

## Selection rules

- **Tech niche:** The platform focuses on tech startups and technical talent only. General sector datasets are filtered to tech where possible.
- **Pakistan first:** Local Pakistani datasets are prioritized where available. Foreign datasets serve only as structure or method proxies.
- **Use of external data:** External datasets are used for profiling, schema design, aggregate baseline comparisons and the three supporting classifiers below. The deployed matching re-ranker does not train on external data; it trains only on the team's own labeled pairs in FYP-2.
- **No personal data:** Never store, print, or expose individual names, contact fields, or personal identifiers from external datasets.
- **Licence recorded as stated:** Licences are recorded strictly as stated on the dataset repository page or card metadata (or "No License Provided" / "Not stated").
- **Conservative title matcher:** The title matcher uses word boundaries and avoids loose substring matching; because it misses specific tool/framework titles like "Php", "Laravel", "Java", or "React", reported tech shares are "at least".
- **Category-list filter:** Crunchbase datasets use the category-list filter, which matches broad technology terms across pipe-separated categories.
- **Supervisor guidance on datasets (2026-10-21):** Ms. Khaleel said there are many dataset links and we may use whatever seems fine for training initially. We keep the seven FINAL datasets and treat the rest as reference only.
- **Status labels:** The `status` column in `ml/notebooks/dataset_fit_scores_v2.csv` was set by hand to match the final decisions in this file and in `docs/DECISIONS.md` (2026-10-18). Notebook-assigned labels differed for five datasets. This file and `DECISIONS.md` are authoritative.

## Filters used

- **Crunchbase category-list tech terms (lowercase, matched on "|"-split categories):** software, saas, artificial intelligence, machine learning, analytics, big data, enterprise software, internet, mobile, apps, web development, cloud computing, cyber security, fintech, e-commerce, computer vision, data, developer tools, information technology. This filter is broad.
- **Title matcher (job titles and resume job_title; word-boundary, case-insensitive):** software (engineer, developer, architect), developer, programmer, frontend, backend, fullstack, full-stack, web developer, mobile developer, android, ios, data scientist, data analyst, data engineer, machine learning, ml engineer, ai engineer, artificial intelligence, deep learning, devops, cloud (engineer, architect), cybersecurity, qa (engineer, tester, analyst), quality assurance, database administrator, dba, sysadmin, system administrator, network engineer, information technology, it (specialist, manager, officer, support, engineer, consultant), tech lead, cto. It misses titles such as "Php", "Laravel", "Java", "React", so shares are "at least".
- **haider tech categories:** Java Developers, Web Developer, SQL Developers, Network and Systems Administrators, Datawarehousing/ETL, Business Intelligence. Excluded: Business Analyst, Project Manager, Recruiter.
- **LinkedIn Intro keyword list (informational only):** software, engineer, developer, data, machine learning, artificial intelligence, cloud, devops, backend, frontend, full stack, programmer, analytics, cyber security, saas, startup, tech, computer science, information technology.
- **Finance QA keywords:** secp, fbr, tax, company, registration, bank, zakat, license, return, filing (generic words included, so shares are indicative). Authority terms: sbp, secp, fbr, state bank, federal board of revenue, securities and exchange.

## Supporting classifiers (adopted 2026-10-19; approved by the supervisor, Ms. Khaleel)

Three FINAL datasets are used for offline supporting-classifier studies. These studies are separate from deployed product predictions. Startup outcome and follow-on funding results must never be displayed to users as probabilities of startup success, failure, or receiving funding.

All three classifiers use raw CSV files from `CARNET_DATA_DIR`. They do not depend on the older preprocessed files in `classifier_data/`. Training uses fixed random seeds, saved split files, five-fold cross-validation, and held-out evaluation across 3–5 seeds (default: 5). Macro-F1 is the main metric. Report the mean and spread across seeds, per-class precision/recall/F1, and confusion matrices.

| Dataset | Classifier | Label and eligible rows | Main rules and features |
| --- | --- | --- | --- |
| Resume Dataset (haider) | Resume role classifier (R1) | Six technical categories: Java Developers, Web Developer, SQL Developers, Network and Systems Administrators, Datawarehousing/ETL, and Business Intelligence. Current loader output: 4,135 rows. | Remove cross-category conflicting texts and exact duplicate texts before splitting. Compare a most-frequent dummy baseline, balanced Logistic Regression, and balanced LinearSVC. Use TF-IDF features. |
| Startup Success/Fail (Crunchbase) | Startup outcome classifier (R4) | Closed = 0; acquired or IPO = 1. Operating companies are excluded. Current labeled data: 13,334 rows. | Apply the 1990–2015 founding-year filter only if at least 10,000 labeled rows remain. The current labeled data has 9,117 rows in that range, so the filter is not applied. Features are limited to first category, country, region, founding year, and elapsed years to first funding. Clean impossible negative date intervals and use a founding-date split. |
| StartUp Investments (Crunchbase) | Follow-on funding classifier (R4) | `round_A > 0` is positive; otherwise negative. Current eligible data: 10,173 rows, including 1,385 positive and 8,788 negative labels. | Keep rows with seed funding greater than zero and first funding in 2013 or earlier. Remove negative founding-to-first-funding intervals. Features are limited to seed amount, market, first category, country, state, founding year, and elapsed years to first funding. Exclude later-round and total-funding fields. |

### Classifier evaluation and limitations

- Macro-F1 is the primary metric for all three classifiers. Report each model beside its simple baseline, including mean and spread across seeds, a per-class precision/recall/F1 table, and a confusion matrix.
- The resume classifier compares a most-frequent dummy, balanced Logistic Regression, and balanced LinearSVC. The startup outcome and follow-on funding classifiers also include a simple dummy baseline. No DistilBERT model is part of this work.
- The Bhawal resume dataset is an external check only: use its 120 Information-Technology and 118 Engineering resumes to report the distribution of predictions across the six Haider categories. Do not claim per-class accuracy because the Bhawal labels do not match the six classifier labels.
- The funding loader retains eligible rows even when `funding_total_usd` is missing. This column is excluded from model features. In the current raw CSV, it is missing in 4,856 of 54,294 rows (8.94%). This is the missing-value rule used for the classifier.
- The startup 1990–2015 filter is conditional. It is not applied to the current labeled classifier data because only 9,117 of the 13,334 labeled rows fall in that range, fewer than the required 10,000.
- Crunchbase startup and investment datasets are global, not Pakistan-specific. The Haider and Bhawal resume datasets are international datasets, not representative samples of Pakistani startups or Pakistani job seekers. Results must not be generalized to Pakistan.
- These are offline research studies. Startup outcome and follow-on funding results must never be shown in the product as probabilities of success, failure, or future funding.
- Do not make performance or accuracy claims until the final training runs have completed and the corresponding JSON results exist under `ml/classifiers/artifacts/`. The result files are `resume_role_results.json`, `startup_outcome_results.json`, and `funding_followon_results.json`.

Not trained on external data: the compliance assistant (RAG over 11 official documents with citations and refusal handling), resume rewriting, pitch feedback and readiness explanations (prompted LLM calls), and the matching re-ranker (own labeled pairs, FYP-2; cosine-similarity baseline in FYP-1). Optional FYP-2 only: fine-tune a Roman Urdu embedding on Roman-Urdu-Parl if the R5 benchmark shows a gap.

Ranking metrics for the FYP-2 re-ranker are NDCG@K, Precision@K and Recall@K.
## Preprocessing results (runs of 2026-10-19 and 2026-10-21, `preprocessing_summary.csv`)

All seven FINAL datasets passed. The cleaned copies are kept outside git.

| Dataset | Raw rows | Cleaned rows | Tech rows | Note |
| --- | --- | --- | --- | --- |
| Roman-Urdu-Parl split | 6,407,268 | 6,374,808 | 6,374,808 | Kept whole. 32,460 validation and test pairs removed from the train file, which leaves 6,333,348 train rows; validation and test (41,460) unchanged |
| Pakistan Startup Census | 553 | 433 | 51 | 120 blank rows removed; 11.78% tech |
| Pakistan's Job Market | 6,680 | 5,368 | 1,469 | 19.64% duplicates removed; 27.4% tech on the cleaned file |
| Startup Success/Fail (Crunchbase) | 66,368 | 49,766 | not recounted | Historical preprocessing snapshot (not current classifier input): the 1990-2015 founded_at filter was applied, leaving 49,766 rows. The current classifier instead uses 13,334 labeled rows and skips this filter. |
| StartUp Investments (Crunchbase) | 54,294 | 49,438 | 20,542 | Historical preprocessing snapshot: 4,856 blank rows removed, leaving 49,438 usable rows. The current follow-on funding loader applies additional eligibility and date rules, leaving 10,173 rows. |
| Resume Dataset (snehaanbhawal) | 2,484 | 2,484 | 238 | IT 120 + Engineering 118 |
| Resume Dataset (haider) | 9,000 | 9,000 | 4,170 | Historical preprocessing snapshot: 4,170 resumes remained after exact-text deduplication. The current loader removes cross-category conflicts and duplicate texts, leaving 4,135 resumes; Java Developers has 435. |

Notes on this run:

- The Parl cleaned total is the 6,333,348 train rows plus the 41,460 validation and test pairs. The Hugging Face card gives 6,333,218 train and 6,374,678 in total. Our figure is 130 higher. That is the number of fully blank rows, which is my arithmetic and has not been confirmed by the run itself.
- In the Parl train file, 37.1% of the pairs are exact repeats. In a validation sample, 76.8% of the Urdu column is in Arabic script.
- The Success/Fail tech-row count was not recomputed after the date filter, so the earlier 28,695 figure applies to the unfiltered file only.
- Some counts from the Gemini run are not used because they did not agree with its own CSV (the under-3-word count, the strict phone-pattern counts and the "strict subsets" claim).


### Bhawal External Resume Check

An external prediction-distribution check was performed using the Snehaan Bhawal Resume Dataset (`Resume.csv`). The check used 120 resumes from `INFORMATION-TECHNOLOGY` and 118 resumes from `ENGINEERING` (238 resumes total).

The selected six-class Linear SVM was fitted using only the 3,308 Haider training rows from the saved seed-42 split. The Bhawal resumes were not used for training, model selection, or tuning.

**Prediction distribution:**

| Predicted role | IT (120) | Engineering (118) |
|---|---:|---:|
| Java Developers | 4 (3.33%) | 0 (0.00%) |
| Web Developer | 0 (0.00%) | 0 (0.00%) |
| SQL Developers | 28 (23.33%) | 29 (24.58%) |
| Network and Systems Administrators | 37 (30.83%) | 34 (28.81%) |
| Datawarehousing/ETL | 48 (40.00%) | 55 (46.61%) |
| Business Intelligence | 3 (2.50%) | 0 (0.00%) |

**Limitation:** This is a prediction-distribution check, not an accuracy evaluation. The Bhawal source categories do not directly correspond to the six Haider classifier labels. Therefore, no accuracy or per-class accuracy is reported. The predictions show that the model most frequently assigned these external resumes to Datawarehousing/ETL, Network and Systems Administrators, and SQL Developers.

The generated detailed results and row-level predictions are stored locally under `ml/classifiers/artifacts/resume_role/`.



## Datasets in use

### FINAL

#### Roman-Urdu-Parl split

- **Status:** FINAL
- **Reason:** Only large parallel Urdu and Roman Urdu text found, with a ready train, validation and test split. The train file in our copy overlapped validation and test; we removed the overlap (see Counts).
- **Counts:** Our files: train 6,365,808; validation 20,719; test 20,741; total 6,407,268; 2 columns ("Urdu text", "Roman-Urdu text"). The train file contains 32,460 validation and test pairs; after removing them, train is 6,333,348 and the cleaned total is 6,374,808. The Hugging Face card gives train 6,333,218, validation 20,719, test 20,741 (41,460 together) and 6,374,678 in total. The 130-row gap to the card matches the number of fully blank rows (my arithmetic, not confirmed by the run).
- **Licence as stated:** Apache 2.0 in the card metadata of the Mavkif split repository (the original dataset's licence was not checked)
- **Requirement served:** R5 multilingual benchmark
- **Tech filter:** Kept whole (general language domain)
- **Limitations:** Butt et al. (arXiv:2503.21530) describe the source sentences as "collected from various informal online sources", not startup or regulatory text; 37.1% of the pairs in the train file are exact repeats; in a validation sample, 76.8% of the Urdu column is in Arabic script; the Apache 2.0 licence is on the split card only, and the original dataset's licence was not checked.
- **Description:**
  (1) Parallel Urdu and Roman Urdu text pairs created by Mavkif on Hugging Face based on the paper by Alam and Hussain (ACM TALLIP 2022).
  (2) Used for requirement R5 as parallel text benchmark and language representation for Urdu and Roman Urdu.
  (3) Chosen as the only large parallel Urdu and Roman Urdu corpus with a ready split. Our copy's train file overlapped validation and test by 32,460 pairs, which we removed.
  (4) Sentences come from general informal online sources rather than startup or regulatory text, and the Apache 2.0 licence is stated on the split repository only.

#### Pakistan Startup Census

- **Status:** FINAL
- **Reason:** Only structured public census dedicated specifically to Pakistani startups.
- **Counts:** 433 usable rows (553 physical rows, 120 blank rows); 7 columns (Name, Location, Tagline, Category, Website, Founded, Description); duplicate names on usable rows: 1.
- **Licence as stated:** "No License Provided" (research use only)
- **Requirement served:** R3 startup discovery
- **Tech filter:** Strict tech share at least 11.78%
- **Limitations:** 2021 static snapshot; research use only; licence not provided; duplicate names on usable rows (1); a listing page says 434.
- **Description:**
  (1) Directory of Pakistani startups created by Zeeshan-ul-hassan Usmani on Open Data Pakistan (CHISEL at LUMS) in April 2021.
  (2) Used for requirement R3 startup discovery directory schema design and location distribution profiling.
  (3) Chosen as the only structured public census dedicated specifically to Pakistani startups.
  (4) A 2021 static snapshot with no licence provided, containing 120 blank rows and 1 duplicate name.

#### Pakistan's Job Market

- **Status:** FINAL
- **Reason:** Primary source for real Pakistani employer job postings, titles, and city distributions.
- **Counts:** 6,680 rows, 9 columns (2019-12-18 to 2021-03-15; Lahore 2,046, Islamabad 1,921, Karachi 1,700); duplicates on title+company+date 19.64%.
- **Licence as stated:** ODbL on Open Data Pakistan copy; Kaggle shows "Data files (c) Original Authors" (cite Open Data Pakistan copy; attribution required).
- **Requirement served:** R2 matching and job board (job-description side of resume-JD tests)
- **Tech filter:** Strict tech share at least 26.8% in the earlier profiling run; 27.4% (1,469 of 5,368) on the cleaned file after duplicates are removed
- **Limitations:** Job description text is cut at 250 characters; historical data from 2019 to 2021; 19.64% duplicates on title+company+date.
- **Description:**
  (1) Pakistani job postings dataset uploaded by Zeeshan-ul-hassan Usmani on Kaggle and Open Data Pakistan.
  (2) Used for requirement R2 matching and job board for the job description side of resume-JD tests.
  (3) Chosen as primary source for real Pakistani employer job titles and city distributions (Lahore, Islamabad, Karachi).
  (4) Job description text is cut at 250 characters and historical postings end in March 2021.

#### Startup Success/Fail (Crunchbase)

- **Status:** FINAL
- **Reason:** Closest public shape of startup operating outcomes, survival statuses, and sector classifications.
- **Counts:** 66,368 rows, 14 columns. Historical preprocessing snapshot (not current classifier input): the 1990-2015 filter left 49,766 rows. The current classifier uses 13,334 labeled rows (Closed, Acquired, and IPO) and skips the filter because only 9,117 labeled rows fall within that range.
- **Licence as stated:** Not stated (Kaggle)
- **Requirement served:** R4 readiness proxies; trains the startup outcome classifier (closed against survived or exited)
- **Tech filter:** Category-list tech filter yields 28,695 tech rows (45.4% of rows with a category); status inside tech: operating 23,211, acquired 2,834, closed 2,221, ipo 429.
- **Limitations:** Impossible founded_at dates (1015 to 2914), handled by the 1990-2015 filter (applied 2026-10-21, which also drops 15,221 rows with no usable date); global rather than Pakistani startups; licence not stated.
- **Description:**
  (1) Crunchbase startup outcomes dataset uploaded to Kaggle by Yan Maksi.
  (2) Used for requirement R4 readiness proxies and schema proxy for startup operating status and milestone fields.
  (3) Chosen as the closest public shape of startup operating outcomes and survival statuses.
  (4) Global data rather than Pakistan-specific, with extreme outlier dates (1015 to 2914) that the 1990-2015 filter removes.

#### StartUp Investments (Crunchbase)

- **Status:** FINAL
- **Reason:** Adds granular round-level funding columns, investment amounts, and investor stage categories.
- **Counts:** 54,294 raw rows and 39 columns. Historical preprocessing retained 49,438 usable rows after removing 4,856 blank rows. The current classifier loader applies additional eligibility and date rules and retains 10,173 rows.
- **Licence as stated:** Not stated (Kaggle)
- **Requirement served:** R4 readiness proxies; trains the follow-on funding classifier
- **Tech filter:** Category-list tech filter yields 20,542 tech rows (45.2% of rows with a category).
- **Limitations:** 4,856 blank rows; impossible date outliers (as early as year 0001); funding_total_usd missing for 4,856 of 54,294 raw rows (8.94%); global coverage.
- **Description:**
  (1) Crunchbase funding rounds dataset uploaded to Kaggle by Arindam Banerji.
  (2) Used for requirement R4 readiness proxies and schema proxy for startup funding rounds and investment stages.
  (3) Chosen for its granular round-level funding columns and investor stage categories.
  (4) Contains 4,856 blank rows, uncleaned dates reaching year 0001, and missing funding values.

#### Resume Dataset (snehaanbhawal)

- **Status:** FINAL
- **Reason:** Public CC0 parsed multi-category CVs with clean text extracts across structured technical roles.
- **Counts:** 2,484 rows locally (the Kaggle card says 2,485 files), 4 columns (ID, Resume_str, Resume_html, Category), 24 categories; Information-Technology 120, Engineering 118.
- **Licence as stated:** CC0 (Kaggle)
- **Requirement served:** R1 resume optimizer inputs (IT slice); external check for the resume role classifier (not used for training)
- **Tech filter:** Information-Technology (120) and Engineering (118) categories; CSV text used only.
- **Limitations:** Scraped from LiveCareer examples; international English formatting rather than Pakistani conventions; use CSV text only (PDFs counted, never opened).
- **Description:**
  (1) Resume dataset scraped from LiveCareer examples and published on Kaggle by Snehaan Bhawal under CC0.
  (2) Used for requirement R1 resume optimizer inputs using the Information-Technology (120) and Engineering (118) slices.
  (3) Chosen for public CC0 licensing and clean text extracts across structured professional categories.
  (4) Examples reflect international templates rather than Pakistani resume conventions; PDFs remain unopened.

#### Resume Dataset (haider)

- **Status:** FINAL
- **Reason:** High volume of technical developer and system administrator resume texts for skills extraction.
- **Counts:** 9,000 rows (9 categories x 1,000), columns category, job_title, Text. The six technical categories contain 6,000 original rows. Historical preprocessing retained 4,170 unique texts. The current classifier loader removes cross-category conflicts and duplicate texts, leaving 4,135 resumes; Java Developers is the smallest current category at 435.
- **Licence as stated:** CC BY-NC-SA 4.0 (Kaggle)
- **Requirement served:** R1 resume optimizer inputs; trains the resume role classifier
- **Tech filter:** 6 tech categories (Java Developers, Web Developer, SQL Developers, Network and Systems Administrators, Datawarehousing/ETL, Business Intelligence); 3 excluded (Business Analyst, Project Manager, Recruiter); unique texts only.
- **Limitations:** Provenance unclear (sourced only from "publicly accessible sources"); non-commercial licence; 30.5% duplicate text rate; non-Pakistani origin.
- **Description:**
  (1) Dataset of 9,000 resumes across nine job categories published on Kaggle by Haider Maseeh under CC BY-NC-SA 4.0.
  (2) Used for requirement R1 resume optimizer inputs for skills extraction and technical resume structure.
  (3) Chosen for high volume of long-form developer and administrator resume texts.
  (4) Unnamed provenance, non-commercial licence restriction, and 30.5% text duplication in tech categories.

#### Synthetic Startup and Mentor/Investor Matching Pairs (AI-labeled)

- **Status:** PLANNED, not generated
  Switch to FINAL only after the pairs are generated and counts are filled.
- **Reason:** Evaluators asked for a re-ranker trained on synthetic data labeled by AI; we found no public labeled dataset for Pakistani founder and mentor or founder and investor matching.
- **Counts:** to be filled after generation
- **Licence as stated:** own synthetic data
- **Requirement served:** R2 matching (two-stage re-ranker pipeline test in FYP-1; real-data evaluation moves to FYP-2)
- **Tech filter:** Tech startups and tech mentors or investors only, matching the platform scope.
- **Limitations:** AI labels, not real mentor or investor choices, pilot-checked on about 30 hand-labeled pairs.
- **Description:**
  (1) Synthetic startup and mentor or investor profile pairs generated by the team and labeled by a language model using a fixed rubric over profile text only (never factor scores or cosine similarity).
  (2) Used for requirement R2 matching to train and test the re-ranker pipeline on a held-out split against the cosine baseline and hand-set weights using NDCG@K and MRR.
  (3) Chosen because no public labeled dataset for Pakistani founder and mentor or founder and investor matching was found.
  (4) The about 30 hand-labeled pilot pairs are used only to check AI label quality and are never used for training; real-data evaluation is deferred to FYP-2.

---

### REFERENCE ONLY

#### LinkedIn-Dataset (Ayoobi et al.)

- **Status:** REFERENCE ONLY
- **Reason:** Reference for how profile structures differ between legitimate, fake, and AI-generated profiles.
- **Counts:** 3,600 profiles x 39 columns (pickle). Labels: 0 legitimate 1,800; 1 fake 600; 10 ChatGPT-generated 600; 11 ChatGPT-generated 600.
- **Licence as stated:** Research use only (stated in README; no LICENSE file)
- **Requirement served:** R3 startup discovery / R4 readiness proxies (profile verification structure reference)
- **Tech filter:** Intro column tech keyword match 661 rows (18.4%, informational only; no filtering applied).
- **Limitations:** No Pakistani profiles; research only restriction; Full Name column present (never accessed or stored); aggregate structure reference only.
- **Description:**
  (1) Synthetic and authentic LinkedIn profile dataset created by Ayoobi, Shahriar, and Mukherjee (HT 2023).
  (2) Used for requirement R4 readiness proxies and profile verification as an aggregate structure reference only.
  (3) Chosen as the only benchmark analyzing structural differences between legitimate, fake, and LLM-generated profiles.
  (4) Contains no Pakistani profiles, includes PII fields that must remain unread, and is restricted to research use.

#### ATS Dataset (NLP+ML)

- **Status:** REFERENCE ONLY
- **Reason:** Synthetic smoke test; never training or accuracy claims.
- **Counts:** 6,000 rows, 17 columns, 0 duplicates; six job roles, all tech; resume_text median 377 characters, job_description median 131 characters.
- **Licence as stated:** Not stated (Kaggle)
- **Requirement served:** R1 resume optimizer inputs / R2 matching (synthetic smoke test)
- **Tech filter:** All six job roles are technical.
- **Limitations:** Highly uniform distributions and short text lengths consistent with synthetic generation; synthetic smoke test; never training or accuracy claims.
- **Description:**
  (1) Resume screening dataset uploaded to Kaggle by Amay Mishra containing 6,000 paired records.
  (2) Used for requirements R1 and R2 strictly as a synthetic smoke test; never training or accuracy claims.
  (3) Chosen to test parser resilience on structured tabular fields without exposing real candidate data.
  (4) Texts are abnormally short and uniform, consistent with synthetic data generation.

#### IterateCV (abhaykanjoor/iteratecv-resume-tailoring)

- **Status:** REFERENCE ONLY
- **Reason:** Negative control to detect and audit LLM hallucination and fabrication patterns in tailored resume outputs.
- **Counts:** 600 rows (480 train / 60 dev / 60 test). Built from cnamuangtoun/resume-job-description-fit with GPT-4o mini tailored outputs.
- **Licence as stated:** MIT (Hugging Face)
- **Requirement served:** R1 resume optimizer inputs (negative control for fabrication audit)
- **Tech filter:** 100% tech share under loose keyword matching was likely caused by short tokens such as 'it' and 'ai'; the strict-matcher rerun on IterateCV did not complete.
- **Limitations:** Generated with GPT-4o mini; fabrication step crashed in fixed run; never training or evaluation data.
- **Description:**
  (1) Resume tailoring dataset published on Hugging Face by user abhaykanjoor for the IterateCV project, using GPT-4o mini adaptations under MIT licence.
  (2) Used for requirement R1 resume optimizer inputs strictly as a negative control for detecting AI fabrication.
  (3) Chosen because it explicitly captures LLM-generated modifications between original and tailored resumes.
  (4) Model outputs contain synthetic artifacts and it must never be used for training or positive evaluation.

#### Mavkif/roman-urdu-msmarco-dataset

- **Status:** REFERENCE ONLY
- **Reason:** Large Roman Urdu retrieval corpus (MS MARCO translated into Urdu, then transliterated into Roman Urdu) for exploratory retrieval benchmarking in FYP-2.
- **Counts:** Paper evaluates 6,980 queries (BM25 MRR@10 0.0846; fine-tuned mT5 reranker 0.1903); its Urdu translation has over 8.8 million passages. Local files: collection TSV 2,976.9 MB, train queries 37.8 MB, dev.small queries 0.3 MB.
- **Licence as stated:** Not stated (the paper states none; the repository has no README or licence file)
- **Requirement served:** R5 multilingual benchmark (FYP-2 retrieval reference)
- **Tech filter:** None (general search queries)
- **Limitations:** Two machine steps (IndicTrans2 translation into Urdu, then a fine-tuned m2m100 transliteration into Roman Urdu), and the paper attributes its lower Roman Urdu scores to transliteration noise; no local relevance labels; script-share values were not printed in the fixed run.
- **Description:**
  (1) Roman Urdu version of MS MARCO described by Butt, Varanasi and Neumann (LowResNLP 2025) and hosted by Mavkif on Hugging Face.
  (2) Used for requirement R5 as an exploratory reference for Roman Urdu information retrieval in FYP-2.
  (3) Chosen for its sheer volume of transliterated queries and passages mapped from a standard IR benchmark.
  (4) Two machine steps add noise, local relevance labels are absent, and no licence is stated.

#### roman-urdu-retrieval-queries

- **Status:** REFERENCE ONLY
- **Reason:** Structured multi-script retrieval queries (Urdu script, English, Roman Urdu) for IR pipeline harness calibration in FYP-2.
- **Counts:** 300 queries (100 dev, 200 test), 3,674 passages (1,674 Urdu, 2,000 English); author reports bge-m3 Recall@5 99.0% on Urdu script and 40.0% on Roman Urdu.
- **Licence as stated:** Queries CC BY 4.0, corpus CC BY-SA 4.0 (Wikipedia)
- **Requirement served:** R5 multilingual benchmark (FYP-2 harness calibration)
- **Tech filter:** None (Wikipedia knowledge domain)
- **Limitations:** Questions and Roman Urdu spellings generated by GPT-4o without native-speaker validation; general domain; harness calibration only.
- **Description:**
  (1) Multi-script retrieval dataset published on Hugging Face by user masoodd with Wikipedia corpus passages.
  (2) Used for requirement R5 multilingual benchmark for calibrating cross-script retrieval evaluation harnesses in FYP-2.
  (3) Chosen for aligned query variations across Urdu script, English, and three Roman Urdu spelling styles.
  (4) Transliterations were generated by GPT-4o rather than validated by native Pakistani speakers.

#### hassan7272/urdu-finance-qa

- **Status:** REFERENCE ONLY
- **Reason:** Informal reference for Pakistani financial vocabulary, phrasing, and question styles.
- **Counts:** 1,510 rows (JSON array); question_ur Arabic script share 32.9% with embedded English; answer median length 352 characters.
- **Licence as stated:** CC BY 4.0 stated by author
- **Requirement served:** Compliance Q&A assistant (question-style reference only)
- **Tech filter:** None applied (finance domain). Separate measure: 19.34% of rows name SBP, SECP or FBR.
- **Limitations:** Every viewed row has source = synthetic; consumer and Islamic finance rather than startup corporate regulation; answers are unverified and never ground truth.
- **Description:**
  (1) Financial QA dataset generated by Muhammad Hassan Shahbaz on Hugging Face as part of the FinGuard project.
  (2) Used for compliance assistant design as an informal reference for Urdu financial phrasing and question styles.
  (3) Chosen as one of the few public QA sets mentioning Pakistani financial institutions like SBP and FBR.
  (4) Answers are synthetic and unverified; the compliance assistant relies exclusively on official corpus documents.

#### Pakistan Job Market Dataset (Rozee.pk) 2024

- **Status:** REFERENCE ONLY
- **Reason:** Supplementary reference for contemporary Pakistani job listings, salary bands, and active hiring windows.
- **Counts:** 1,034 usable rows, 12 columns (Gender and Age excluded); Apply Before 2024-12-11 to 2025-03-14.
- **Licence as stated:** Apache 2.0 (Kaggle)
- **Requirement served:** R2 matching and job board (supplementary modern reference)
- **Tech filter:** Strict tech title share at least 8.41%.
- **Limitations:** Contains no job description text; small sample size (1,034 rows); gender and age columns excluded.
- **Description:**
  (1) Scraped job postings from Rozee.pk published on Kaggle by Syeda Zainish Fatima and Syed Wajdan Zeerak under Apache 2.0.
  (2) Used for requirement R2 matching and job board as a supplementary reference for contemporary Pakistani job listings.
  (3) Chosen for its recent 2024-2025 collection timeframe and explicit Pakistani city locations.
  (4) Lacks full job description text and contains non-merit fields (gender, age) that are strictly excluded.

#### linkedin-fake-profiles-gpt4turbo-gulati (Gulati et al.)

- **Status:** REFERENCE ONLY
- **Reason:** Companion data of the paper we cite on LLM-generated fake profiles; used only to understand how GPT-4 Turbo profiles differ from legitimate ones.
- **Counts (from the repository README, not yet profiled locally):** `cleaned_profiles.csv` 3,600 profiles (1,800 legitimate, 600 manually created fake, 1,200 GPT-3.5 generated); `generated_profiles_NEW.csv` 600 GPT-4 Turbo profiles. The README lists no columns and no labels for the second file. Local row and column counts to be added after profiling.
- **Licence as stated:** Not stated (repository README has no licence and no data-use terms)
- **Requirement served:** R4 readiness proxies (profile verification structure reference)
- **Tech filter:** None applied
- **Limitations:** No licence; the README does not say whether the legitimate profiles are real people's data or how they were anonymised, so treat all rows as possibly personal and never read or store individual profile text; no Pakistani profiles stated; `cleaned_profiles.csv` has the same size and label split as the LinkedIn-Dataset (Ayoobi et al.) and may overlap it (not checked); GPT-4 Turbo profiles come from few-shot prompts modelled on two legitimate examples; aggregate structure reference only.
- **Description:**
  (1) Data released with "Weak Links in LinkedIn: Enhancing Fake Profile Detection in the Age of LLMs" by Gulati, Kumar, Agarwal and Sharma (repository apoorva106/linkedin_fake_profile_detection on GitHub). Published in Social Networks Analysis and Mining, ASONAM 2025, edited by An, Cuzzocrea and Hu, Lecture Notes in Computer Science vol. 16323, Springer, Cham, 2026, DOI 10.1007/978-3-032-13821-7_31. The author order above is the Springer order.
  (2) Used for requirement R4 readiness proxies and profile verification as an aggregate structure reference only.
  (3) Chosen because it is the only public set that adds GPT-4 Turbo generated profiles to the legitimate, fake and GPT-3.5 groups.
  (4) No licence is stated, personal-data status of the legitimate profiles is unknown, and it may overlap the LinkedIn-Dataset above.

---

### DROPPED

#### hafiz-hassaan-saeed Parallel Urdu-Roman Urdu Corpus

- **Status:** DROPPED
- **Reason:** 18.0% toxic content rate, high profanity, unvetted web-scraped social text, no author documentation.
- **Counts:** 72,771 rows.
- **Licence as stated:** Unstated / empty card metadata
- **Requirement served:** None (dropped from R5)
- **Tech filter:** None
- **Limitations:** High toxicity and vulgarity make it unacceptable for platform language representation.
- **Description:**
  (1) Parallel Urdu and Roman Urdu text collection uploaded to Hugging Face by Hafiz Hassaan Saeed.
  (2) Dropped from project requirements and evaluated as unfit for platform language representations.
  (3) Evaluated as a potential parallel text source before finding Roman-Urdu-Parl split.
  (4) Suffers from an 18.0% toxic content rate, high profanity, and an empty dataset card.

#### Khubaib01 RUEmoCorp

- **Status:** DROPPED
- **Reason:** Has labels; reason = no emotion feature in the project, and some person names remain in rows.
- **Counts:** 28,000 annotated plus 134,053 model-labelled (Hub lists 162,055 rows across both subsets).
- **Licence as stated:** Licence shown as CC BY 4.0 in metadata and Apache 2.0 in text.
- **Requirement served:** None (dropped)
- **Tech filter:** None
- **Limitations:** No emotion feature in the project, and some person names remain in rows.
- **Description:**
  (1) Roman Urdu emotion corpus uploaded to Hugging Face by Khubaib01 (28,000 annotated plus 134,053 model-labelled).
  (2) Dropped from project requirements as the project contains no emotion feature.
  (3) Screened as a potential resource for emotional tone analysis.
  (4) Has labels, but no emotion feature in the project, and some person names remain in rows.

#### Inferencelab RomanUrdu-NLP-Sentiment-Corpus

- **Status:** DROPPED
- **Reason:** Has labels; reason = no sentiment feature in the project, and some person names remain in rows.
- **Counts:** 134,052 rows.
- **Licence as stated:** Unstated (Hugging Face)
- **Requirement served:** None (dropped)
- **Tech filter:** None
- **Limitations:** No sentiment feature in the project, and some person names remain in rows.
- **Description:**
  (1) Roman Urdu social media dataset uploaded to Hugging Face by InferenceLab containing 134,052 rows.
  (2) Dropped from project requirements as the project contains no sentiment feature.
  (3) Screened as a candidate for understanding Roman Urdu sentiment in community reviews.
  (4) Has labels, but no sentiment feature in the project, and some person names remain in rows.

#### abdullaharoon/Urdu-Multi-Domain-Benchmark

- **Status:** DROPPED
- **Reason:** 26 sub-datasets with conflicting individual licences; four domains require rebuild scripts; offensive content present; cite the paper only.
- **Counts:** 130,872 rows.
- **Licence as stated:** Per-domain licences (each domain keeps its source licence); the authors' own contributions are CC BY-NC 4.0 per Zenodo; doi 10.5281/zenodo.23053495
- **Requirement served:** None (dropped; cite paper only)
- **Tech filter:** None
- **Limitations:** Fragmented licensing, rebuild requirements, and offensive content across uncurated domains.
- **Description:**
  (1) Multi-domain Urdu benchmark published on Hugging Face and Zenodo by Muhammad Abdullah Haroon and Maryam Bashir (FAST-NUCES Lahore), version 1.1, September 2026.
  (2) Dropped from project requirements; cited strictly as academic background literature.
  (3) Evaluated as a potential multi-domain evaluation benchmark for Urdu understanding.
  (4) Complex multi-licence fragmentation, executable rebuild scripts, and offensive text instances.

---

### EXCLUDED EARLIER

#### Resume-Job Matching (HSE hackathon)

- **Status:** EXCLUDED EARLIER
- **Reason:** Russian-language text; heavy domain and geographical mismatch with Pakistani startup ecosystem.
- **Counts:** 150,493 pairs (65,714 resumes, 43,756 vacancies); 86.1% rejected, 13.9% invited.
- **Licence as stated:** Not stated (Kaggle)
- **Requirement served:** None (excluded)
- **Tech filter:** None
- **Limitations:** Non-English, non-Urdu (Russian language only) with geographic mismatch.
- **Description:**
  (1) Russian resume-vacancy invitation dataset from an HSE hackathon uploaded to Kaggle by Daria Shataeva.
  (2) Excluded earlier from all requirements due to complete language and geographic divergence.
  (3) Initially inspected as a large-scale public baseline of resume-to-job pairing decisions.
  (4) Written entirely in Russian with 86.1% rejection skew and severe domain mismatch.

#### Resume Dataset PDF

- **Status:** EXCLUDED EARLIER
- **Reason:** 0 of 30 sampled files had text.
- **Counts:** 8,905 PDF files (0 of 30 sampled had text).
- **Licence as stated:** Not stated (Kaggle)
- **Requirement served:** None (excluded)
- **Tech filter:** None
- **Limitations:** 0 of 30 sampled files had text; image-only scans with no text layer.
- **Description:**
  (1) Collection of 8,905 PDF resume files uploaded to Kaggle by Hadi KP.
  (2) Excluded earlier from R1 resume optimizer testing due to lack of extractable text.
  (3) Profiled as potential raw PDF inputs for resume parsing and text extraction testing.
  (4) 0 of 30 sampled files had text; image-only scans with no text layer.

#### Maaz Urdu to Roman Urdu

- **Status:** EXCLUDED EARLIER
- **Reason:** No licence listed, partly AI-generated, skipped by the team.
- **Counts:** 4,860 pairs.
- **Licence as stated:** No licence listed.
- **Requirement served:** None (excluded)
- **Tech filter:** None
- **Limitations:** No licence listed, partly AI-generated, skipped by the team.
- **Description:**
  (1) Urdu to Roman Urdu translation dataset of 4,860 pairs uploaded to Hugging Face by user Maaz-x14.
  (2) Excluded earlier from multilingual language representation requirements.
  (3) Evaluated briefly as a parallel transliteration alternative before Roman-Urdu-Parl split.
  (4) No licence listed, partly AI-generated, skipped by the team.

#### Rankistan and awesome-pakistani

- **Status:** EXCLUDED EARLIER
- **Reason:** Named personal profiles and GitHub-versus-LinkedIn source leakage.
- **Counts:** Rankistan: leaderboard capped at 1,000 (about 34,854 candidate accounts searched on 2026-10-13 per its README); awesome-pakistani: 58 public profiles (51 developers, 6 organisations, 1 community; last updated 2026-08-06).
- **Licence as stated:** Rankistan: MIT (code only); awesome-pakistani: MIT.
- **Requirement served:** None (excluded)
- **Tech filter:** None
- **Limitations:** Named personal profiles and GitHub-versus-LinkedIn source leakage.
- **Description:**
  (1) GitHub developer profile lists: Rankistan (user sudo-ali-dev, MIT code only) and awesome-pakistani (user usman2x, MIT).
  (2) Excluded earlier from candidate profile indexing to prevent unconsented personal data exposure.
  (3) Explored as candidate sources for Pakistani developer skills and profile benchmarking.
  (4) Named personal profiles and GitHub-versus-LinkedIn source leakage.

#### Pakistani Startups Hub

- **Status:** EXCLUDED EARLIER
- **Reason:** Self-described demo build with composite quotes.
- **Counts:** Header counts conflict (2,220 companies and 218 investors versus 100 and 15 shown).
- **Licence as stated:** No reuse terms seen.
- **Requirement served:** None (excluded)
- **Tech filter:** None
- **Limitations:** Self-described demo build with composite quotes; header counts conflict (2,220 companies and 218 investors versus 100 and 15 shown).
- **Description:**
  (1) Directory listing of Pakistani startups compiled as a demonstration portal.
  (2) Excluded earlier from R3 startup discovery due to synthetic placeholder content.
  (3) Examined as a potential supplementary directory of local Pakistani startups.
  (4) Self-described demo build with composite quotes; header counts conflict (2,220 companies and 218 investors versus 100 and 15 shown).

#### ERUPD (arXiv 2412.17562)

- **Status:** EXCLUDED EARLIER
- **Reason:** 75,146 sentence pairs per the paper; no data release or licence seen.
- **Counts:** 75,146 sentence pairs per the paper.
- **Licence as stated:** No data release or licence seen.
- **Requirement served:** None (excluded; do not cite for data)
- **Tech filter:** None
- **Limitations:** 75,146 sentence pairs per the paper; no data release or licence seen; unverified participant consent (the abstract says part of the data comes from personal messaging groups).
- **Description:**
  (1) English-Roman Urdu translation dataset (75,146 pairs per paper) from arXiv preprint 2412.17562 by Furqan, Khaja and Habeeb (Hyderabad, India).
  (2) Excluded from project data pipelines because no data release or licence was seen.
  (3) Reviewed in literature for state-of-the-art Roman Urdu translation architectures.
  (4) 75,146 sentence pairs per the paper; no data release or licence seen; unverified participant consent.

#### 2026-12-04: Synthetic Startup and Candidate Matching Pairs (Finalized Offline Study Dataset)

- **Status:** GENERATED AND LABELED OFFLINE (synthetic study only; not connected to live matching).
- **Counts:** 200 synthetic startups, 140 candidates, 8,128 total pairs (2,265 pairs graded 0 by hard rule for closed or unverified candidates; 5,863 eligible pairs graded 0 to 3 by `gemini-3.1-flash-lite` under rubric `v2` with pre-computed facts in the prompt and cosine/factor scores hidden).
- **Second labeler sample:** `gemini-3.5-flash-lite` labeled 1,560 pairs. Agreement: overall kappa 0.804, mentor 0.858, investor 0.831, talent 0.650, within-one 0.999. Gate (kappa 0.6, within-one 0.9) passed.
- **Label grade distribution (all 8,128 pairs):** 0 = 5731, 1 = 1856, 2 = 472, 3 = 69.
- **Model and evaluation summary:** `HistGradientBoostingRegressor` (default settings, no hyperparameter tuning; chosen over Ridge on validation NDCG@5; LightGBM skipped). Evaluation skips groups with no relevant item and uses eligible pairs only (earlier numbers such as NDCG@5 0.758 must not be used). Grouped 5-fold CV (200 startups, 507 eligible groups): NDCG@5 `hist_gb` 0.958 (95 percent CI 0.950 to 0.965) vs `live_score` 0.859 (+0.099, CI 0.085 to 0.113) and `cosine_only` 0.865 (+0.093, CI 0.080 to 0.107); random 0.409. NDCG@3: 0.953 vs 0.876 live (+0.078, CI 0.062 to 0.094) and 0.861 cosine (+0.092, CI 0.074 to 0.112); random 0.344. Hold-out test (30 startups, 75 eligible groups, 861 pairs, 7 grade 3 pairs): NDCG@5 `hist_gb` 0.952 vs `live_score` 0.830 (+0.122, CI 0.083 to 0.167), `cosine_only` 0.848, no-factors ablation 0.827, `random` 0.433. CV MRR at grade >= 2: 0.958 vs 0.914 live (talent 0.864 vs 0.575; mentors and investors about equal; no paired MRR test). Validation permutation importance: `skill_overlap`, `sector_fit`, `availability_fit`, `stage_fit`, `salary_fit` are top; `cosine_similarity` is low.
- **Caveats and pending check:** Labels are model-made and checked only between two Gemini models of the same family, with no human labels yet. Because the rubric uses the same facts as the features, results measure agreement with the rubric rather than real user preference. Talent agreement is weakest (kappa 0.650). Free-tier Gemini quota (~500 requests per day per model) slowed labeling; the labeler resumed safely after quota resets. Planned, not done: blind human check where Ali, Shahzeb, and Taha each label about 40 pairs from the held-out test split without seeing model labels, then compute kappa against model labels and NDCG against human labels.
