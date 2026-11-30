# Batch 2 plan: authentication and verification

**Status:** Complete for the backend scope on branch `batch2`.

## Scope

Implement task items 10 to 12 and 14 from the backend batch brief. Document the permitted cut for item 13:

1. Email password reset with single-use, hashed, 30-minute tokens and generic responses.
2. Google and GitHub OAuth sign-in using the existing code and consent request fields.
3. Replace the fake LinkedIn provider in application runtime with the real LinkedIn OpenID Connect flow. Keep fake providers available only through test injection.
4. Keep contact information hidden until mutual match acceptance. Do not expose OAuth tokens, reset tokens, passwords, or secrets. A verification score is an authored review signal, never a success probability.
5. Keep the SECP lookup manual. Make the pending review and admin decision path usable without scraping SECP or claiming an automated legal determination.
6. Cut GitHub activity metadata from this batch. Record that FR-13's repository count, commit recency, and language mix are not yet wired into the re-ranker, in `DECISIONS.md` and `pending-report-changes.md`. Keep the current optional GitHub URL and its existing signal behavior unchanged.

Work is limited to `backend/`, `docs/`, and `scripts/`. Do not read or edit `.env`, and do not edit `frontend/`, `rag/`, `ml/`, or `.claude/`. No dependency changes are proposed. `httpx`, SQLAlchemy, Alembic, FastAPI, and Python standard-library email support are already present.

## Confirmed current state

- `POST /api/v1/auth/linkedin/{role}` is implemented in `backend/app/main.py`, but only the fake provider is available. Its request is `{authorization_code, consent_accepted}` and response is `AuthSessionResponse`; it currently rejects an existing account email rather than linking by verified email. The handler is not rate limited.
- `OAuthIdentity` already has unique constraints on `(provider, provider_subject)` and `(user_id, provider)`. Provider access tokens are not stored.
- There are no password reset routes or reset-token model. JWT revocation already uses `User.token_version`. Existing SMTP configuration from Batch 1 can be reused, with a reset-page URL added.
- `POST /api/v1/verification/me` records a GitHub URL, but `score_profile_verification` scores only whether a URL is present. `EcosystemProfile` and verification signal JSON can hold the existing score evidence without a new activity table.
- `ManualSecpChecker` always returns `pending_manual_review` and `0.5`. The existing admin queue and final decision route exist, but the signal snapshot currently stores only the words `submitted`, and a high aggregate score may auto-verify a profile before it reaches the queue.
- FR-13 names public repository count, commit recency, and language mix as talent matching inputs. The report describes SECP cross-check as pass/fail and human review for ambiguous profiles (Sections 13.8 and 13.8 evaluation). These requirements constrain the implementation and are called out below where the current code differs.

## Proposed delivery slices

### Slice 2A: Password reset

Add `PasswordResetToken` with a foreign key to `users`, SHA-256 token hash, `created_at`, `expires_at`, and `used_at`. The Batch 2 migration is `0021`, based on the corrected contact-message revision `0020`. Only the raw random token is sent to the user's email; only its hash is stored. A later request invalidates the prior unused reset token for that account. The existing scheduled cleanup task removes expired reset and OAuth-state rows.

Use existing SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, optional paired username/password, STARTTLS and timeout) and add `PASSWORD_RESET_URL`, the frontend page that receives the token. Do not add a package.

### Slice 2B: OAuth state and providers

Add a short-lived `OAuthLoginState` record with provider, SHA-256 state hash, expiry, used timestamp, and creation timestamp. The random state value is returned once and consumed once. Include both new tables in migration `0021_password_reset_and_oauth_state`.

Add `GET /api/v1/auth/{provider}/state` for `google`, `github`, and `linkedin`. Existing provider login bodies remain unchanged. Real provider login requests send the returned state in the `X-OAuth-State` header, so the JSON request shape remains unchanged. The client must keep the state in the browser session, compare it with the callback's state before sending the authorization code, and return it in the header. The API-side state record must also match the provider, remain unused, and be unexpired.

Use a shared provider interface in `backend/app/services/oauth.py` and concrete provider implementations using existing `httpx`. Exchange authorization codes over HTTPS, call provider identity endpoints with bounded timeouts, require an email explicitly marked verified, and never persist access or refresh tokens. GitHub requests only `read:user` and `user:email`. Google requests only `openid`, `profile`, and `email`. LinkedIn uses its current OpenID Connect product and the `openid`, `profile`, and `email` scopes.

