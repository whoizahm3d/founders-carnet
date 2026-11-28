# Second labeler notes

Second labels: second_labels_gemini.csv (model: gemini-2.5-pro, reported as labeled blind to the first labels).
First labels: drafted by Claude (Sonnet 5.5) and verified by the team against the cited chunk text before they were finalized. The second labels from gemini-2.5-pro were also checked by the team against the source text before being accepted.

Agreement on the 12 answered rows (6 dev, 6 test): 10 rows fully agree, 21 of 24 labels agree.

Disagreements:
- q003 citation_correct: first labeler said false, second said true. The cited chunk is the correct table; the answer misread the column, which unsupported_claim already records. Adjudicated to true in test/e2e.csv.
- q010 citation_correct and unsupported_claim: disputed. The cited s.154A chunk is relevant, but the question is out of scope in the gold set because the corpus does not support a claim about current exemption. The first labels are kept and the row is reported as a disputed scope failure.
