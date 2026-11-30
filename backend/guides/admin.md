# Administrator guide

Review verification and appeal evidence before recording a decision. Add a concise reason that explains the outcome. Keep decisions factual and avoid including passwords, private credentials, or unrelated personal information in notes.

## Manual SECP review

For mentor and investor cases, the SECP checker is manual. A high aggregate score does not verify the profile while this check is pending. Open `GET /api/v1/admin/verification/review-queue` and inspect the `secp_cross_check` signal's `input_snapshot` for the submitted entity name and registration number. Compare those details with official SECP records yourself; the system does not look them up or make a legal determination.

When the evidence is sufficient, record the final outcome through `POST /api/v1/admin/verification/{verification_id}/decision` with `{ "decision": "approve"|"reject", "reason": "..." }`. Include the facts checked and the basis for the decision. The decision is final. Treat the verification score as an authored review signal, not as a probability of success or legitimacy.