For a new verified email, create the requested public role and an `OAuthIdentity`. If the verified email matches an existing active account with the same role, attach the identity and return its session. Never link an admin account or an account with a different role through a public role path. Existing provider identity reuse returns a session for its linked account. Keep the existing LinkedIn route's path, JSON request fields, status behavior for new/existing identities, and response body shape. Real provider operation requires an unexpired, unused state; fake providers are injected in tests only.

### Slice 2C: SECP reviewer path and GitHub activity cut

Do not add GitHub API calls or metrics in this batch. Adding values only to `VerificationSignal.input_snapshot` would not make them matching features, while using the API at verification time would leave stale matching evidence and change ranking behavior without an agreed scoring rule. Keep the current optional URL field and current verification signal behavior for compatibility. Record the cut and the difference from FR-13 in `DECISIONS.md` and `pending-report-changes.md` if this plan is approved. No new dependency or GitHub API credential is needed for this cut.

For non-talent profiles, keep the existing SECP manual checker. When it returns `pending_manual_review`, force the overall case into `pending_review`. Keep the verification response shape unchanged. Replace the current placeholder snapshot values with the actual submitted entity name and registration number, which are already available to this submission and are returned only within the admin-only review queue. The admin uses the existing `GET /api/v1/admin/verification/review-queue` and `POST /api/v1/admin/verification/{verification_id}/decision` routes. No new SECP decision route or automated SECP lookup is proposed. Document this review sequence for admins.

## Contracts

All authentication inputs use `hide_input_in_errors`. Rate-limited routes use the existing limiter and return the existing sanitized `429` error shape. Provider failures return sanitized errors and never include a provider response, authorization code, access token, or secret.

| Method and path | Auth | Request | Response | Main errors |
|---|---|---|---|---|
| `GET /api/v1/auth/{provider}/state` | Public; provider is `google`, `github`, or `linkedin` | No body. Provider path parameter. | `200 {"state":"<opaque>","expires_at":"<ISO-8601>"}`. State expires after 10 minutes and is single use. | `422` unsupported provider; `429` rate limit; `503` provider not configured. |
| `POST /api/v1/auth/forgot-password` | Public, rate limited | `{ "email": "user@example.com" }` | Always `202 {"message":"If an account exists, reset instructions will be sent."}` for configured SMTP, whether or not an active account exists. | `422` invalid email; `429` rate limit; `503` reset email configuration unavailable, returned before account lookup. SMTP delivery failure after lookup keeps the same `202` response and logs only sanitized failure metadata. |
| `POST /api/v1/auth/reset-password` | Public, rate limited | `{ "token": "<raw-reset-token>", "new_password": "..." }`; password 8 to 128 characters. | `204 No Content`. | `400` invalid, expired, or already-used token with one generic message; `422` invalid fields; `429` rate limit. |
| `POST /api/v1/auth/google/{role}` | Public, rate limited; public roles only | Existing provider request `{ "authorization_code": "...", "consent_accepted": true }`; required `X-OAuth-State` header. | `201 AuthSessionResponse` for a new account; `200 AuthSessionResponse` for linked or reused account. | `400` consent not accepted; `401` invalid code or email not verified; `409` email belongs to another role, admin, or conflicting identity; `422` invalid role/body; `429`; `503` missing configuration or provider unavailable. |
| `POST /api/v1/auth/github/{role}` | Public, rate limited; public roles only | Same provider request and header as Google. | Same `AuthSessionResponse` and status behavior as Google. | Same status categories as Google. |
| `POST /api/v1/auth/linkedin/{role}` | Public, rate limited; public roles only | Existing `{ "authorization_code": "...", "consent_accepted": true }`; required `X-OAuth-State` header in real mode. | Existing `AuthSessionResponse`; `201` new account, `200` existing linked identity. | Existing route error shapes retained where applicable, plus `401` unverified email, `409` unsafe account link, `429`, and `503` provider configuration/outage. |
| `POST /api/v1/verification/me` | Existing mentor, investor, and talent roles with current consent checks | Existing `ProfileVerificationWrite`; no request shape change. | Existing `ProfileVerificationRead`; no response shape change. GitHub scoring remains unchanged due to the documented FR-13 cut. | Existing errors and response behavior retained. |
| `GET /api/v1/admin/verification/review-queue` | Admin only | Existing query contract, unchanged. | Existing queue item shape, unchanged. `secp_cross_check.input_snapshot.entity_name` and `.registration_number` carry the submitted values rather than placeholders. | Existing `401`/`403` behavior, unchanged. |
| `POST /api/v1/admin/verification/{verification_id}/decision` | Admin only | Existing `{ "decision": "approve"|"reject", "reason": "..." }`, unchanged. | Existing `ProfileVerificationRead`, unchanged. | Existing `401`, `403`, `404`, `409`, and `422`, unchanged. |

