# Batch 3 performance evidence

Date: 2026-11-29. Environment: local backend test suite. No external API calls were made.

| Requirement | Result | Interpretation |
| --- | --- | --- |
| NFR-1, 50 concurrent users | Not measured against the API | `backend/scripts/load_test.py` is ready for a local API run with 50 distinct user tokens. A valid measurement requires the disposable seeded PostgreSQL setup described in `backend/README.md`. |
| NFR-2, five generation slots | 50 synthetic calls completed; peak active calls was 5 of 5 | Verified by `test_generation_queue_caps_fifty_concurrent_calls_at_five_slots`. This tests queue capacity and release, not Gemini latency. |
| NFR-2, approximately 8 second LLM response | Not measured | No live Gemini calls were made, so provider latency and queue wait under provider load remain unknown. |
| NFR-3, match query around 2 seconds on seeded data | Local seeded SQLite route test completed below the 2 second bound using a fake encoder | This verifies the API query and persisted demo embeddings, but it does not measure PostgreSQL, a full-size dataset, or real sentence-transformer latency. The API benchmark has not been run against seeded PostgreSQL. |

To complete NFR-1 and NFR-3 evidence, run the API and database from a disposable local environment, seed the demo cast, create 50 distinct authorized user tokens outside the repository, and invoke the command in `backend/README.md`. Save the JSON output here after checking that all responses are successful. The startup match endpoint may persist match records, so do not run it against a shared or production database.