## Files

### Add

- `backend/app/routes/password_reset.py` or equivalent dedicated router for the two reset paths.
- `backend/app/routes/oauth.py` or a small shared route module for OAuth state, Google, and GitHub. Move the existing LinkedIn route only if its wire contract remains identical.
- Provider modules for Google, GitHub, and LinkedIn implementing the shared OAuth profile contract.
- Alembic migration `0021_password_reset_and_oauth_state.py` adding `password_reset_tokens` and `oauth_login_states`.
- Route and service tests under `backend/tests/`.

### Change

- `backend/app/main.py` to register routers or delegate existing LinkedIn handler without changing its JSON contract.
- `backend/app/config.py` for provider and reset URL settings with secret values typed as `SecretStr`.
- `backend/app/models.py` for the two token/state tables, with cascade, unique hash, and expiry indexes.
- `backend/app/services/oauth.py` to use the provider interface and test-only fake injection.
- `backend/app/services/profile_verification.py` and `backend/app/routes/verification.py` for manual SECP escalation. GitHub activity code is cut from this batch.
- `backend/app/tasks.py` for expiry cleanup of reset and OAuth state rows.
- `backend/tests/` existing auth, verification, and migration tests; `backend/TESTS.md`; `backend/openapi.json`; `backend/README.md`; `.env.example`; `docs/backend-api-additions.md`; `docs/build-log.md`.
- Add `docs/DECISIONS.md` and a `docs/pending-report-changes.md` row for the approved GitHub activity cut, because the report says those features feed the re-ranker. Also record any other approved behavior that differs from the report.

## Environment variables

All new environment entries are names/placeholders only in `.env.example`. Never open or modify `.env`.

| Name | Use |
|---|---|
| `PASSWORD_RESET_URL` | Frontend reset page; the backend appends the one-time token as a URL parameter. |
| `GOOGLE_OAUTH_CLIENT_ID` | Google web OAuth client ID. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google confidential client secret. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Exact callback URI registered with Google and used in token exchange. |
| `GITHUB_OAUTH_CLIENT_ID` | GitHub OAuth app client ID. |
| `GITHUB_OAUTH_CLIENT_SECRET` | GitHub OAuth app secret. |
| `GITHUB_OAUTH_REDIRECT_URI` | Exact callback URI registered with GitHub and used in token exchange. |
| `LINKEDIN_OAUTH_CLIENT_ID` | LinkedIn OIDC client ID. |
| `LINKEDIN_OAUTH_CLIENT_SECRET` | LinkedIn OIDC client secret. |
| `LINKEDIN_OAUTH_REDIRECT_URI` | Exact callback URI registered with LinkedIn and used in token exchange. |
| Existing `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `SMTP_TIMEOUT_SECONDS` | Password reset email delivery. Missing required settings disable reset delivery safely and return the same generic `503` before account lookup. |

Provider URLs, scopes, request timeouts, GitHub page sizes, OAuth state lifetime (10 minutes), reset lifetime (30 minutes), and rate limits are fixed in code and documented. No provider tokens are persisted.

## Tests and acceptance checks

### Password reset

- Request for existing and nonexistent email returns identical status and body; unknown, inactive, and OAuth-only users do not reveal account existence.
- Verify stored token is a hash, expires at 30 minutes, is single use, and a new request invalidates the previous token.
- Expired/used/unknown token all return the same `400`; success rehashes the password and increments `token_version`; old JWT is rejected and new password logs in.
- SMTP success/failure, missing config, sanitized logs, invalid email/password, and `429` rate limit.

### OAuth state and providers

- State is provider-bound, expires, is single-use, and cannot be replayed across provider paths.
- Mock HTTPX at the provider boundary. Test successful code exchange and identity parsing for all three providers; no live provider call in pytest.
- Test verified email requirement, missing LinkedIn email claim, GitHub verified-primary email selection, invalid code, provider timeout, sanitized provider failure, and no access token persistence.
- Test new account, same-role verified-email linking, identity reuse, existing identity to another subject, role mismatch, admin link prevention, disabled account, consent false, and `token_version` behavior.
- Keep existing fake LinkedIn test with dependency injection; ensure the production configuration cannot select the fake provider.
- Assert all OAuth routes are rate limited and existing LinkedIn JSON response fields/status behavior remain covered.

### GitHub activity cut and SECP verification

- Test that the existing talent GitHub profile field and verification signal behavior stay unchanged in this batch.
- Record the FR-13 activity metadata cut in `DECISIONS.md` and `pending-report-changes.md`; do not claim repository count, commit recency, or language mix feed the current matcher.
- Verify submitted SECP entity and registration number are visible only in the admin queue, pending manual SECP status is escalated regardless of aggregate score, and existing admin approve/reject produces one final `VerificationDecision` without changing its route contract.
- Migration tests build from empty SQLite, upgrade existing rows, and downgrade cleanly. Run focused tests and then the full backend suite; export OpenAPI and verify added routes.

## Risks and cuts

- **OAuth state integration:** The existing LinkedIn JSON body contains no state. The proposed `GET .../state` plus `X-OAuth-State` header protects the unchanged JSON body, but the frontend must preserve and return that value. Batch 2 remains backend-only, so production provider activation must wait for a frontend callback to use it.
- **Verified email linking:** Provider-specific verified-email claims differ. Reject login/link when the provider does not return a verified email; do not use a provider display name or unverified address as identity proof.
- **Google email authority:** Google documents cases where `email_verified` alone is not proof that Google currently controls a third-party mailbox. Same-email linking therefore also requires an authoritative Gmail address or a verified Workspace `hd` claim. A verified third-party Google email may create a new account but cannot link an existing one.
- **FR-13 cut:** Repository count, commit recency, and language mix remain absent from matching. The report change must be explicit; a later implementation needs a separate plan for persistence, freshness, and matching evaluation.
- **SECP review volume:** Because the current checker always returns pending manual review, forcing it to queue will send every mentor/investor verification to a person. This is safe and makes the stub honest, but it reduces immediate auto-verification until a real, approved cross-check exists.
- No scraping, no code-content inspection, no automated SECP conclusion, no frontend changes, no package install, and no change to existing route JSON shapes.

## Implementation decisions

1. Use migration `0021_password_reset_and_oauth_state` after the repaired contact-message revision `0020`.
2. Use `GET /auth/{provider}/state` and the `X-OAuth-State` header, leaving existing JSON request bodies unchanged.
3. Link an existing same-role account only with a verified email that the provider is authoritative for; reject admin and cross-role links.
4. Record the GitHub activity cut. A future implementation needs a separate matching-data and evaluation plan.
5. Force cases awaiting manual SECP review into the existing admin queue, even when the weighted score would otherwise auto-verify.
6. Keep the reset-page URL and provider callback URIs as deployment configuration. The frontend callback flow remains outside this backend batch.

## Primary provider documentation

- Google OAuth web server flow, state, and token exchange: [Google for Developers](https://developers.google.com/identity/protocols/oauth2/web-server).
- Google email verification limits for account linking: [Google backend authentication guidance](https://developers.google.com/identity/sign-in/web/backend-auth).
- GitHub OAuth app code flow: [GitHub Docs](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).
- GitHub verified email lookup: [GitHub REST API, emails](https://docs.github.com/en/rest/users/emails).
- GitHub public profile/repository metadata: [GitHub REST API, users](https://docs.github.com/en/rest/users/users), [repositories](https://docs.github.com/en/rest/repos/repos).
- LinkedIn sign-in using OIDC, userinfo and optional `email_verified`: [Microsoft Learn for LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2).
