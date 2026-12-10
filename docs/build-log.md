# Build log

One entry per finished piece of work, newest first. This is what we use to write Chapter 6 and to see what was cut. Differences from the report do not live only here: they also go in `docs/DECISIONS.md` (with the reason) and `docs/pending-report-changes.md`.

## 2026-12-11: Session-aware compliance routing and detailed pitch answers

- **Feature and IDs:** Pitch practice and compliance grounding; FR-3, FR-8, NFR-2, NFR-12, NFR-13, NFR-19, NFR-20.
- **Built:** Replaced every-turn corpus retrieval with a local official-document topic check. Explicit SECP, PSEB, FBR, tax, registration, incorporation, eServices, annual-return, and related document questions use candidate retrieval and the existing citation/grounding checks in every pitch persona. Routine investor questions about traction, fundraising, product, pricing, and pitch structure bypass RAG and use the ordinary LLM path. Expanded the structured pitch-reply fields from 1,000/2,000 to 8,000 characters and instructed compliance generation to answer supported portions of multi-part questions while clearly marking unsupported portions.
- **Tested:** `pytest tests/test_pitch_routes.py tests/test_intelligence.py tests/test_compliance_assistant.py tests/test_llm_gateway.py -q` (90 passed); `ruff check app/feature_schemas.py app/routes/intelligence.py app/services/llm_gateway.py tests/test_pitch_routes.py`.
- **Cut or partial:** The local router intentionally does not infer an omitted subject from prior conversation; an explicit SECP/PSEB/FBR/registration/tax term is needed to invoke the corpus. The 8,000-character response envelope prevents malformed provider output from filling a transcript without imposing the former short-answer cap.
- **Differs from the report:** Yes. The report should describe session-aware corpus routing for pitch practice rather than retrieval before every pitch turn.

## 2026-12-10: Corpus-first pitch answers and fail-fast interactive model calls

- **Feature and IDs:** Pitch-practice questions and compliance grounding; FR-3, FR-8, NFR-2, NFR-12, NFR-13, NFR-19.
- **Built:** Changed pitch turns to search the entire approved compliance corpus before every answer, rather than using a small SECP/PSEB/FBR keyword list. A supported result is answered from retrieved passages with citations; a no-support result continues to the ordinary LLM prompt without irrelevant document context. Interactive pitch calls now make one provider attempt per explicit user send. A transient provider failure rotates the next explicit send to the next configured available model, instead of cascading through every model during the same request.
- **Tested:** Backend `pytest tests/test_pitch_routes.py tests/test_llm_gateway.py -q` (51 passed); `ruff check app/routes/intelligence.py app/services/llm_gateway.py tests/test_pitch_routes.py tests/test_llm_gateway.py`.
- **Cut or partial:** Model availability comes from Gemini's model-list API on first real AI use; the system does not send startup probe prompts or benchmark live model speed.
- **Differs from the report:** Yes. The report's generic gateway fallback description should state that interactive pitch calls fail fast and rotate only on a later manual retry.

## 2026-12-10: Reuse RAG encoder and reject incomplete pitch replies

- **Feature and IDs:** Pitch-practice responsiveness and grounded answers; FR-3, FR-8, NFR-2, NFR-12, NFR-13, NFR-19.
- **Built:** Reused the backend lifespan's warmed embedding encoder for the compliance service, so a first RAG question no longer loads the same weights twice. Set ordinary pitch generation to a 10-second cap and the grounded answer/validation calls to 20 seconds. Removed the automatic second LLM call that tried to repair `Could you tell me more about that?`; the route now returns a retryable error, preserves the founder message, and rotates the next manual send to the next available model.
- **Tested:** Backend `pytest tests/test_pitch_routes.py tests/test_llm_gateway.py tests/test_feature_ai.py tests/test_intelligence.py tests/test_compliance_assistant.py tests/test_compliance_api.py -q` (95 passed); Ruff on changed backend modules and tests.
- **Cut or partial:** No background model probes or automatic retry calls are made.
- **Differs from the report:** Yes. The report should state that interactive AI requests have a short timeout and require an explicit retry.

## 2026-12-10: Let grounded pitch questions reach validation

- **Feature and IDs:** Pitch-practice RAG routing; FR-3, FR-8, NFR-12, NFR-13, NFR-20.
- **Built:** Added a per-request retrieval-threshold override to the compliance service. Pitch sessions use `0.0` to retrieve candidate passages before the existing citation, date, numeric-claim, and grounding validation checks. This prevents the global dense refusal gate from discarding a document-covered question before hybrid retrieval can validate it. Added a warning-level, content-free pitch corpus outcome log.
- **Tested:** Focused compliance-assistant and pitch-route tests.
- **Cut or partial:** Unrelated questions can retrieve candidates, but cannot be shown as grounded answers unless the existing validation and citation checks pass; they continue to the normal LLM path on abstention.
- **Differs from the report:** No.

## 2026-12-10: Stabilize authentication and inactivity browser tests

- **Feature and IDs:** Authentication session handling and inactivity notice tests; FR-23, NFR-5.
- **Built:** Updated the expired-session and inactivity-timeout tests so their storage seeds run only on the initial dashboard navigation and cannot repopulate storage after redirecting to login. Reloaded the Remember-me test after clearing storage so its mounted auth provider is reset before its second case. Scoped the inactivity-toast assertion to the notifications region so it does not conflict with the loading spinner's status role.
- **Tested:** Focused Playwright authentication and session-safety tests.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-10: Grounded compliance answers in pitch practice

- **Feature and IDs:** Pitch-practice general questions and compliance-answer grounding; FR-3, FR-8, NFR-2, NFR-12, NFR-13, NFR-19.
- **Built:** Updated `backend/app/routes/intelligence.py` so pitch-session questions search the existing grounded compliance service before the normal LLM path. Supported answers are saved in the transcript with document title, section, issuing body, and effective date. If retrieval has no supporting passage, the route continues with the normal LLM answer path. Case-specific regulatory advice remains declined. The route now makes one explicit repair generation when a model returns only an unhelpful generic follow-up such as `Could you tell me more about that?`.
- **Tested:** Backend `pytest tests/test_pitch_routes.py` (8 passed); `pytest tests/test_intelligence.py tests/test_compliance_api.py tests/test_compliance_assistant.py` (40 passed); `ruff check app/routes/intelligence.py tests/test_pitch_routes.py`.
- **Cut or partial:** Citations are saved and rendered as transcript text; no pitch-turn schema or migration was added.
- **Differs from the report:** No.

## 2026-12-10: Pitch practice loads without model availability

- **Feature and IDs:** Pitch practice loading and turn retry behavior; FR-3, NFR-2, NFR-19.
- **Built:** Added the server-rendered `founder/pitch/layout.tsx` route opt-out for Next.js instant-navigation validation, because the existing dashboard session gate intentionally runs in the browser. Updated `founder/pitch/page.tsx` so loading or refreshing an active session only retrieves and displays its saved transcript; it no longer posts a saved founder turn and therefore cannot invoke the model before a user action. The explicit send and retry flows remain unchanged.
- **Tested:** `npx.cmd eslint src/app/(dashboard)/founder/pitch/page.tsx src/app/(dashboard)/founder/pitch/layout.tsx tests/ft-founder-pitch.spec.ts`; `npx.cmd tsc --noEmit`; `npx.cmd playwright test tests/ft-founder-pitch.spec.ts` (5 passed); `npm.cmd run build` (passed).
- **Cut or partial:** Backend answer-quality issue is not changed because the project instruction prohibits backend edits without an explicit exception.
- **Differs from the report:** No.

## 2026-12-06: Signed-in landing/register guard and session safety

- **Feature and IDs:** Signed-in landing role-switch dialog, `PublicNav` session-aware actions, 30-minute inactivity timeout with 60-second warning, `"Keep me signed in on this device"` checkbox, and backend token lifetime verification; FR-1, FR-17, FR-22, FR-23, NFR-4, NFR-5.
- **Built:**
  - `frontend/src/components/layout/PublicNav.tsx`, `frontend/src/app/page.tsx`, `frontend/src/app/(auth)/register/page.tsx`: Updated `PublicNav` to show `"Dashboard"` and `"Sign out"` when a session exists; added `?role=` preselection on `/register`; added an accessible role-switch `Dialog` on the landing page (`"You're signed in as <name> (<role label>). To join as <chosen role>, sign out first."` with `"Go to my dashboard"` and `"Sign out and continue"`, skipping when `user.role === chosenRole`).
  - `frontend/src/hooks/useInactivityTimeout.ts`, `frontend/src/components/layout/DashboardLayout.tsx`, `frontend/src/app/(auth)/login/page.tsx`: Added single `useInactivityTimeout` hook (30-minute idle + 60-second warning dialog `"You will be signed out soon"`, cross-tab `storage` sync via `carnet_last_activity`, `"Stay signed in"` / `"Sign out now"`, redirect to `/login?inactivity=1` with toast `"You were signed out after a period of inactivity."`), and updated `/login` checkbox label to `"Keep me signed in on this device"` (default unchecked -> `sessionStorage`, checked -> `localStorage`, consistent with OAuth callback via `authStorage`).
  - **Backend token lifetime & refresh verification:** Verified `backend/app/config.py` (`access_token_expire_minutes: int = 60 * 24`, 24 hours) and `backend/app/security.py` (`create_access_token` encodes `exp` and `ver` / `token_version`). There is no separate refresh-token endpoint; expired or invalidated tokens return `401` and redirect to `/login`. Left unchanged.
- **Tested:** Added `frontend/tests/ft-landing-signed-in.spec.ts` and `frontend/tests/ft-session-safety.spec.ts`. Not run per code-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Feedback row overlap, readiness improve card, and topic session scoring (batches 6 and 7)

- **Feature and IDs:** Non-overlapping feedback session rows, structured `"How to improve it"` readiness card, and topic session scoring (`Clarity`, `Specificity`, `Evidence`) with unscored founder-led Q&A; FR-2, FR-3, FR-23, NFR-4, NFR-6.
- **Built:**
  - `backend/app/feature_schemas.py`, `backend/app/routes/intelligence.py`, `backend/tests/test_intelligence.py`: Added `TopicScoreResult` (`clarity`, `specificity`, `evidence` 1 to 5 plus summary fields) for topic sessions with 3 or more founder answers, kept `AdvisorSummaryResult` unscored for Startup advisor and General Q&A sessions, added summary fallback without 503 on topic generation failures, kept `PitchTurnResult` unchanged, and added backend tests.
  - `frontend/src/types/founder.ts`, `frontend/src/app/(dashboard)/founder/feedback/page.tsx`, `PitchFeedback.module.css`, `founder/dashboard/page.tsx`: Rendered topic scores with `"Topic answer score, a practice guide, not a funding probability."`, rendered `"Not scored, founder-led Q&A"` and `"Practice coverage"` for advisor/Q&A sessions, updated `Recent pitch feedback` to show topic averages or `"Not scored"`, and fixed flex spacing (`gap: 12px`, `min-w-0`, `shrink-0 whitespace-nowrap`) in `Progress across sessions` and `Past sessions`.
  - `frontend/src/app/(dashboard)/founder/readiness/page.tsx`: Filled `"How to improve it"` with intro, 5 numbered steps, and 7-dimension `"What each lowest dimension usually needs"` list.
- **Tested:** Updated `ft-pitch-readiness-batch3.spec.ts` and added `ft-topic-scoring.spec.ts`. Not run per code-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Bug round 1 after live test (batch 5)

- **Feature and IDs:** Pitch chat header/composer width, topic-specific openers, non-scored advisor/topic summary feedback, feedback toggles and past sessions, dashboard alignment and `"Recommended matches"`, dark profile headers (single avatar) and sidebar guides, settings alignment/cards, unified readiness levels, landing example readiness card, and `/verify-email` hydration fix; FR-1, FR-2, FR-3, FR-6, FR-17, FR-22, FR-23, NFR-4, NFR-6.
- **Built:**
  - `backend/app/feature_schemas.py`, `backend/app/routes/intelligence.py`, `backend/tests/test_intelligence.py`: Added topic-specific opening messages (removing `"I am simulating a <topic>"`), `AdvisorSummaryResult` structured non-scored feedback summary (`key_takeaways`, `what_went_well`, `what_to_improve`, `next_steps`) for advisor/Q&A/topic sessions with `>= 3` answers, honest fallback (`"Answer at least 3 questions to get a full summary."`) for `< 3` answers, and updated/added backend tests.
  - `frontend/src/app/(dashboard)/founder/pitch/page.tsx`: Closed `chatHeader` so the header sits at the top and messages/starter prompts/composer span full card width.
  - `frontend/src/app/(dashboard)/founder/feedback/page.tsx` & `src/types/founder.ts`: Added collapsible `Session questions` and `Transcript` toggles, `"Session type:"` label for non-investor sessions, `AdvisorSummary` rendering, and `"Past sessions"` selector with `?session=<id>`.
  - `frontend/src/lib/readiness.ts`, `founder/readiness/page.tsx`, `founder/dashboard/page.tsx`, `LandingSections.tsx`: Unified `READINESS_LEVELS` (`Foundational`, `Emerging`, `Traction ready`, `Scale`, `Institutional`), split readiness guide into 5 equal-height cards, replaced `"7 Vectors Calibrated"` with `"7 dimensions scored"`, aligned `Next actions` and `Recent pitch feedback` cards, showed `"Not scored"` for unscored sessions, renamed matches heading to `"Recommended matches"` with `"How matches work"` side block when `< 3` matches, and added the dark `"Example readiness score"` card on the landing page.
  - `frontend/src/components/ui/ProfileHeroCard.tsx`, `ProfileSidebarGuides.tsx`, `founder/profile/page.tsx`, `talent/profile/page.tsx`, `mentor/profile/page.tsx`, `investor/profile/page.tsx`: Applied dark readiness-style single-avatar header (no upload button on profile pages) and right-column `Profile completeness`, `What others see`, and `Tips for a strong profile` cards.
  - `frontend/src/components/account/AccountSettings.tsx`: Equal-height top cards plus `"Sign-in method"` and `"Privacy and data"` cards.
  - `frontend/src/app/(auth)/verify-email/page.tsx`, `forgot-password/page.tsx`, `reset-password/page.tsx`: Added post-mount `mounted` gate so SSR and initial client render match without hydration errors.
- **Tested:** Added `frontend/tests/ft-bugfix-batch5.spec.ts` and updated `ft-profile-clean.spec.ts` and `ft-pitch-readiness-batch3.spec.ts`. Not run per code-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Profile photo upload, profile cleanup, dashboard guide, and landing restyle (batch 4)

- **Feature and IDs:** Profile photo upload (JPG, PNG, WebP up to 2 MB), profile header/layout cleanup, dashboard `PlatformGuideCard`, and landing rubric/sample-match layout; FR-1, FR-6, FR-17, FR-22, FR-23, NFR-4, NFR-6.
- **Built:**
  - `backend/alembic/versions/0028_user_photo_path.py`, `backend/app/models.py`, `backend/app/schemas.py`, `backend/app/config.py`, `backend/app/services/user_photo.py`, `backend/app/routes/accounts.py`, `docs/data_dictionary.md`: Added `users.photo_path`, `has_photo`/`photo_url` on `UserRead`, magic-byte validated `POST /api/v1/users/me/photo`, authenticated `GET /api/v1/users/me/photo`, and `DELETE /api/v1/users/me/photo`.
  - `backend/tests/test_user_photo.py`: Added tests for upload, get, replace, delete, unauthenticated access, wrong type/spoofed signature, and oversize limit.
  - `frontend/src/types/auth.ts`, `frontend/src/lib/auth.ts`, `frontend/src/components/ui/UserAvatar.tsx`, `ProfilePhotoControl.tsx`, `TopNav.tsx`, `MenuOverlay.tsx`, `AccountSettings.tsx`: Added in-memory object-URL avatar loading with initials fallback and upload/remove controls in settings and all 4 role profile pages.
  - `frontend/src/app/(dashboard)/founder/profile/page.tsx`, `talent/profile/page.tsx`, `mentor/profile/page.tsx`, `investor/profile/page.tsx`: Removed dummy `"Chief Executive"` / `"Verified Account"` text, moved profile summary to full width above the 2-column grid, used solid high-contrast status surfaces, and showed real status chips (`Not submitted`, `Under review`, `Approved`).
  - `frontend/src/components/ui/PlatformGuideCard.tsx` and role dashboards (`founder`, `talent`, `mentor`, `investor`): Added static honest platform guide and role-specific tips.
  - `frontend/src/components/landing/LandingSections.tsx`: Restyled `"1 to 5 rubric scale"` as a dark glass card and stretched the sample match card to match the right-column blocks.
- **Tested:** Added `frontend/tests/ft-profile-photo.spec.ts` and `frontend/tests/ft-profile-clean.spec.ts`. Not run per code-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Pitch practice, advisor behavior, session feedback, and readiness guide (batch 3)

- **Feature and IDs:** Pitch practice layout, session types, advisor concrete-action prompt and no-score rule, two-column session feedback, and structured readiness guide; FR-2, FR-3, FR-23, NFR-4, NFR-6.
- **Built:**
  - `backend/app/routes/intelligence.py`: Updated `_is_advisor_persona` and `_build_pitch_turn_system_instruction` so advisor/Q&A sessions instruct 2 to 4 concrete numbered next-step actions after 3 to 5 founder answers (with at most one short follow-up question), and skip rubric scoring on completion (`{"note": ...}` only, no `clarity`/`confidence`/`content` scores).
  - `backend/tests/test_intelligence.py`: Added tests for advisor concrete-action prompting after 3 answers, 20-turn limit, and no-score completion.
  - `frontend/src/app/(dashboard)/founder/pitch/page.tsx` & `PitchPractice.module.css`: Reordered layout with top-row `Rubric guidance` (wide, short) and `Session status` (narrower, taller) above full-width `Practice chat` at the bottom; added 12 session types with one-line descriptions, static `Tips for a strong answer`, `Key terms`, and `Common mistakes` blocks, collapsible `Session questions` toggle (`aria-expanded`, `aria-controls`, sequential `Q1`/`Q2`/`Q3`), and consistent `Question N of M` counters.
  - `frontend/src/app/(dashboard)/founder/feedback/page.tsx`: Fixed advisor feedback header (never `"Investor persona: Startup advisor"`), excluded rubric score bars for advisor sessions, added `"What went well"`, `"What to improve"`, and `"Suggested next steps"` in the right column, and numbered session questions sequentially (`Q1`, `Q2`, `Q3`).
  - `frontend/src/app/(dashboard)/founder/readiness/page.tsx`: Replaced the short explanation with a structured guide covering what the rubric measures, the 1 to 5 scale levels, stage expectations, how to read results by band, and how to improve, keeping `"A rubric guide, not a funding probability."`.
- **Tested:** Added `frontend/tests/ft-pitch-readiness-batch3.spec.ts`. Not run per code-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Global design and chrome batch

- **Feature and IDs:** Global navigation, footer, role display helper, toast notifications, `FormMessage` contrast, `ProfileCompletionCard` restyle, shared sectors list, copy/emoji cleanup, and projector readability; FR-1, FR-2, FR-3, FR-5, FR-6, FR-17, FR-22, FR-23, NFR-4, NFR-6.
- **Built:**
  - **Tokens & contrast (`frontend/src/app/globals.css`, `FormMessage.tsx`, `FormMessage.module.css`):** Added `--surface-footer`, `--surface-footer-border`, `.glass-footer`, `--surface-message-*`, `--color-message-text`, `--surface-toast`, and `--surface-toast-border` tokens. Updated `FormMessage` to solid high-contrast surfaces with dark text, 4px left accent border, and inline SVG icons.
  - **Shared helpers & Toast system:** Added `frontend/src/lib/roles.ts` (`getRoleDisplayLabel`), `frontend/src/lib/sectors.ts` (`SECTORS`, `PROFILE_SECTOR_OPTIONS`, `FILTER_SECTOR_OPTIONS`, `getSectorLabel`), `frontend/src/components/ui/Toast.tsx`, `Toast.module.css`, and `frontend/src/context/ToastContext.tsx` (`ToastProvider` mounted in `DashboardLayout.tsx` and `(auth)/layout.tsx`).
  - **Chrome, navigation, & footer (`PublicFooter.tsx`, `PublicNav.tsx`, `TopNav.tsx`, `MenuOverlay.tsx`, `PageHeader.tsx`):** Centered `PublicFooter` pill (`max-w-[720px]`) with `.glass-footer`; removed date/time chip from `PublicNav` and `TopNav`; removed `"STARTUP FOUNDER"` chip from `TopNav` (role label shown in `MenuOverlay` header, avatar title/aria-label, and `AccountSettings`); kept `Sign out` inside the pill with `hidden xl:flex` desktop nav and mobile `MenuOverlay` below `1280px`; removed `DossierStrip` and `"//"` labels across workspace screens.
  - **Dashboards, profiles, & feeds:** Restyled `ProfileCompletionCard.tsx` to dark glass matching `docs/design/taha-reference.jpeg`; replaced post-action success banners with `showToast` across `AccountSettings`, profiles, matches/requests feeds, `readiness`, `talent/resume`, and `talent/jobs`; removed HTML entity emojis (`&#9993;`, `&#128274;`) and `✓` from match cards; restricted `ticket_fit` factor tag to investor counterparties; replaced hard-coded `"High thesis alignment..."` template in `founder/dashboard/page.tsx` with factual match fields; moved pitch simulation disclaimer on `founder/pitch` to a muted `14px` caption at bottom of section; raised mono micro-labels from `11px` to `13px` in `MatchFeed.module.css`, `MatchRequestFeed.module.css`, `JobBoard.module.css`, `TalentMatches.module.css`, and `InvestorFounders.module.css`.
- **Tested:** Added `frontend/tests/ft-toast.spec.ts` and `frontend/tests/ft-global-chrome.spec.ts`. Not run per write-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-06: Hard verification gate, first-time OAuth code verification, provider audit, and 6-digit password reset

- **Feature and IDs:** Verify-first auth gate, OAuth first-time code verification, GitHub/LinkedIn provider audit, 6-digit password reset, `SlideSubmit` across auth forms, and visible SMTP error handling; FR-1, FR-17, FR-22, FR-23, NFR-4, NFR-5, NFR-8.
- **Built:**
  - **Hard verification gate & verify-first flow:** Removed the unverified banner from `DashboardLayout.tsx` and gated all dashboard routes to `/verify-email` when `!user.emailVerified` (admin and seeded demo accounts remain verified). Updated `login/page.tsx` to auto-request a fresh code and redirect unverified users to `/verify-email`, and to display `"Email verified. Sign in to continue."` when redirected from `/verify-email`. Email/password users clear their session and return to `/login` after verification; OAuth users go straight to `/${user.role}/dashboard`.
  - **OAuth first-time verification & provider audit:** Updated `backend/app/routes/oauth.py` so new or unverified OAuth accounts stay `email_verified_at=None` and receive a 6-digit verification code (returning verified or linked verified users skip the code). Updated `backend/app/services/oauth.py` to surface `"GitHub did not share a verified email. Make one public or use another sign-in method."` on unverified GitHub emails, and updated `frontend/src/lib/oauth.ts` (`prompt=select_account` for Google and GitHub, `carnet_auth_method` tracking) and `auth/callback/[provider]/page.tsx` (redirect unverified OAuth users to `/verify-email`).
  - **6-digit password reset:** Added Alembic migration `0027_password_reset_codes.py`, `PasswordResetCode` in `backend/app/models.py`, schema and data dictionary updates (`docs/database-schema.sql`, `docs/data_dictionary.md`), `PasswordResetCodeWrite` in `backend/app/password_reset_schemas.py`, and `POST /api/v1/auth/reset-password/code` in `backend/app/routes/password_reset.py` (10-minute expiry, 5-attempt lockout, 60-second cooldown, OAuth-only notice email, generic 202/400 responses, `token_version` invalidation).
  - **SMTP failure visibility & SlideSubmit:** Updated `backend/app/routes/email_verification.py` to return 503 `"We could not send the email. Try again in a moment."` on authenticated resend failures, and applied `SlideSubmit` (preserving Enter key submission) to `forgot-password`, both `reset-password` modes, and `verify-email`.
- **Tested:** Added `backend/tests/test_password_reset_code.py`, `backend/tests/test_oauth_providers.py`, `frontend/tests/ft-verification-gate.spec.ts`, and `frontend/tests/ft-reset-password-code.spec.ts`; updated `test_migrations.py`, `test_email_verification.py`, `test_email_verification_code.py`, `ft-verify-banner.spec.ts`, `ft-verify-email-code.spec.ts`, `ft-forgot-password.spec.ts`, `ft-reset-password.spec.ts`, `ft-oauth-callback.spec.ts`, and default `/users/me` stubs. Not run per write-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-05: Remaining frontend/backend polish, profile completion, name validation, OAuth chooser, and 6-digit email verification

- **Feature and IDs:** Profile completion, readiness chronological ordering, display wording, person name validation, visible logout, Google account chooser, 6-digit email verification, and Playwright spec updates; FR-1, FR-2, FR-17, FR-22, FR-23, NFR-4, NFR-5, NFR-6.
- **Built:**
  - **Playwright spec alignment and lint fix:** Updated `ft-founder-profile.spec.ts`, `ft-talent-profile.spec.ts`, `ft-mentor-profile.spec.ts`, `ft-investor-profile.spec.ts`, `ft-03-register-roles.spec.ts`, `ft-landing-stage4.spec.ts`, `ft-talent-dashboard.spec.ts`, `ft-09-founder-dashboard-viewport.spec.ts`, and `ft-talent-resume.spec.ts` to match the current UI and required sector selection; fixed the `fetchError` hook dependency warning in `talent/profile/page.tsx`.
  - **Profile completion:** Added `frontend/src/lib/profileCompletion.ts` (`computeProfileCompletion`) and `frontend/src/components/ui/ProfileCompletionCard.tsx` using `ProgressBar`, `Button`, `FormMessage`, and `Spinner`, wired into all five role dashboards (`founder`, `talent`, `mentor`, `investor`, `admin`) with the required caption and next-step link.
  - **Empty initial state audit:** Removed fallback `"Pakistan"` location and spacing artifacts in `mentor/dashboard/page.tsx`, `investor/dashboard/page.tsx`, and `talent/dashboard/page.tsx`.
  - **Readiness score chronological order:** Added `frontend/src/lib/readiness.ts` (`sortReadinessChronologically`) and rendered chronological readiness history on `/founder/readiness` and `/founder/dashboard`, plus `frontend/tests/ft-readiness-order.spec.ts`.
  - **Wording, name validation, visible logout, OAuth chooser:** Updated leftover `"Talent"`/`"Founder"` display labels to `"Job seeker"`/`"Startup founder"` (`talent/resume/page.tsx`, `AccountSettings.tsx`, `MatchRequestFeed.tsx`, `founder/matches/page.tsx`); added `frontend/src/lib/validation.ts` (`validatePersonName`) and backend `validate_person_name` in `backend/app/schemas.py` and `backend/app/account_schemas.py` with `backend/tests/test_name_validation.py`; added visible `"Sign out"` label below the icon in `TopNav.tsx` and `MenuOverlay.tsx`; added `prompt=select_account` for Google in `frontend/src/lib/oauth.ts`, cleared `carnet_oauth_pending` on logout in `frontend/src/lib/auth.ts`, and updated `ft-oauth-start.spec.ts`.
  - **6-digit email verification:** Added Alembic migration `0026_email_verification_codes.py`, `EmailVerificationCode` in `backend/app/models.py`, schema update in `docs/database-schema.sql`, HMAC-hashed 6-digit code generation/verification/resend endpoints with 10-minute expiry, 5-attempt lockout, 60-second cooldown, and `slowapi` limits in `backend/app/routes/email_verification.py`, SMTP placeholders in `backend/.env.example`, and `backend/tests/test_email_verification_code.py`. Updated `/register` redirect, `/verify-email`, and `DashboardLayout` banner with 6-digit code input (`inputMode="numeric"`, `autoComplete="one-time-code"`), 60-second resend cooldown, and `frontend/tests/ft-verify-email-code.spec.ts`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, pytest, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-05: Stage 4 landing page structure, accessibility, and contact polish

- **Feature and IDs:** Public landing page (`/`); FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/app/layout.tsx`: Updated route metadata description to sentence case without banned AI phrasing.
  - `frontend/src/components/layout/PublicNav.tsx`: Upgraded mobile menu overlay to an accessible `role="dialog"` with `aria-modal="true"`, Escape handling, Tab focus trap, body scroll lock, and focus restoration to the menu trigger.
  - `frontend/src/app/page.tsx`, `src/components/landing/ProductPreview.tsx`, and `src/components/landing/LandingSections.tsx`: Added skip-to-content link and `<main id="main-content">` landmark, `aria-labelledby` on every section, `max-w-[65ch]` reading width, weight-700 accent styling on the last word of section H2s, ordered Hero -> Workspace preview -> Who it is for (4 role cards without Admin) -> Explainers -> Contact -> Final CTA band -> Footer, and switched the `#contact` form alerts/confirmations to `FormMessage` with team response guidance.
- **Tested:** Added `frontend/tests/ft-landing-stage4.spec.ts` (H1 count, hero CTAs, 4 role cards without Admin, honesty captions, skip link focus transfer, mobile menu Escape/focus restore at 390px, contact 429/success `FormMessage`, and zero horizontal overflow at 390/768/1440). Not run per write-only instruction.
- **Cut or partial:** None.
- **Differs from the report:** No.

## 2026-12-04: Stage 3 admin appeals, stats wiring, and five-role UI consistency

- **Feature and IDs:** Stage 3 across all five roles (`founder`, `talent`, `mentor`, `investor`, `admin`); FR-16, FR-21, FR-23, FR-26, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/components/ui/FormMessage.tsx` and `FormMessage.module.css`: Added optional `onRetry`, `retryLabel` (default `"Try again"`), and `retryDisabled` props rendering a 44px-tall retry button with hover, active, disabled, and `focus-visible` accent ring states.
  - `frontend/src/types/admin.ts` and `frontend/src/app/(dashboard)/admin/dashboard/page.tsx`: Wired `GET /admin/appeals` and `POST /admin/appeals/{id}/decision` (`{ decision: "approved" | "rejected", reason }`) into an Appeals review queue shown in both `active` and `appeals` views. Reject requires a client-side reason; 409 returns a readable message; decided cards are removed optimistically. Wired `GET /admin/stats` for Platform statistics with isolated `FormMessage` + `Try again` error handling on 404 or failure (no invented numbers). Switched dates to `en-PK`, updated view switcher pills to 44px height with `focus-visible:ring-2`, and replaced ad hoc alert boxes with `FormMessage`.
  - Role dashboards and list/profile pages (`founder/dashboard`, `talent/dashboard`, `mentor/dashboard`, `investor/dashboard`, `founder/matches`, `investor/founders`, `talent/jobs`, `talent/matches`, `MatchRequestFeed`, `founder/profile`, `talent/profile`, `talent/resume`, `mentor/profile`, `investor/profile`): Replaced ad hoc coloured alert/status boxes with `FormMessage` (including `onRetry` callbacks on dashboard and list fetch errors), standardized `en-PK` date formatting and `PKR` ranges without en dashes, ensured 44px touch targets and `focus-visible` rings on view mode pills, and kept all honesty captions and empty states with next-step links intact. Confirmed all five `<role>/settings/page.tsx` routes render `AccountSettings` (with `PasswordStrength` and `FormMessage`) and `DashboardLayout` shows the verification banner only when `!user.emailVerified`.
- **Tested:** Added `frontend/tests/ft-admin-appeals.spec.ts` (5 integration cases for appeals queue, Approve POST body, Reject empty-reason block, 409 conflict, 502 queue isolation and 404 stats retry) and `frontend/tests/ft-roles-states.spec.ts` (empty and 502 `Try again` states across all 5 role dashboards with scoped `main [role="alert"]`). Not executed per write-only task constraint.
- **Cut or partial:** None.
- **Differs from the report:** No.
  - Follow-up fix: Replaced leftover `AlertCircleIcon` alert blocks in `investor/dashboard`, `mentor/dashboard`, and `talent/resume` with `FormMessage`, and moved synchronous pre-await `setState` resets out of effect-called loaders into `handleRetry` callbacks across all 8 dashboard and list pages (`founder/dashboard`, `founder/matches`, `investor/dashboard`, `investor/founders`, `mentor/dashboard`, `talent/dashboard`, `talent/jobs`, `talent/matches`).
  - Stage 3 test/lint fix: Restored `"Unable to load readiness assessment"` in `founder/dashboard`, aligned `AdminAppealQueueItem`/`AdminAppealDecisionWrite`/`AdminStatsRead` and `admin/dashboard` with `backend/app/admin_appeal_schemas.py` and `verification_schemas.py`, updated `ft-admin-appeals.spec.ts` and `ft-roles-states.spec.ts`, and removed `.catch` state setters from `useEffect` in all 8 loaders.

## 2026-12-04: Stage 2 authentication screens, slide-to-submit, glass bars, and OAuth background fix

- **Feature:** Authentication screens (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/callback/[provider]`), `AccountSettings`, glass navigation/mode pills, and OAuth redirect background fix.
- **Built:**
  - `frontend/src/components/ui/SlideSubmit.tsx` and `SlideSubmit.module.css`: Full-width ink pill submit control with pointer-captured 44px arrow handle (hidden until hover/focus on pointer devices, always visible on touch), 90% threshold submit, 300ms ease-out spring-back, keyboard Enter/Space support, and plain-click hint (`"Drag the arrow to the right to continue"`). Applied to `/login` and `/register`.
  - `frontend/src/app/globals.css`: Added `--surface-glass`, `--surface-glass-border`, and `--blur-glass` tokens (`rgba(250, 249, 247, 0.80)`, `14px` blur) with `@supports not (backdrop-filter: blur(1px))` fallback; applied `.glass-nav`, `.glass-chip`, and `.glass-pill` across `TopNav`, `PublicNav`, `PublicFooter`, menu triggers, and dashboard mode pills. Added `::-ms-reveal` / `::-webkit-credentials-auto-fill-button` hiding rules. Defined `--gradient-artwork` on both `html` and `body`.
  - `frontend/src/components/ui/FormMessage.tsx` and `PasswordStrength.tsx` (with CSS modules): Replaced boxed alerts across auth pages, OAuth callback, and `AccountSettings` with 2px left-ruled `FormMessage` (`role="alert"` / `role="status"`). Added three-level `PasswordStrength` (`Weak`, `Good`, `Strong`) on `/register`, `/reset-password`, and `AccountSettings`.
  - Auth readability and OAuth fix: Added `"What happens next"` guidance and weight-700 `accent-deep` heading accents on `/login`, `/register`, `/forgot-password`, `/reset-password`, enlarged projector typography in `AuthHeroPanel` and `Input`, and updated `/auth/callback/[provider]` to use `window.location.assign`.
  - Stage 2 fixes: Removed ref access during render in `SlideSubmit.tsx` using `--slide-offset` and `.handleLoading` (`inset-inline-end: 2px`), used `isDraggingRef` for reliable pointer drag tracking, moved `backdrop-filter: blur(14px)` into `@supports` in `globals.css`, scoped alert locator in `ft-auth-stage2.spec.ts`, and updated `ft-01`, `ft-admin`, `ft-investor`, `ft-mentor`, `ft-talent`, and `ft-13-to-17` specs to submit via `Enter`.
  - Stage 2 final CSS/test fix: Replaced `background:` shorthand on `html`/`body` in `globals.css` with explicit `background-color` + `background-image` + `background-attachment: fixed`, applied `backdrop-filter: blur(var(--blur-glass))` directly on `.glass-nav`/`.glass-chip`/`.glass-pill`, and waited for `load` + `header nav.glass-nav` after `window.location.assign` in `ft-oauth-callback.spec.ts`.
- **Tested:** Updated `frontend/scripts/capture-report-screenshots.mjs`, `ft-oauth-callback.spec.ts`, `ft-reset-password.spec.ts`, and added `ft-auth-stage2.spec.ts` (not executed per write-only instruction).
- **Differs from the report:** No.

## 2026-12-04: Pitch practice fixes, Startup advisor persona, and readiness guide

- **Feature:** Founder Pitch Practice (`/founder/pitch`) and Readiness Score (`/founder/readiness`).
- **Built:**
  - Backend (`backend/app/feature_schemas.py`, `backend/app/routes/intelligence.py`): Added `"Startup advisor, general questions"` persona (20-turn limit) alongside the 3 investor personas (8-turn limit). Updated turn and feedback prompts to handle general questions by intent without deflecting, ignore general questions during rubric scoring (returning a completion note when no pitch was practised), and keep sessions open until explicit completion or turn limit. Added `turns_used` and `max_turns` to `PitchSessionRead`, raised turn route rate limit to `30/minute`, enforced 2000-char edge-stripped validation preserving internal newlines, and returned `503` preserving the founder turn in the transcript when the LLM is unreachable.
  - Follow-up fix: Switched pitch instructions preference to `useSyncExternalStore`, stripped `PitchAnswer` in `mode="before"`, preserved founder turns on 503 failure, and updated `test_intelligence.py` and `test_pitch_routes.py`.
  - Frontend Pitch Practice (`frontend/src/app/(dashboard)/founder/pitch/page.tsx`, `PitchPractice.module.css`, `frontend/src/types/founder.ts`, `frontend/src/app/(dashboard)/founder/feedback/page.tsx`): Replaced single-line input with auto-growing textarea (3 to 8 rows, Enter sends, Shift+Enter newline, 2000-char counter), real chat bubbles with persona badge and typing indicator, persona-specific starter chips, `Question X of Y` header counter, collapsible instructions card persisted in `localStorage`, styled `Select` controls, projector-sized typography, and calm inline error/Try again and quiet Saved states.
  - Frontend Readiness (`frontend/src/components/ui/Card.tsx`, `frontend/src/app/(dashboard)/founder/readiness/page.tsx`, `ReadinessScore.module.css`): Added `guide` variant to `Card`, added "How to read your readiness guide" above the dimension list, increased body/dimension/score/caption font sizes for projector readability, and added inline Try again error handling.
- **Tested:** Wrote backend unit tests in `backend/tests/test_pitch_routes.py` and Playwright specs in `frontend/tests/ft-founder-pitch.spec.ts` and `frontend/tests/ft-founder-readiness.spec.ts` (not run per write-only task constraint).
- **Differs from the report:** Added the 4th `"Startup advisor, general questions"` persona (20 turns) and increased investor pitch turns from 5 to 8 so founders can ask general Pakistan startup ecosystem questions and complete multi-turn pitches without premature session closure.

## 2026-12-04: Re-ranker offline study completed (rubric v2, HistGradientBoostingRegressor, 5-fold CV)

- **Feature and IDs:** Re-ranker offline study completion, agreement check, and evaluation (`ml/reranker/`); FR-7, NFR-6.
- **Built and completed:**
  - Finished the offline re-ranker study on 200 synthetic startups, 140 candidates, and 8,128 pairs: 2,265 pairs received grade 0 by hard rule (closed or unverified), and 5,863 eligible pairs were graded 0 to 3 by `gemini-3.1-flash-lite` under rubric `v2` (pre-computed facts in the prompt; cosine similarity and factor scores hidden).
  - Second labeler `gemini-3.5-flash-lite` labeled a 1,560-pair sample. Agreement: overall kappa 0.804, mentor 0.858, investor 0.831, talent 0.650, within-one 0.999. The gate (kappa 0.6, within-one 0.9) passed.
  - Final label distribution across all 8,128 pairs: 0 = 5731, 1 = 1856, 2 = 472, 3 = 69.
  - Evaluation decision: skip groups with no relevant item (where NDCG is undefined) and evaluate on eligible pairs only, matching the live system's hard filter on closed and unverified candidates. Earlier numbers that counted empty groups as 0 and kept ineligible pairs (such as NDCG@5 0.758) must not be used anywhere.
  - Model: `HistGradientBoostingRegressor` with default settings (no hyperparameter tuning), chosen over Ridge on validation NDCG@5; LightGBM skipped (not in `ml/requirements.txt`).
  - Grouped 5-fold CV over all 200 startups (507 eligible groups): NDCG@5 `hist_gb` 0.958 (95 percent CI 0.950 to 0.965), `live_score` 0.859, `cosine_only` 0.865, `random` 0.409; NDCG@3 `0.953`, `0.876`, `0.861`, `0.344`. Paired gain over live: NDCG@5 +0.099 (CI 0.085 to 0.113), NDCG@3 +0.078 (CI 0.062 to 0.094). Paired gain over cosine: NDCG@5 +0.093 (CI 0.080 to 0.107), NDCG@3 +0.092 (CI 0.074 to 0.112).
  - Hold-out test (30 startups, 75 eligible groups, 861 pairs; only 7 grade 3 pairs): NDCG@5 `hist_gb` 0.952, `live_score` 0.830, `cosine_only` 0.848, no-factors ablation 0.827, `random` 0.433; paired gain over live NDCG@5 +0.122 (CI 0.083 to 0.167).
  - MRR at grade >= 2 in CV: 0.958 overall vs 0.914 live, driven by talent (0.864 vs 0.575); for mentors and investors live is about equal. No paired MRR test was run, so no significance claim is made for MRR.
  - Validation permutation importance: `skill_overlap`, `sector_fit`, `availability_fit`, `stage_fit`, and `salary_fit` are top; `cosine_similarity` is low.
  - Operational note: free-tier Gemini quota (around 500 requests per day per model) slowed labeling; the labeler resumed safely after quota resets.
  - Drafted `docs/report/reranker_report_text.md` as replacement text for `main.tex` (not yet applied).
- **Caveats and cut or planned:**
  - Labels are model-made and checked only by agreement between two Gemini models from the same family; there are no human labels yet.
  - The model learns the labeling rubric (which uses the same facts as the features), so results show agreement with the rubric rather than better matches for real users. Talent has the weakest agreement (kappa 0.650).
  - The re-ranker is not part of the live system; live matching still uses fixed weights.
  - Planned, not done: blind human check before evaluation where Ali, Shahzeb, and Taha each label about 40 pairs from the held-out test split without seeing model labels, then compute kappa against model labels and NDCG against human labels.
- **Differs from the report?** Yes: draft replacement text is staged in `docs/report/reranker_report_text.md` and recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-12-03: Re-ranker cosine embedding, LLM labeling, AI pilot gate, and finalize pipeline

- **Feature and IDs:** Re-ranker offline study labeling pipeline (Stages 1 to 4); FR-7, NFR-6.
- **Built:**
  - Stage 1: Added `ml/reranker/match_text.py` (mirroring backend `startup_match_text` and `profile_match_text` with E5 `passage:` prefixing) and `ml/reranker/embed_pairs.py` (`Encoder` protocol, lazy `SentenceTransformerEncoder`, `data/embeddings.npz` SHA-256 cache, `data/pairs_scored.jsonl`). Pinned `sentence-transformers==6.1.0` and `google-genai==2.31.0` in `ml/requirements.txt`.
  - Stage 2: Added `ml/reranker/rubric.py` (rubric v1 from `docs/reranker_spec.md`), `ml/reranker/labeler_client.py` (`LabelerClient` protocol and `GeminiLabelerClient` with retry/backoff and pacing), and `ml/reranker/label_pairs.py` (balanced batching up to 10, strict JSON validation, append-only resume, deterministic 25 percent sampling for `second`, `--pilot-only`, `--dry-run`).
  - Stage 3: Added `ml/reranker/pilot.py` (`select` command for stratified test-split pilot) and `ml/reranker/agreement.py` (`artifacts/label_agreement.json` with quadratic weighted kappa, Spearman, exact/within-one agreement, 4x4 confusion matrix, and `pilot_gate`).
  - Stage 4: Added `ml/reranker/finalize.py` (`artifacts/reranker_pairs_labeled.jsonl`, `artifacts/dataset_summary.json`, `artifacts/manifest.json` with SHA-256 hashes).
  - Tests and docs: Added `test_embed_pairs.py`, `test_rubric.py`, `test_label_pairs.py`, `test_pilot.py`, `test_agreement.py`, and `test_finalize.py` in `ml/reranker/tests/`; updated `ml/reranker/README.md` and `docs/DECISIONS.md`.
  - Free-tier quota and pilot update: Added fail-fast `quota_exhausted` handling on daily 429 limits in `labeler_client.py` and `label_pairs.py`, added `--max-batch` (up to 15) and `--max-retries`, and updated `pilot.py select` to whole startup groups (`--pilot-startups`, default 3).
- **Tested:** Written, not run (code-only task; no pytest, ruff, python, pip, or network calls executed).
- **Cut or partial:** Live Gemini labeling and embedding runs are left to the user.
- **Differs from the report?** Yes: the pilot is an AI-only agreement gate between two language models with no human labels, recorded in `docs/DECISIONS.md`.
## 2026-12-03: Add seven re-ranker study fields to database, backend, and profile forms

- **Feature and IDs:** Re-ranker study fields promoted to DB columns (`startups.offered_salary_min`, `offered_salary_max`, `work_mode`; `talent_profiles.expected_salary_min`, `expected_salary_max`, `preferred_work_mode`, `employment_type`); FR-1, FR-6, FR-7, NFR-6.
- **Built:**
  - Migration `0025_startup_and_talent_study_fields.py` adding the seven nullable columns with SQLite-safe check constraints.
  - Updated `Startup`, `TalentProfile`, `schemas.py`, `feature_schemas.py`, `founders.py`, `intelligence.py`, and `demo_seed.py`.
  - Updated `frontend/src/types/founder.ts`, `frontend/src/types/talent.ts`, `founder/profile/page.tsx`, and `talent/profile/page.tsx` with accessible optional inputs, range validation, and `aria-describedby` error binding.
  - Extended backend tests (`test_migrations.py`, `test_startup_fields.py`, `test_talent_profile_fields.py`) and Playwright specs (`ft-founder-profile.spec.ts`, `ft-talent-profile.spec.ts`, `ft-talent-dashboard.spec.ts`, `ft-09`, `ft-11`, `ft-12`).
- **Tested:** Written, not run (code-only task; no pytest, ruff, alembic, tsc, lint, build, or Playwright commands executed).
- **Cut or partial:** Live matching score, weights, and embedding inputs remain unchanged.
- **Differs from the report?** Yes. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-12-01: Re-ranker study spec, startup team_size/is_registered fields, and synthetic pair generator (Stages 1 to 3)

- **Feature and IDs:** Re-ranker offline study (Stages 1 to 3) and startup schema extension; FR-1, FR-7, NFR-6.
- **Built:**
  - Stage 1: Created `docs/reranker_spec.md` (`rubric_version` `v1`, feature tables, model input contract, traction/ticket/salary ranges, hard rules, grading rubric, storage rules) and added a `2026-12-01` entry to `docs/DECISIONS.md`.
  - Stage 2: Added Alembic migration `0024_startup_team_size_and_registration.py` (`team_size` 1 to 200 default 1, `is_registered` default false), updated `Startup` in `backend/app/models.py`, `StartupCreate`/`StartupUpdate`/`StartupRead` in `backend/app/schemas.py`, `backend/app/routes/founders.py`, `backend/app/demo_seed.py`, `frontend/src/types/founder.ts`, `frontend/src/app/(dashboard)/founder/profile/page.tsx`, `docs/data_dictionary.md`, `backend/tests/test_startup_fields.py`, and `backend/tests/test_migrations.py`.
  - Stage 3: Created `ml/reranker/` (`__init__.py`, `config.py`, `schemas.py`, `factors.py`, `hard_rules.py`, `generate_profiles.py`, `build_pairs.py`, `README.md`, `artifacts/.gitkeep`, `artifacts/README.md`, and `tests/` for hard rules, profile generation, and pair building) and added `/ml/reranker/data/` to `.gitignore`.
- **Tested:** Written, not run (code-only task; no pytest, ruff, alembic, tsc, lint, or build commands executed).
- **Cut or partial:** LLM labeler, embedding step, and model trainer are deferred to later stages.
- **Differs from the report?** Yes. `startups.team_size`, `startups.is_registered`, and the expanded re-ranker contract with `talent` are recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-12-01: Four landing page explainer sections (rubric, sample match, verification, boundaries)

- **Feature and IDs:** Landing page explainer sections; FR-2, FR-12, FR-22, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/components/ui/MatchCard.tsx` & `MatchCard.module.css`: Added optional `scoreLabel`, `badgeLabel`, and `footerNote` props and raised explanation text to `16px` (`--font-size-base`).
  - `frontend/src/components/landing/LandingSections.tsx` & `frontend/src/app/page.tsx`: Added `ReadinessRubricExplainer` (all 7 exact dimensions from `readiness/page.tsx`, 1–5 scale in words with `ProgressBar`, and `"A rubric guide, not a funding probability."`), `SampleMatchSection` (reusing `MatchCard` with `"Sample"` badge, fictional Pakistani startup/investor data, `"Profile similarity"`, hidden contact note, and 3 annotations), `VerificationTimeline` (5-step `<ol>` stepper highlighting human reviewer decisions and appeal finality), and `WhatThisIsNotStrip` (5 boundary statements from `docs/context/scope.md` next to Principles).
  - `frontend/tests/ft-landing-sections.spec.ts`: Added Playwright spec verifying all 4 headings, rubric caption, `"Sample"` badge, and zero horizontal overflow at 390px.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Sticky scroll-linked workspace preview (no scroll lock)

- **Feature and IDs:** Landing page workspace preview sticky pin and scroll-linked progress; FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/components/landing/ProductPreview.module.css` & `ProductPreview.tsx`: Removed all `document.body.style.overflow` scroll locks, `scrollbarGutter` hacks, and `Escape` hold handlers. Implemented CSS `position: sticky` inside `.pinWrapper` (`260vh` mobile / `350vh` desktop, `max-height: 52vh`/`56vh` viewport), passive `scroll` + `requestAnimationFrame` progress mapping across the 5 roles, idle auto-advance (1.5s delay, 2s step) that cancels on scroll, smooth scroll on tab click, `"Skip preview"` scroll-past action, and full disablement under `prefers-reduced-motion: reduce`.
  - `frontend/tests/ft-landing-preview.spec.ts`: Rewrote spec to verify free mouse wheel scrolling down and up, no `overflow: hidden` on `html`/`body`, tab selection, `"Skip preview"` scroll-past, and reduced-motion static tabbed preview.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Opaque warm-paper floating pills across nav, auth, and footer

- **Feature and IDs:** Opaque warm-paper pill surfaces for floating navigation, time chips, and footer; NFR-4, NFR-6, NFR-23.
- **Built:** Added `--surface-pill`, `--surface-pill-border`, `--shadow-pill`, `--color-pill-text`, and `--color-pill-text-muted` tokens in `frontend/src/app/globals.css`, and removed `rgba` translucency and `backdrop-filter` from `.glass-nav` and `.glass-chip`. Applied the opaque pill tokens to `PublicNav.tsx`, `(auth)/layout.tsx`, `TopNav.tsx` (active nav pill `bg-ink text-canvas`), and `PublicFooter.tsx` with `focus-visible:ring-2 focus-visible:ring-accent` and high-contrast `text-text-secondary` / `text-ink` states. Updated `DESIGN.md` and `docs/DECISIONS.md`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Animated workspace preview with one-time scroll hold and accessible controls

- **Feature and IDs:** Landing page workspace preview auto-play, horizontal slide+fade transition, and one-time scroll hold; FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/components/landing/ProductPreview.module.css` & `ProductPreview.tsx`: Added `IntersectionObserver` (`0.6` threshold) auto-play across Founders, Talent, Mentors, Investors, and Admin (~2.2s per role) using `--transition-layout` (`500ms cubic-bezier(0.22, 1, 0.36, 1)`) for horizontal slide and fade. Added one-time `document.body.style.overflow = 'hidden'` + `scrollbarGutter = 'stable'` hold that releases automatically on completion, tab click, `Escape` key, `"Skip preview"` button, or unmount, and pauses on hover/focus/`visibilitychange`. Disabled auto-play, hold, and slide under `prefers-reduced-motion: reduce`. Added `aria-live="off"` on the `tabpanel` while preserving roving `tabIndex` and arrow/Home/End navigation.
  - `frontend/tests/ft-landing-preview.spec.ts`: Added Playwright spec covering reduced-motion tab switching/free scroll, normal-motion tab selection, and `"Skip preview"` overflow release.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Landing page Roles detail, expanded FAQ, non-overlapping arrow button, and flat closing banner

- **Feature and IDs:** Landing page content, button badge layout, and flat closing section; FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/components/ui/Button.tsx` and `frontend/src/app/globals.css`: Removed the absolute `.btn-badge` slide animation and CSS; replaced with an inline flex `32px` circle and `gap-3` spacing so the arrow is always visible without overlapping button labels, with 300ms colour-only hover transitions and 44px+ touch targets.
  - `frontend/src/app/page.tsx`: Raised Roles section typography (`24px+` titles, `18px` descriptions and "What you get" copy, `14px` label with `text-text-secondary` contrast) and added per-role "How it works" lists and honest "What it is not" boundaries aligned with `docs/context/scope.md`. Expanded FAQ with 8 additional grounded questions (`20px` questions, `18px` answers, `#contact` link). Replaced the gradient closing banner with a flat `bg-ink` `rounded-card` container containing 4 role cards linking to `/register`, 3 "What happens next" steps, "Create account" (up-right arrow) + "Sign in" buttons, and the honesty caption.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Floating glass pill footer matching TopNav

- **Feature and IDs:** Floating glass pill footer across all public, auth, and dashboard screens; NFR-4, NFR-6, NFR-23.
- **Built:** Restyled `frontend/src/components/layout/PublicFooter.tsx` (`compact` and `default` variants, reused by `Footer.tsx`) from the full-width dark `bg-ink` bar to a centered `max-w-[1280px]` floating `.glass-nav` pill matching `TopNav.tsx`. Uses non-inverted `Logo`, `text-text-secondary` / `hover:text-ink` / `active:text-accent` high-contrast links on translucent surface, 44px mobile touch targets, 2px `focus-visible:ring-accent` rings, `text-sm` (14px) links and copyright, and `#contact` / `/#contact` anchor routing.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Landing up-right arrow and typography readability floor

- **Feature and IDs:** Landing page pill arrow variant and supervisor-requested typography readability update; NFR-4, NFR-6, NFR-23.
- **Built:**
  - Added `direction?: 'right' | 'up-right'` to `ArrowRightIcon` in `frontend/src/components/ui/icons/index.tsx` and applied `direction="up-right"` on landing page `hasBadge` pill buttons (`frontend/src/app/page.tsx` and landing state of `PublicNav.tsx`).
  - Raised `--font-size-xs` in `frontend/src/app/globals.css` and `fontSize.xs` in `frontend/tailwind.config.ts` from `12px` to `14px` (and `sm` line-height to `22px`, `body` base `16px` / `1.5`).
  - Upgraded helper paragraphs, hints, error messages, descriptions, and primary buttons to `16px` (`text-base`), and badges/captions/mono/footer/nav labels to `14px` (`text-sm`/`text-xs`) with 44px touch targets across `Button.tsx`, `Input.tsx`, `ConsentBox.tsx`, `EmptyState.tsx`, `AuthHeroPanel.tsx`, `PublicNav.tsx`, `PublicFooter.tsx`, `TopNav.tsx`, `DossierStrip.module.css`, `PitchPractice.module.css`, `page.tsx`, and `styleguide/page.tsx`.
  - Updated `DESIGN.md` typography scale/notes and recorded the override in `docs/DECISIONS.md`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Pitch practice fixes, contact form wiring, and role account settings

- **Feature and IDs:** Pitch practice resume/completion, public contact form, and account settings across all roles; FR-1, FR-3, FR-17, FR-22, FR-23, FR-27, NFR-4, NFR-5, NFR-6, NFR-9.
- **Built:**
  - **Pitch practice (`backend/app/routes/intelligence.py`, `frontend/src/app/(dashboard)/founder/pitch/page.tsx`):** Added `GET /api/v1/pitch/sessions/{session_id}` and `POST /api/v1/pitch/sessions/{session_id}/complete`; prevented duplicate founder `PitchTurn` insertion on retry; enforced `MAX_PITCH_FOUNDER_TURNS = 5`; updated `pitch/page.tsx` to load the latest session via `/pitch/history`, auto-retry once if the last turn is an unanswered founder turn, derive `Active`/`Ended`/`Not started` strictly from `session.status`, handle `409`/`422`/`429`/`502`/`503` with transcript-preserving Retry, and complete/redirect to `/founder/feedback`. Added `backend/tests/test_pitch_routes.py` and updated `frontend/tests/ft-founder-pitch.spec.ts`.
  - **Contact form (`backend/app/config.py`, `backend/app/routes/contact.py`, `backend/.env.example`, `frontend/src/app/page.tsx`):** Added optional `contact_recipient_email` (`CONTACT_RECIPIENT_EMAIL`) setting with best-effort notification delivery; enabled the "Get in touch" form on `/` with client validation matching `ContactMessageWrite`, `POST /api/v1/contact` submission, `422`/`429`/`503` alerts, field clearing on success, and removal of `(Not available yet)`. Added `backend/tests/test_contact_routes.py` and `frontend/tests/ft-contact.spec.ts`.
  - **Account settings (`backend/app/main.py`, `backend/app/account_schemas.py`, `frontend/src/lib/auth.ts`, `src/components/account/AccountSettings.tsx`, `AccountSettings.module.css`, `src/app/(dashboard)/<role>/settings/page.tsx`, `TopNav.tsx`, `MenuOverlay.tsx`):** Added `POST /api/v1/auth/change-password` returning `TokenResponse` while bumping `token_version` to invalidate older sessions; built shared `AccountSettings` (profile name update, read-only email/role, email verification status with resend, password change with mismatch check and show/hide toggles, and account deletion request with confirmation for public roles); linked avatar in `TopNav` and `MenuOverlay` to `/<role>/settings` without adding a primary nav item. Added `backend/tests/test_account_settings_routes.py` and `frontend/tests/ft-account-settings.spec.ts`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, pytest, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** Yes: `POST /api/v1/auth/change-password` returns a fresh `TokenResponse` so the active session remains signed in when `token_version` increments, and `CONTACT_RECIPIENT_EMAIL` supplements `ADMIN_CONTACT_EMAIL` for contact notifications. Recorded in `docs/DECISIONS.md`.

## 2026-12-01: OAuth dashboard background parity check and redirect alignment

- **Feature and IDs:** OAuth callback redirect and dashboard background parity; FR-1, FR-17, NFR-4.
- **Built:** Audited `OAuthCallback.module.css`, `auth/callback/[provider]/page.tsx`, `lib/oauth.ts`, `AuthContext.tsx`, `lib/auth.ts`, `globals.css`, and `layout.tsx`. Root cause: `globals.css` applies `background: var(--gradient-artwork) fixed` on `body` (whose outer 70%-100% stop is `#130100` per `DESIGN.md`) across all routes regardless of auth path; `OAuthCallback.module.css`, `oauth.ts`, and `AuthContext.tsx` do not write any theme/DOM styles and store the identical `carnet_token`/`carnet_user`/`carnet_remember` keys and `User` shape via `authStorage.setSession`. Aligned `auth/callback/[provider]/page.tsx` to use `router.push` (matching `login/page.tsx`) and added a Playwright assertion in `frontend/tests/ft-oauth-callback.spec.ts` verifying `getComputedStyle(document.body).backgroundColor` after OAuth callback equals that after stubbed password login on `/founder/dashboard`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: OAuth Remember me support

- **Feature and IDs:** Respect Remember me during OAuth sign-in; FR-1, FR-17, NFR-4.
- **Built:** Added `remember` to `PendingOAuthSession` and `startOAuthSignIn` options in `frontend/src/lib/oauth.ts`, defaulting to `false` in `completeOAuthSignIn` instead of hardcoded `true`. Passed `rememberMe` from `login/page.tsx` and `remember: false` from `register/page.tsx`. Added a `remember: false` sessionStorage-only test to `frontend/tests/ft-oauth-callback.spec.ts`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Non-blocking email verification (backend and frontend)

- **Feature and IDs:** Link-based non-blocking email verification; FR-22, NFR-4, NFR-5, NFR-6.
- **Built:**
  - `backend/alembic/versions/0023_email_verification.py`: Added `users.email_verified_at` and `email_verification_tokens` table (down_revision `0022`).
  - `backend/app/models.py`, `config.py`, `schemas.py`, `email_verification_schemas.py`: Added `EmailVerificationToken`, `User.email_verified` property, `UserRead.email_verified`, and `EMAIL_VERIFICATION_URL` / `EMAIL_VERIFICATION_TTL_HOURS` settings.
  - `backend/app/routes/email_verification.py`, `main.py`, `oauth.py`, `demo_seed.py`: Added `POST /api/v1/auth/verify-email` (204/400) and `POST /api/v1/auth/resend-verification` (202/204), best-effort verification email on password registration, and automatic verification for OAuth and demo seed users.
  - `backend/tests/test_email_verification.py`: Added 10 pytest cases covering registration token/mail, mail failure resilience, verify success/invalid/expired/reused, resend unverified/verified, OAuth verified state, and `/users/me`.
  - `frontend/src/types/auth.ts`, `src/lib/auth.ts`, `src/app/(auth)/verify-email/page.tsx`, `VerifyEmail.module.css`, `src/components/layout/DashboardLayout.tsx`: Added `verifyEmailApi`, `resendVerificationApi`, `emailVerified` user field (defaulting missing to `true`), `/verify-email` route with `<Suspense>` and `history.replaceState`, and a dismissible verification reminder banner in `DashboardLayout`.
  - `frontend/tests/ft-verify-email.spec.ts` and `ft-verify-banner.spec.ts`: Added Playwright specs for `/verify-email` and the dashboard verification banner.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, pytest, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Frontend Google, GitHub, and LinkedIn OAuth sign-in

- **Feature and IDs:** OAuth sign-in and callback flow for Google, GitHub, and LinkedIn; FR-1, FR-17, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/lib/oauth.ts`: Added `OAuthProvider`, `startOAuthSignIn`, `completeOAuthSignIn`, and `oauthErrorMessage`. Uses static `process.env.NEXT_PUBLIC_*` reads, `GET /api/v1/auth/{provider}/state`, `sessionStorage` key `carnet_oauth_pending`, provider authorization redirects, and `POST /api/v1/auth/{provider}/{role}` with `X-OAuth-State` and `consent_accepted: true`.
  - `frontend/src/context/AuthContext.tsx`: Added listener for `carnet:auth-updated` so OAuth callback sessions sync immediately into React auth state.
  - `frontend/src/app/auth/callback/[provider]/page.tsx` and `OAuthCallback.module.css`: Public callback route wrapped in `<Suspense>`, validating provider with `notFound()`, stripping `code`/`state` via `window.history.replaceState`, deduplicating `completeOAuthSignIn` via ref, handling `?error=`, loading `Spinner`, and `role="alert"` errors.
  - `frontend/src/app/(auth)/register/page.tsx`: Wired LinkedIn, Google, and GitHub buttons (disabled until role and consent are set, with helper text and per-button loading).
  - `frontend/src/app/(auth)/login/page.tsx`: Wired provider buttons to open an accessible inline panel (Escape closes) with role selector (non-admin), `ConsentBox`, and continue button.
  - `.env.example`: Added empty `NEXT_PUBLIC_GOOGLE_OAUTH_*`, `NEXT_PUBLIC_GITHUB_OAUTH_*`, and `NEXT_PUBLIC_LINKEDIN_OAUTH_*` placeholders.
  - `frontend/tests/ft-oauth-callback.spec.ts` and `frontend/tests/ft-oauth-start.spec.ts`: Added Playwright specs stubbing OAuth endpoints and `accounts.google.com` via `page.route`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-12-01: Frontend forgot-password and reset-password flow

- **Feature and IDs:** Password reset request and token-based password reset UI; FR-1, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/lib/auth.ts`: Added `forgotPasswordApi` (`POST /api/v1/auth/forgot-password`) and `resetPasswordApi` (`POST /api/v1/auth/reset-password`) with `skipAuthRedirect: true`. Verified `src/lib/api.ts` already handles `204` empty responses.
  - `frontend/src/app/(auth)/forgot-password/page.tsx` and `ForgotPassword.module.css`: Built forgot-password route matching the auth card layout, with client-side email validation, `role="status"` generic 202 confirmation, `role="alert"` handling for 503, 429, 422 (`formatValidationMessage`), and network errors, plus signed-in redirect.
  - `frontend/src/app/(auth)/reset-password/page.tsx` and `ResetPassword.module.css`: Built reset-password route wrapped in `<Suspense>`, reading the `token` query param into state and stripping it via `window.history.replaceState`, showing an invalid-link state when missing or under 20 characters, validating 8 to 128 characters and password confirmation match with `aria-describedby` errors, and handling 204, 400, 429, 422, and network errors.
  - `frontend/src/app/(auth)/login/page.tsx`: Replaced disabled "Forgot password? (Not available yet)" text with a `next/link` to `/forgot-password`.
  - `frontend/tests/ft-forgot-password.spec.ts` and `frontend/tests/ft-reset-password.spec.ts`: Added Playwright specs stubbing the auth reset endpoints via `page.route`.
- **Tested:** Written, not run (code-only task; no lint, tsc, build, or Playwright commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-29: Rate limiter Redis fallback and cache ignore verification (Codex)

- **Feature and IDs:** Local auth availability and rate limit storage; FR-23, NFR-4.
- **Built:** Added a bounded Redis startup probe and Redis socket timeouts. The limiter selects memory when Redis is unavailable, keeps SlowAPI runtime fallback enabled, and logs its startup storage choice. Documented the backend-local Uvicorn command and added an optional memory-storage setting example. Added the explicit `.pyc` ignore pattern; no tracked bytecode files were found.
- **Tested:** Full backend pytest passed (196 passed). The wrong-password login test used an unavailable Redis endpoint, confirmed memory fallback, preserved the 401 response, and completed in under 0.5 seconds. Ruff passed for the changed limiter and its new tests.
- **Cut or partial:** Rate limits are process-local while using memory; Redis is required for shared limits across API workers.
- **Differs from the report?** No.

## 2026-11-29: Preserve and version changed compliance sources

- **Feature and IDs:** Compliance corpus refresh and migration recovery; FR-8, NFR-12, NFR-13, NFR-20.
- **Built:** Added Alembic revision `0022` to retain multiple hashes for one corpus filename while allowing only one active version. The indexer now marks replaced sources inactive, inserts the new version, and uses source-hash-qualified chunk IDs so retrieval returns current passages while historical citations remain valid. Made the existing `0017` source-hash migration tolerate the legacy local database state that already has that column while still marked at `0016`.
- **Tested:** Corpus-indexer and migration tests passed (12 passed). Full backend pytest passed (248 passed, 1 skipped). Upgraded the local SQLite database and the configured PostgreSQL database to `0022`; PostgreSQL has 11 active sources and refreshed 718 chunks for its configured MPNet model. The SQLite run indexed 301 current E5 chunks, preserved all 25 compliance query records and previous source chunks, and confirmed a repeat adds 0 documents and 0 chunks. PostgreSQL-backed founder registration returned `201` during a temporary integration check; the test account was removed. The temporary local API returned OpenAPI `200`.
- **Cut or partial:** A generated compliance answer was not tested against live Gemini. The 868-token warning is emitted while the indexer tokenizes before passage splitting; the PostgreSQL indexing run completed.
- **Differs from the report?** No. Source versioning preserves the documented citations and corpus behavior.

## 2026-11-29: Demo seed, matching cache, and local limiter fallback (Codex)

## 2026-11-29: Design batch 1 - Restyle five founder screens to match Stitch references

- **Feature and IDs:** Founder screens presentation restyle (founder/profile, founder/readiness, founder/matches, founder/pitch, founder/feedback), FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-15, FR-17, FR-24, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/app/globals.css`: Added missing CSS variable tokens mirroring DESIGN.md (:root variables for `--color-carnet-yellow`, `--radius-control`, `--radius-card`, `--radius-pill`, `--font-size-*`, `--line-height-*`, `--space-*`, `--shadow-*`, `--transition-*`).
  - `frontend/src/app/(dashboard)/founder/profile/FounderProfile.module.css` & `page.tsx`: Restyled to match Stitch `founder_profile_bilal_ahmed` reference. Added dossier context strip (corridor pill, mutual acceptance privacy caption), hero identity card (founder avatar/initials, verified principal meta, founder name, executive subtitle, corridor anchor, tags ribbon), structured 2-column layout, and enterprise fact sheet card on the sidebar. All test locators, form field IDs (`#startup-name`, `#one-line`, etc.), and verification status badges preserved.
  - `frontend/src/app/(dashboard)/founder/readiness/ReadinessScore.module.css` & `page.tsx`: Restyled to match Stitch `readiness_score_founder_workspace` reference. Implemented hero ink monolith card with oversized score numeral (`bigScore`), dynamic tier badge (`Traction ready`, `Scale`, `Institutional`), honesty standard caption ("A rubric guide, not a funding probability"), quick summary pills (lead strength, chief hurdle, rubric diagnostic), 1 to 5 visual ruler gauge bar, and recalibration button controls. Main white card rendered as structured 7-vector ledger list with index numbers (`01`-`07`), score fractions, progress tracks, and suggested next actions (with zero "Gap:" chips per test contract).
  - `frontend/src/app/(dashboard)/founder/matches/MatchFeed.module.css` & `page.tsx`: Restyled to match Stitch `matches_founder_workspace` reference. Added dossier context strip, refined filter bar with role pills (`All`, `Mentors`, `Investors`) and sector dropdown with 44px min-height targets and 2px accent focus rings. Redesigned match cards with avatar initials circle, profile similarity percentage pill, factor tags, and mutual privacy status transitions (Connected, Declined, Candidate requested connection with Accept/Decline, Contact revealed on mutual accept).
  - `frontend/src/app/(dashboard)/founder/pitch/PitchPractice.module.css` & `page.tsx`: Restyled to match Stitch `pitch_practice` reference. Added dossier context strip, floating parameter selector bar for investor persona and startup, two-column chat layout with styled AI and user speech bubbles, persistent simulation honesty notice ("Written by a language model simulation. This is a practice guide, not a funding prediction."), rubric guidance card with 3 core capabilities (Clarity, Confidence, Content), session status card, and error retry flow.
  - `frontend/src/app/(dashboard)/founder/feedback/PitchFeedback.module.css` & `page.tsx`: Restyled to match Stitch `session_feedback_founder_workspace_1` and `_2` references. Added dossier context strip, simulation honesty notice, feedback by rubric card with session average score and individual capability tracks, session questions card with numbered Q badges, toggleable transcript viewer, and right column with progress across sessions and checklist next steps.
- **Tested:** Code only written per task instructions (no test, lint, tsc, or build commands executed).
- **Cut / deferred:** None.
- **Differs from report?** No.

---

## 2026-11-29: Wire profile verification on mentor/profile and investor/profile, report and block on MatchRequestFeed (Step 5 of mentor/investor slice)

- **Feature and IDs:** Profile verification on mentor and investor profiles, appeals workflow, and report/block actions on counterparty match feed, FR-12, FR-15, FR-16, FR-19, FR-20, FR-21, FR-23, NFR-6.
- **Built:**
  - `frontend/src/types/verification.ts`: TypeScript contracts matching backend schemas (`ProfileVerificationWrite`, `ProfileVerificationRead`, `VerificationAppealWrite`, `ProfileReportWrite`, `ProfileReportRead`). Re-exported from `frontend/src/types/index.ts`.
  - `frontend/src/components/ui/ProfileVerificationCard.tsx`: Shared sidebar component wiring `POST /api/v1/verification/me` and `POST /api/v1/verification/me/appeals`. Real status badges (Not submitted, Pending review, Verified, Rejected, Appeal pending), rejection reason display, single appeal form with required reason, exact finality wording ("Rejection after an appeal is final. The user cannot appeal."), and readable 409, 422, 429, 502, 503 error messages.
  - `frontend/src/app/(dashboard)/mentor/profile/page.tsx`: Loads `GET /api/v1/verification/me` via `Promise.allSettled` alongside `GET /matching/me/profile`. Renders `ProfileVerificationCard` for "SECP verification status".
  - `frontend/src/app/(dashboard)/investor/profile/page.tsx`: Loads `GET /api/v1/verification/me` via `Promise.allSettled`. Renders `ProfileVerificationCard` for "Accreditation status".
  - `frontend/src/components/ui/MatchRequestFeed.tsx`: Added Report button (opens Dialog, requires non-blank reason, calls `POST /api/v1/verification/profiles/{id}/reports`) and Block button (confirmation Dialog, calls `POST /api/v1/verification/profiles/{id}/block`, and immediately removes card from visible list). Contact details remain protected until mutual acceptance.
  - `frontend/tests/ft-mentor-verification.spec.ts`: 6 test cases (not-submitted state, submit sends expected payload, pending and approved badges, rejected shows reason and appeal form, 409 readable message, 502 leaves profile form usable).
  - `frontend/tests/ft-investor-verification.spec.ts`: 6 test cases for investor verification and accreditation status.
  - `frontend/tests/ft-match-report-block.spec.ts`: 3 test cases (report requires reason with no request when empty, report posts expected payload, block asks for confirmation and removes card).
  - `frontend/tests/ft-mentor-profile.spec.ts` & `frontend/tests/ft-investor-profile.spec.ts`: Added `/verification/me` fallback route in `stubUsersMe` so all existing profile test suites continue passing seamlessly.
- **Blocks that still need a backend field:**
  - Investor profile sidebar: "Portfolio track record" (the backend schema has no fields for prior investments or exit history; block is retained with its original heading and "Not saved to your profile yet." label).
- **Cut / deferred:** None.
- **Differs from report?** No.

---

## 2026-11-29: Wire admin/dashboard to real backend API (Step 4 of mentor, investor, admin slice)

- **Feature and IDs:** Admin dashboard replaced fixture-driven page with live API data, FR-16, FR-21, FR-23, FR-26, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/admin/dashboard/page.tsx`: Full rewrite. Removes all `INITIAL_ADMIN_DASHBOARD_DATA` fixture imports. Loads `GET /api/v1/admin/startups/verification-queue`, `GET /api/v1/admin/verification/review-queue`, and `GET /api/v1/admin/verification/decisions` with `Promise.allSettled`. Auth gating: `const { isLoading: authLoading } = useAuth()`. Derived loading; no synchronous `setState` in effect bodies. Operational summary counts derived only from lengths of real queue responses. Startup verification queue: cards with note, status, reason textarea, and approve/reject actions calling `POST /api/v1/admin/startups/{id}/decision` with optimistic queue removal. Profile verification review queue: cards with score, band, signals, reason textarea, inspect dialog, and approve/reject actions calling `POST /api/v1/admin/verification/{id}/decision`. Reject requires a reason client-side; disabled while in flight; readable 409, 429, 502, 503 error messages. View switcher to Appeals adjudication renders `EmptyState` "Not available yet"; Platform statistics renders `EmptyState` "Not available yet" (no fake data).
  - `frontend/src/types/admin.ts`: TypeScript definitions matching backend Pydantic schemas (`StartupVerificationDecisionWrite`, `AdminVerificationSignalRead`, `AdminAppealRead`, `AdminVerificationQueueItem`, `AdminVerificationDecisionWrite`, `VerificationDecisionRead`).
  - `frontend/src/lib/api.ts`: Exported `formatValidationMessage`.
  - `frontend/tests/ft-admin-dashboard.spec.ts`: Updated to wait on `page.locator('h1').first()` instead of fixture text, stubs all admin endpoints, and asserts language model simulation notice and mutual privacy disclosure.
  - `frontend/tests/ft-admin-dashboard-live.spec.ts`: 5 new integration tests (lists both queues, approve triggers POST with expected payload, reject without reason is blocked client-side with no request, 409 shows readable message, one queue returning 502 leaves the other visible).
- **Deleted:** `frontend/src/fixtures/admin-dashboard.ts`.
- **Cut / deferred:** No backend routes exist for appeals list or platform statistics; headings preserved with `EmptyState` "Not available yet" per specification.
- **Differs from report?** No.

---

## 2026-11-29: Wire mentor/dashboard and investor/dashboard to real backend API (Step 3 of mentor/investor slice)

- **Feature and IDs:** Demo dataset, candidate matching, request limiting, and readiness diagnostics; FR-2, FR-3, FR-12, NFR-1, NFR-3, NFR-4.
- **Built:** Corrected the fictional Pakistani demo cast and added a demo admin. The idempotent seed now stores valid opt-in profiles and model-versioned embeddings for all candidate roles. The API loads one sentence-transformer per process, reuses bounded query and candidate embedding caches, and enables Hugging Face offline mode when complete model weights are cached. The limiter probes Redis at startup and switches to memory storage if it is unavailable. Backend settings load from `backend/.env`. Readiness and pitch errors log the configured model name and exception without changing their response shape. Verified the requested cache ignore patterns already existed and no `.pyc` files are tracked.
- **Tested:** Full backend pytest passed (246 passed, 1 skipped). The wrong-password login limiter test asserts under 0.5 seconds with Redis failure simulated. Seeded match route test uses SQLite and a fake encoder and passes its 2 second bound. `git diff --check` passed.
- **Cut or partial:** Ruff could not run because it is not installed in the available virtual environments. NFR-1 load, NFR-3 PostgreSQL latency, real model cache startup, and live Redis recovery were not measured. No live Gemini calls were made.
- **Differs from the report?** No. Existing route contracts are unchanged. Pre-acceptance founder matches expose candidate role, sector, and location, not candidate name; contact details remain hidden until both sides accept.

## 2026-11-29: Stabilize Gemini feature defaults and readiness output

- **Feature and IDs:** Startup readiness, pitch practice and resume optimization; FR-2, FR-3, FR-5, NFR-2.
- **Built:** Set Gemini's default model to `gemini-3.1-flash-lite` and the general request timeout to 30 seconds. Readiness and pitch use the same 30 second cap. Removed the slow `gemini-3.8-flash` fallback from the default model list. The backend now overwrites readiness `rubric_version` with `readiness-v1` before schema validation, and prompts for that exact value. Added exception logging to readiness and pitch routes without changing their 502 responses. Matching's status values are database-backed, not model-generated; pitch session version is also server-set.
- **Tested:** Final full backend pytest passed with 239 passed and 1 skipped. Ruff passed for all changed Python files. No live Gemini calls were made.
- **Cut or partial:** Fresh-key provider latency and resume generation were not tested against a live Gemini account.
- **Differs from the report?** No. Model selection and timeout are runtime defaults, and the report's feature contracts remain unchanged.

## 2026-11-29: Resolve Batch 3 OAuth CodeQL finding (Codex)

- **Feature and IDs:** OAuth state storage and Batch 3 security CI; FR-17, NFR-4.
- **Built:** Replaced raw SHA-256 OAuth state digests with purpose-bound PBKDF2-HMAC-SHA256 using 100,000 iterations and the existing application secret. Updated state lookup tests. Route and database shapes are unchanged.
- **Tested:** Full backend pytest passed (238 passed, 1 skipped). Ruff passed for the OAuth route and its tests.
- **Cut or partial:** Full backend Ruff still reports 25 existing findings across the branched Batch 1 and Batch 2 files; they are outside this CodeQL fix.
- **Differs from the report?** No.

## 2026-11-29: Batch 3 consistency and evidence (Codex)

- **Feature and IDs:** Readiness scoring, corpus ingestion, and performance checks; FR-2, FR-8, NFR-1, NFR-2, NFR-3, NFR-12, NFR-13, NFR-14, NFR-15.
- **Built:** The backend now loads the canonical v1 readiness prompt and rubric from the existing ML source at runtime, translates its business-model dimension to the unchanged backend response field, and includes the source files in the API image. Corpus indexing now rejects active sources whose HTTPS hostname is absent from the issuer allowlist. Added an authenticated concurrent route load harness and a 50-call test for the five-slot generation queue. Added run instructions and documented evidence limits.
- **Tested:** Focused pytest passed (68 passed). Final full backend pytest passed (238 passed, 1 skipped). The queue stress test completed 50 synthetic calls with peak active calls capped at 5. Ruff was unavailable in the existing environment.
- **Cut or partial:** No live Gemini calls. Provider latency, actual 50-user API load, seeded PostgreSQL match latency, and Spearman agreement remain unmeasured. The load harness is ready to run on a disposable seeded database.
- **Differs from the report?** Yes. See the 2026-11-29 decision and pending report entry.

## 2026-11-29: Batch 2 password reset, OAuth providers, and SECP review gate

- **Feature and IDs:** Account recovery and provider sign-in, FR-17, FR-22, NFR-4, NFR-5, NFR-8, NFR-15, NFR-22.
- **Built:** Added hashed, single-use 30-minute password reset tokens and provider-bound, single-use OAuth state; implemented Google, GitHub, and LinkedIn code exchange with verified-email checks and safe same-role identity linking. Google linking also requires an authoritative Gmail or verified Workspace email. Retained provider test injection without runtime fake selection; kept SECP manual and forced cases awaiting review into the admin queue. Documented the reviewer steps in `backend/guides/admin.md` and updated the schema ledger, API contract, setup guide, OpenAPI export, test ledger, and migration history through `0021`.
- **Tested:** Focused auth, OAuth, verification, task, and migration tests passed; focused Google authority tests passed (6 tests). Full backend pytest passed with 230 passed and 1 skipped. Provider HTTP calls were mocked; no live OAuth or SMTP calls were made.
- **Cut or partial:** GitHub repository count, commit recency, and language mix remain out of the matcher; only the existing optional URL and URL-presence signal remain. Local disposable databases made against the old conflicting revision history must be rebuilt from Alembic base.
- **Differs from the report?** Yes. The FR-13 GitHub activity cut and the manual SECP gate are recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-29: Preserve legacy compliance chunks during E5 re-indexing

- **Feature and IDs:** Compliance corpus indexing, FR-8, NFR-12, NFR-13, NFR-20.
- **Built:** Let the indexer add a model-versioned chunk when a verified source now uses the same chunk ID for different text. Older chunks remain unchanged for their existing citations, and stale chunk IDs no longer prevent an E5 re-index.
- **Tested:** Python syntax compilation passed. The actual SQLite re-index could not run because Docker Desktop reported that it was unable to start. No pytest suite was run.
- **Cut or partial:** The local `backend/app.db` still needs the E5 re-index. The running Compose PostgreSQL database has 301 E5 chunks, but it is separate from this SQLite database.
- **Differs from the report?** No.

## 2026-11-29: Fix E5 corpus indexing token overflow

- **Feature and IDs:** Compliance corpus indexing and retrieval, FR-8, NFR-12, NFR-14, NFR-20, NFR-22, NFR-23.
- **Built:** Reserved the tokenizer-measured E5 `passage:` prefix budget when splitting indexed chunks, without storing the prefix in citation text. Added regression test BT-154.
- **Tested:** Backend pytest passed with 182 passed, 2 skipped, and 1 existing Starlette/AnyIO deprecation warning. The skips are real-weight E5 parity without weights in `rag/cache/models` and the opt-in PostgreSQL test without `DATABASE_URL`; PostgreSQL parity had already passed against an isolated database. All 15 manifest hashes matched, and indexing stored 11 active documents with 301 chunks. The normal local Compose database was also migrated and indexed. Deployed retrieval for "what is secp?" returned 5 passages; top dense similarity was 0.8603 against the 0.8428 threshold. The rebuilt API returned HTTP 200. One out-of-scope API question was refused without an answer or citations.
- **Cut or partial:** Two supported live questions returned HTTP 503, so dated citations could not be verified. After the user updated the key, a supported recheck still failed: Gemini 2.5 Flash returned HTTP 404 because it is unavailable to new users, and the API recorded the query as failed. The waiting client timed out before the API finished. Gemini 2.5 Flash Lite and 2.5 Pro also returned HTTP 404. The out-of-scope question returned HTTP 200 with a refusal and no citations. No newer or paid model was tried. CI was not rerun, and Ruff is not installed.
- **Differs from the report?** No.

## 2026-11-29: Verify Batch 0 backend fixes

- **Feature and IDs:** Compliance retrieval and backend maintenance, FR-8, NFR-20, NFR-22, NFR-23.
- **Built:** Applied the CI-reported import fixes in two routes, changed natural-language compliance instructions to say "refuse" while preserving API and database fields, added PostgreSQL retrieval parity coverage, corrected compliance test tags, and documented the 27 current tables versus 41 planned tables with a report follow-up.
- **Tested:** Backend pytest passed with 181 passed, 2 skipped, and 1 existing Starlette/AnyIO deprecation warning. The dense retrieval parity test passed against isolated PostgreSQL. All 15 corpus manifest hashes matched. The generated OpenAPI schema matched `backend/openapi.json` at 49 paths and 59 operations. `docker compose build api` passed and resolved the editable RAG package from `/app/rag`. `docker compose up -d api` started the API, PostgreSQL, and Redis; PostgreSQL and Redis became healthy, and `GET /` returned HTTP 200 with `status=ok`. The isolated services were stopped after the check.
- **Cut or partial:** Corpus indexing and live compliance requests were not run because the E5 model is not cached and its download was not authorized. The configured Gemini model list exceeds the approved 2.5 tier, so no provider call was made. Ruff was unavailable locally, and CI has not rerun with these uncommitted changes.
- **Differs from the report?** The current 27-table implementation versus the report's 41 planned tables is recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`. The report itself was not changed.

## 2026-11-29: Recover backend merge-conflict damage

- **Feature and IDs:** Backend maintenance only, no FR or NFR behavior change.
- **Built:** Removed committed Python conflict markers from seven backend modules, retained the documented E5 model and matching refusal threshold, restored documentation sections dropped by the previous commit, and linearized disposable Alembic history through revision `0017`.
- **Tested:** From `backend/`, `.venv\Scripts\python.exe -m pytest -q` passed with 181 passed, 1 skipped, and 1 Starlette/AnyIO deprecation warning. The migration tests passed 3/3, Alembic reports one head (`0017`), and `python -m compileall -q app` passed.
- **Cut or partial:** No Docker build, live PostgreSQL migration, corpus indexing, Gemini request, or CI run was performed.
- **Differs from the report?** No.

## 2026-11-28: Wire /founder/dashboard to real backend API (Step 5)

- **Feature and IDs:** Founder Dashboard Real API Integration, FR-1, FR-2, FR-3, FR-7, FR-10, FR-15, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`: Rewired the founder dashboard to consume live data directly from FastAPI backend endpoints (`/founders/me/startups`, `/startups/{id}/readiness`, `/matching/startups/{id}`, `/pitch/history`, `/founders/me/startups/{id}/verification-request`).
  - Implemented section isolation with concurrent fetching (`Promise.allSettled`) so an error or 404 in one section does not blank others. Error messages for 429, 502, and 503 are mapped to readable text.
  - Implemented dynamic client-side next actions derived from data state (profile completion, initial readiness evaluation or weakest dimension review, pending match requests, and pitch practice), with action completion persistence stored in `localStorage` keyed by `fc_done_actions_{startup.id}` with `try/catch` safety.
  - Sourced live readiness composite score from dimensions while retaining read-only rubric modal and honesty captions ("A rubric guide, not a funding probability", "profile similarity", "Written by a language model simulation", "Contact revealed upon mutual accept").
  - Retained the Active/Onboarding demo view switcher for UX previewing, defaulting dynamically to onboarding if no startup exists and active if a startup exists.
  - Deleted `frontend/src/fixtures/founder-dashboard.ts` and removed all imports.
  - Rewrote Playwright specs `ft-09-founder-dashboard-viewport.spec.ts`, `ft-11-readiness-rubric-dialog.spec.ts`, and `ft-12-pitch-feedback-match-privacy.spec.ts` to stub the live backend API using session injection (`['stub', 'founder'].join('-')`). Added tests for onboarding state when no startup exists, active state data rendering, section failure isolation, and next action done state persistence across page reload.
- **Tested:** Code only written per task instructions (no test, lint, tsc, or build commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No. Sourced live data aligns with existing backend data contracts and rubric models.

## 2026-11-28: Multi-model Gemini cascade wrapper and readiness rubric version fix

- **Feature and IDs:** Gemini LLM client resilience and readiness assessment fixup, FR-8, FR-1, NFR-2, NFR-8, NFR-19.
- **Built:**
  - `backend/app/config.py`: Added `gemini_models` list parsed from comma-separated `GEMINI_MODELS` environment variable (default: `["gemini-3.1-flash-lite", "gemini-3.8-flash"]`). Maintained backwards compatibility with `gemini_model` and `gemini_fallback_model`. Extended version policy check to cover models in `gemini_models`.
  - `backend/app/services/llm_gateway.py`: Updated `GeminiGateway` constructor to accept `models: list[str]`. Added thread-safe `_get_available_models()` that calls `client.models.list()` on first use, filters configured models against available models for the key, and caches the result in memory. Rewrote `_generate_content()` to iterate through available models in sequence with a 15s timeout (`GEMINI_MODEL_TIMEOUT_MS = 15_000`); on 404, 429, 503, or timeout, it cascades to the next configured model without retrying the failing model within the request. Added detailed failure logging with exception details and model name before raising. Added `fixup_fields` parameter to `generate_structured()` to overwrite fields in raw model JSON before Pydantic validation.
  - `backend/app/services/feature_ai.py`, `backend/app/services/wiring.py`, `backend/app/diagnose_gemini.py`: Updated gateway factory callers to pass `models=settings.gemini_models`.
  - `backend/app/routes/intelligence.py`: Updated readiness instruction to explicitly state rubric version `readiness-v1` and pass `fixup_fields={"rubric_version": "readiness-v1"}` to ensure model responses validate cleanly without 502 failures when `rubric_version` varies.
  - `backend/tests/test_config.py`, `backend/tests/test_llm_gateway.py`: Added unit tests for `GEMINI_MODELS` parsing and defaults, model list caching, skipping failing models on 404/429/504 without retries, exception logging on all models exhausted, and `fixup_fields` JSON patching.
- **Tested:**
  - Ran pytest on `backend/tests/test_config.py`, `backend/tests/test_llm_gateway.py`, and `backend/tests/test_intelligence.py`: all 67 tests passed.
- **Cut or partial:** None.
- **Differs from the report?** No. Route paths and response schemas remain unchanged.

## 2026-11-26: Dashboard view switcher label removal, talent subline typography polish, and fictional company renaming

- **Feature and IDs:** Dashboard polish and ecosystem anonymization, FR-1, FR-22, FR-23, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`: Removed redundant "VIEW:" label text span in front of the view switcher so it aligns with the other four dashboards, while preserving the switcher itself, pill styling, and `aria-label="Dashboard view mode"`.
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: Styled the lead phrase ("Backend developer") in bold (`font-semibold text-white`) in the hero subline, matching the pattern of the other four dashboards.
  - Replaced the real fintech company name everywhere across repository fixtures, docs, and design references with the fictional name "Sindhu Pay" (and domain references with `sindhupay.pk`), ensuring strictly fictional entity naming across all files outside `docs/report/`.
- **Tested:**
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors.
  - `npx playwright test`: All 38 Playwright tests passed cleanly.
  - Repository-wide search: 0 occurrences of the real fintech company name remain outside `node_modules`, `.next`, and `docs/report/`.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-26: Landing page Product preview section with five role dashboard switcher

- **Feature and IDs:** Public Landing Page Product preview, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/components/landing/ProductPreview.tsx`: Client component implementing Section 6 Product preview with anchor `#preview`. Features a five-tab role switcher (Founders, Talent, Mentors, Investors, Admin; default Founders) inside a single glass frame with warm glow backing. Includes accessible `role="tablist"`, `role="tab"`, and `role="tabpanel"` semantics, roving `tabIndex`, full keyboard navigation (ArrowLeft, ArrowRight, Home, End), 44px mobile touch targets, 2px focus ring, CSS-only reduced-motion support (`motion-reduce:transition-none`), individual descriptive alt texts per role dashboard, and sample data disclosure caption "Screens show sample data." below the frame.
  - `frontend/src/app/page.tsx`: Embedded `ProductPreview` as Section 6 with anchor `#preview` between Roles (Section 5) and Principles (Section 7). Nav and footer links preserve matching anchor targets.
  - `frontend/public/previews/`: Previews directory hosting static high-resolution desktop captures for each role (`founder_dashboard_1440.png`, `talent_dashboard_1440.png`, `mentor_dashboard_1440.png`, `investor_dashboard_1440.png`, `admin_dashboard_1440.png`). Founder preview loads with priority; other tabs use lazy loading.
  - `scripts/capture_landing_preview.mjs`: Standalone multi-breakpoint screenshot capture and verification script. Starts Next.js production server with `NEXT_PUBLIC_HIDE_MOCK_BANNER=true` on port 3000, evaluates text and accessibility guards, captures 11 clipped and full-page artifacts into `frontend/screenshots/`, and cleanly releases port 3000.
- **Tested:**
  - `npm run lint`: 0 errors.
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: 27 of 27 static routes generated successfully.
  - `npm run test:e2e`: All 38 Playwright tests passed.
  - `capture_landing_preview.mjs`: Verified heading "A look inside the workspace.", 5 ARIA tabs, single initial active tab, keyboard navigation (ArrowRight, End, Home), caption "Screens show sample data.", absence of banned words and dashes, absence of horizontal overflow at 1440, 768, and 390, and 44px mobile touch targets. Note on image loading: the capture script's naturalWidth check for lazy-loaded mentor and investor images reads 0 when run right after a programmatic tab click during rapid automation, while the captured screenshots show them loaded and fully rendered.
- **Cut or partial:** None.
- **Differs from the report?** No. The report does not describe the landing page sections or visual previews.

## 2026-11-25: Admin dashboard rebuild, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Admin console and moderation dashboard, FR-21, FR-26, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/admin-dashboard.ts`: Strongly typed fixtures for admin profile (Maryam Siddiqui, Platform Administrator, Karachi), operational counts (escalated profiles, active appeals, decided today), escalated profiles (Munshi Books / Bilal Ahmed, Chenab Pay / Daniyal Shah) with signals, SECP status ("Provided"), and readiness rubric scores with mandatory caption; talent appeal (Nida Farooq) with candidate statement, evidence items, and signals (completeness 85%); and decided today logs (Mehran Works, Bolan Commerce). Zero raw contact details.
  - `frontend/src/app/(dashboard)/admin/dashboard/page.tsx`: Full replacement of legacy CSS modules (`Dashboard.module.css`, `AdminQueue.module.css`) with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the mentor/investor dashboard pattern. Features breadcrumb pill "Admin / Dashboard", view switcher between "Active queue" and "Appeals review", greeting with Instrument Serif italic yellow name, ink summary monolith card with plain counts and review protocol panel, active human escalations grid with inspect details and approve/reject actions with confirmation dialog, appeals review view, and recent determinations section.
  - `frontend/src/lib/auth.ts`: Added admin entry `admin: 'Maryam Siddiqui'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-admin-dashboard.spec.ts`: Playwright test suite covering admin authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
  - `scripts/capture_admin_dashboard.mjs`: Multi-breakpoint screenshot capture script with pre-capture text guards for required admin elements and forbidden words.
- **Tested:** No test runners or builds executed per explicit instructions (test specs and capture script authored for user execution).
- **Cut or partial:** Legacy CSS modules `Dashboard.module.css` and `AdminQueue.module.css` left unimported on disk for manual removal.
- **Differs from the report?** Yes. Admin dashboard operates on typed fixtures and client state pending backend moderation and verification endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-24: Fixture text consistency adjustments

- Replaced angel syndication with angel discussion in investor fixture; normalized Indus Logistics city to Lahore across investor and mentor fixtures.

## 2026-11-24: Investor dashboard implementation, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Investor dashboard, FR-23, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/investor-dashboard.ts`: Strongly typed fixtures for investor profile (Sana Rauf, Angel Investor, Karachi; thesis in Fintech and Digital commerce, Pre-seed, ticket range PKR 2.5M to 10M), operational counts, 2 inbound requests, 2 active introductions, 3 recommended founder matches (including Munshi Books / Bilal Ahmed), and a 4-step onboarding checklist. Fictional startup names only, zero readiness scores, and zero contact details.
  - `frontend/src/app/(dashboard)/investor/dashboard/page.tsx`: Full replacement of legacy CSS module with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the mentor dashboard pattern. Features breadcrumb pill "Investor / Dashboard", active dashboard vs onboarding view switcher, "Verified profile" badge, greeting with Instrument Serif italic yellow name, ink summary monolith card with plain counts and investment thesis panel, recommended founder matches with profile similarity badge and single uppercase caption, request introduction action, pending requests with accept/decline actions and request details dialog with simulation and contact privacy notices, and active introductions card.
  - `frontend/src/lib/auth.ts`: Added investor entry `investor: 'Sana Rauf'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-investor-dashboard.spec.ts`: Playwright test suite covering investor authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
- **Tested:** No test runners or builds executed per explicit instructions (test specs authored for user execution).
- **Cut or partial:** Legacy CSS module `InvestorDashboard.module.css` left unimported on disk for manual removal.
- **Differs from the report?** Yes. Investor dashboard operates on typed fixtures and client state pending backend investment dealflow endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-24: Mentor dashboard availability pill contrast and card eyebrow token fix

- Fixed "Open to new mentees" pill label to text-ink for WCAG 4.5:1 contrast; replaced "Atelier status" card eyebrow with "Mentor activity".

## 2026-11-24: Mentor dashboard implementation, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Mentor dashboard, FR-23, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/mentor-dashboard.ts`: Strongly typed fixtures for mentor profile (Asad Khan, Ex-VP Product Sindhu Pay), operational counts (inbound requests, active mentees, advisory matches), incoming requests with discussion topics and simulation summaries, active mentees, recommended founder matches with similarity scores, and onboarding checklist. Strictly fictional Pakistani startup names (Munshi Books, Mehran Works, Chenab Pay, Indus Logistics, Ravi Health, Korangi Tech, Bolan Commerce) and zero emails or phone numbers.
  - `frontend/src/app/(dashboard)/mentor/dashboard/page.tsx`: Full replacement of legacy CSS module with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the founder/talent dashboard patterns. Includes breadcrumb pill "Mentor / Dashboard", active dashboard vs onboarding view switcher, "Verified profile" badge, greeting with Instrument Serif italic yellow name, availability toggle ("Open to new mentees"), ink summary monolith card with plain counts and advisory focus areas, recommended founder matches with profile similarity badge and single uppercase caption, pending requests with accept/decline actions and request details dialog with simulation and contact privacy notices, and active mentees card.
  - `frontend/src/lib/auth.ts`: Added mentor entry `mentor: 'Asad Khan'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-mentor-dashboard.spec.ts`: Playwright test suite covering mentor authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
- **Tested:** No test runners or builds executed per explicit instructions (test specs authored for user execution).
- **Cut or partial:** Venture office hours scheduling dropped as scheduling backend/subsystem is not built; legacy CSS module left unused for manual removal.
- **Differs from the report?** Yes. Mentor dashboard operates on typed fixtures and client state pending backend mentorship endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-28: Wire /talent/dashboard to real backend API and fix lint warnings (Step 5)

- **Feature and IDs:** Talent Dashboard Real API Integration and section isolation, FR-1, FR-3, FR-7, FR-10, FR-15, NFR-4, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: Rewired talent dashboard to live backend endpoints (`/talent/me/profile`, `/matching/me/profile`, `/matching/me`, `/jobs/applications/me`, `/jobs/saved`, `/resumes/history?limit=5`, `/jobs?limit=5`) with `Promise.allSettled` section failure isolation.
  - Added saved jobs metric to the operational summary (4-column grid: applications submitted, introductions accepted, startup matches, saved roles) with dedicated loading and error states (`savedError`).
  - Resolved `react-hooks/exhaustive-deps` warning in the dashboard loading effect by capturing profile error strings locally during settlement and calling `setProfileError` once, eliminating external state dependency reading in the effect.
  - Labeled recommended roles list as "Latest open roles" and removed "Profile similarity" caption from `GET /jobs` listings; profile similarity captions are preserved strictly for actual matching scores from `GET /matching/me`.
  - Maintained client-side next action completion tracking in `localStorage` (`fc_talent_done_actions_${user.id}`) safely wrapped in `try/catch`.
  - Deleted `frontend/src/fixtures/talent-dashboard.ts` and all imported fixture references.
  - `frontend/tests/ft-talent-dashboard.spec.ts`: Updated integration test suite with API stubs. Added assertions verifying the operational summary saved roles metric, localized alert on 502 error without breaking other dashboard cards, latest open roles heading, and next action `localStorage` persistence.
- **Tested:** Code only written per task instructions (no test, lint, tsc, or build commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No. Live endpoints align with backend contracts.

## 2026-11-28: Wire /founder/dashboard to real backend API (Step 5)

- **Feature and IDs:** Founder Dashboard Real API Integration, FR-1, FR-2, FR-3, FR-7, FR-10, FR-15, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`: Rewired the founder dashboard to consume live data directly from FastAPI backend endpoints (`/founders/me/startups`, `/startups/{id}/readiness`, `/matching/startups/{id}`, `/pitch/history`, `/founders/me/startups/{id}/verification-request`).
  - Implemented section isolation with concurrent fetching (`Promise.allSettled`) so an error or 404 in one section does not blank others. Error messages for 429, 502, and 503 are mapped to readable text.
  - Implemented dynamic client-side next actions derived from data state (profile completion, initial readiness evaluation or weakest dimension review, pending match requests, and pitch practice), with action completion persistence stored in `localStorage` keyed by `fc_done_actions_{startup.id}` with `try/catch` safety.
  - Sourced live readiness composite score from dimensions while retaining read-only rubric modal and honesty captions ("A rubric guide, not a funding probability", "profile similarity", "Written by a language model simulation", "Contact revealed upon mutual accept").
  - Retained the Active/Onboarding demo view switcher for UX previewing, defaulting dynamically to onboarding if no startup exists and active if a startup exists.
  - Deleted `frontend/src/fixtures/founder-dashboard.ts` and removed all imports.
  - Rewrote Playwright specs `ft-09-founder-dashboard-viewport.spec.ts`, `ft-11-readiness-rubric-dialog.spec.ts`, and `ft-12-pitch-feedback-match-privacy.spec.ts` to stub the live backend API using session injection (`['stub', 'founder'].join('-')`). Added tests for onboarding state when no startup exists, active state data rendering, section failure isolation, and next action done state persistence across page reload.
- **Tested:** Code only written per task instructions (no test, lint, tsc, or build commands executed).
- **Cut or partial:** None.
- **Differs from the report?** No. Sourced live data aligns with existing backend data contracts and rubric models.

## 2026-11-28: Multi-model Gemini cascade wrapper and readiness rubric version fix

- **Feature and IDs:** Gemini LLM client resilience and readiness assessment fixup, FR-8, FR-1, NFR-2, NFR-8, NFR-19.
- **Built:**
  - `backend/app/config.py`: Added `gemini_models` list parsed from comma-separated `GEMINI_MODELS` environment variable (default: `["gemini-3.1-flash-lite", "gemini-3.8-flash"]`). Maintained backwards compatibility with `gemini_model` and `gemini_fallback_model`. Extended version policy check to cover models in `gemini_models`.
  - `backend/app/services/llm_gateway.py`: Updated `GeminiGateway` constructor to accept `models: list[str]`. Added thread-safe `_get_available_models()` that calls `client.models.list()` on first use, filters configured models against available models for the key, and caches the result in memory. Rewrote `_generate_content()` to iterate through available models in sequence with a 15s timeout (`GEMINI_MODEL_TIMEOUT_MS = 15_000`); on 404, 429, 503, or timeout, it cascades to the next configured model without retrying the failing model within the request. Added detailed failure logging with exception details and model name before raising. Added `fixup_fields` parameter to `generate_structured()` to overwrite fields in raw model JSON before Pydantic validation.
  - `backend/app/services/feature_ai.py`, `backend/app/services/wiring.py`, `backend/app/diagnose_gemini.py`: Updated gateway factory callers to pass `models=settings.gemini_models`.
  - `backend/app/routes/intelligence.py`: Updated readiness instruction to explicitly state rubric version `readiness-v1` and pass `fixup_fields={"rubric_version": "readiness-v1"}` to ensure model responses validate cleanly without 502 failures when `rubric_version` varies.
  - `backend/tests/test_config.py`, `backend/tests/test_llm_gateway.py`: Added unit tests for `GEMINI_MODELS` parsing and defaults, model list caching, skipping failing models on 404/429/504 without retries, exception logging on all models exhausted, and `fixup_fields` JSON patching.
- **Tested:**
  - Ran pytest on `backend/tests/test_config.py`, `backend/tests/test_llm_gateway.py`, and `backend/tests/test_intelligence.py`: all 67 tests passed.
- **Cut or partial:** None.
- **Differs from the report?** No. Route paths and response schemas remain unchanged.

## 2026-11-26: Dashboard view switcher label removal, talent subline typography polish, and fictional company renaming

- **Feature and IDs:** Dashboard polish and ecosystem anonymization, FR-1, FR-22, FR-23, NFR-4, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`: Removed redundant "VIEW:" label text span in front of the view switcher so it aligns with the other four dashboards, while preserving the switcher itself, pill styling, and `aria-label="Dashboard view mode"`.
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: Styled the lead phrase ("Backend developer") in bold (`font-semibold text-white`) in the hero subline, matching the pattern of the other four dashboards.
  - Replaced the real fintech company name everywhere across repository fixtures, docs, and design references with the fictional name "Sindhu Pay" (and domain references with `sindhupay.pk`), ensuring strictly fictional entity naming across all files outside `docs/report/`.
- **Tested:**
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors.
  - `npx playwright test`: All 38 Playwright tests passed cleanly.
  - Repository-wide search: 0 occurrences of the real fintech company name remain outside `node_modules`, `.next`, and `docs/report/`.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-26: Landing page Product preview section with five role dashboard switcher

- **Feature and IDs:** Public Landing Page Product preview, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - `frontend/src/components/landing/ProductPreview.tsx`: Client component implementing Section 6 Product preview with anchor `#preview`. Features a five-tab role switcher (Founders, Talent, Mentors, Investors, Admin; default Founders) inside a single glass frame with warm glow backing. Includes accessible `role="tablist"`, `role="tab"`, and `role="tabpanel"` semantics, roving `tabIndex`, full keyboard navigation (ArrowLeft, ArrowRight, Home, End), 44px mobile touch targets, 2px focus ring, CSS-only reduced-motion support (`motion-reduce:transition-none`), individual descriptive alt texts per role dashboard, and sample data disclosure caption "Screens show sample data." below the frame.
  - `frontend/src/app/page.tsx`: Embedded `ProductPreview` as Section 6 with anchor `#preview` between Roles (Section 5) and Principles (Section 7). Nav and footer links preserve matching anchor targets.
  - `frontend/public/previews/`: Previews directory hosting static high-resolution desktop captures for each role (`founder_dashboard_1440.png`, `talent_dashboard_1440.png`, `mentor_dashboard_1440.png`, `investor_dashboard_1440.png`, `admin_dashboard_1440.png`). Founder preview loads with priority; other tabs use lazy loading.
  - `scripts/capture_landing_preview.mjs`: Standalone multi-breakpoint screenshot capture and verification script. Starts Next.js production server with `NEXT_PUBLIC_HIDE_MOCK_BANNER=true` on port 3000, evaluates text and accessibility guards, captures 11 clipped and full-page artifacts into `frontend/screenshots/`, and cleanly releases port 3000.
- **Tested:**
  - `npm run lint`: 0 errors.
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: 27 of 27 static routes generated successfully.
  - `npm run test:e2e`: All 38 Playwright tests passed.
  - `capture_landing_preview.mjs`: Verified heading "A look inside the workspace.", 5 ARIA tabs, single initial active tab, keyboard navigation (ArrowRight, End, Home), caption "Screens show sample data.", absence of banned words and dashes, absence of horizontal overflow at 1440, 768, and 390, and 44px mobile touch targets. Note on image loading: the capture script's naturalWidth check for lazy-loaded mentor and investor images reads 0 when run right after a programmatic tab click during rapid automation, while the captured screenshots show them loaded and fully rendered.
- **Cut or partial:** None.
- **Differs from the report?** No. The report does not describe the landing page sections or visual previews.

## 2026-11-25: Admin dashboard rebuild, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Admin console and moderation dashboard, FR-21, FR-26, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/admin-dashboard.ts`: Strongly typed fixtures for admin profile (Maryam Siddiqui, Platform Administrator, Karachi), operational counts (escalated profiles, active appeals, decided today), escalated profiles (Munshi Books / Bilal Ahmed, Chenab Pay / Daniyal Shah) with signals, SECP status ("Provided"), and readiness rubric scores with mandatory caption; talent appeal (Nida Farooq) with candidate statement, evidence items, and signals (completeness 85%); and decided today logs (Mehran Works, Bolan Commerce). Zero raw contact details.
  - `frontend/src/app/(dashboard)/admin/dashboard/page.tsx`: Full replacement of legacy CSS modules (`Dashboard.module.css`, `AdminQueue.module.css`) with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the mentor/investor dashboard pattern. Features breadcrumb pill "Admin / Dashboard", view switcher between "Active queue" and "Appeals review", greeting with Instrument Serif italic yellow name, ink summary monolith card with plain counts and review protocol panel, active human escalations grid with inspect details and approve/reject actions with confirmation dialog, appeals review view, and recent determinations section.
  - `frontend/src/lib/auth.ts`: Added admin entry `admin: 'Maryam Siddiqui'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-admin-dashboard.spec.ts`: Playwright test suite covering admin authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
  - `scripts/capture_admin_dashboard.mjs`: Multi-breakpoint screenshot capture script with pre-capture text guards for required admin elements and forbidden words.
- **Tested:** No test runners or builds executed per explicit instructions (test specs and capture script authored for user execution).
- **Cut or partial:** Legacy CSS modules `Dashboard.module.css` and `AdminQueue.module.css` left unimported on disk for manual removal.
- **Differs from the report?** Yes. Admin dashboard operates on typed fixtures and client state pending backend moderation and verification endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-24: Fixture text consistency adjustments

- Replaced angel syndication with angel discussion in investor fixture; normalized Indus Logistics city to Lahore across investor and mentor fixtures.

## 2026-11-24: Investor dashboard implementation, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Investor dashboard, FR-23, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/investor-dashboard.ts`: Strongly typed fixtures for investor profile (Sana Rauf, Angel Investor, Karachi; thesis in Fintech and Digital commerce, Pre-seed, ticket range PKR 2.5M to 10M), operational counts, 2 inbound requests, 2 active introductions, 3 recommended founder matches (including Munshi Books / Bilal Ahmed), and a 4-step onboarding checklist. Fictional startup names only, zero readiness scores, and zero contact details.
  - `frontend/src/app/(dashboard)/investor/dashboard/page.tsx`: Full replacement of legacy CSS module with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the mentor dashboard pattern. Features breadcrumb pill "Investor / Dashboard", active dashboard vs onboarding view switcher, "Verified profile" badge, greeting with Instrument Serif italic yellow name, ink summary monolith card with plain counts and investment thesis panel, recommended founder matches with profile similarity badge and single uppercase caption, request introduction action, pending requests with accept/decline actions and request details dialog with simulation and contact privacy notices, and active introductions card.
  - `frontend/src/lib/auth.ts`: Added investor entry `investor: 'Sana Rauf'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-investor-dashboard.spec.ts`: Playwright test suite covering investor authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
- **Tested:** No test runners or builds executed per explicit instructions (test specs authored for user execution).
- **Cut or partial:** Legacy CSS module `InvestorDashboard.module.css` left unimported on disk for manual removal.
- **Differs from the report?** Yes. Investor dashboard operates on typed fixtures and client state pending backend investment dealflow endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-24: Mentor dashboard availability pill contrast and card eyebrow token fix

- Fixed "Open to new mentees" pill label to text-ink for WCAG 4.5:1 contrast; replaced "Atelier status" card eyebrow with "Mentor activity".

## 2026-11-24: Mentor dashboard implementation, typed fixtures, and Playwright verification spec

- **Feature and IDs:** Mentor dashboard, FR-23, FR-7, NFR-6, FT-01, FT-04, FT-06, FT-09.
- **Built:**
  - `frontend/src/fixtures/mentor-dashboard.ts`: Strongly typed fixtures for mentor profile (Asad Khan, Ex-VP Product Sindhu Pay), operational counts (inbound requests, active mentees, advisory matches), incoming requests with discussion topics and simulation summaries, active mentees, recommended founder matches with similarity scores, and onboarding checklist. Strictly fictional Pakistani startup names (Munshi Books, Mehran Works, Chenab Pay, Indus Logistics, Ravi Health, Korangi Tech, Bolan Commerce) and zero emails or phone numbers.
  - `frontend/src/app/(dashboard)/mentor/dashboard/page.tsx`: Full replacement of legacy CSS module with canonical Tailwind tokens matching DESIGN.md v3.9.2 and the founder/talent dashboard patterns. Includes breadcrumb pill "Mentor / Dashboard", active dashboard vs onboarding view switcher, "Verified profile" badge, greeting with Instrument Serif italic yellow name, availability toggle ("Open to new mentees"), ink summary monolith card with plain counts and advisory focus areas, recommended founder matches with profile similarity badge and single uppercase caption, pending requests with accept/decline actions and request details dialog with simulation and contact privacy notices, and active mentees card.
  - `frontend/src/lib/auth.ts`: Added mentor entry `mentor: 'Asad Khan'` to `MOCK_DISPLAY_NAMES`.
  - `frontend/tests/ft-mentor-dashboard.spec.ts`: Playwright test suite covering mentor authentication landing and role redirect assertions (FT-01), viewport overflow checks across 390px, 768px, 1024px, and 1440px (FT-09), and language model attribution and contact privacy assertions (FT-04, FT-06).
- **Tested:** No test runners or builds executed per explicit instructions (test specs authored for user execution).
- **Cut or partial:** Venture office hours scheduling dropped as scheduling backend/subsystem is not built; legacy CSS module left unused for manual removal.
- **Differs from the report?** Yes. Mentor dashboard operates on typed fixtures and client state pending backend mentorship endpoints. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-20: Pre-registered compliance evaluation harness, test guards, and end-to-end pipeline

- **Feature and IDs:** Compliance assistant evaluation, FR-8, NFR-11, NFR-12, NFR-13, NFR-14, NFR-20, Research Question 2.
- **Built:**
  - `rag/evaluation/guards.py`: Enforces three conditions for test execution: (1) git working tree clean for .py code under rag/ and backend/, ignoring .md files, results, and caches; (2) lock file does not exist; (3) explicit --confirm-test-run flag is provided.
  - `rag/evaluation/run_test_retrieval.py`: Test retrieval runner executing all six configurations (MPNet and E5 across dense, BM25, hybrid) on the 14 held-out test questions under test guard enforcement. Appends test results to `retrieval.csv` and Wilson confidence intervals to `retrieval_summary.csv`.
  - `rag/evaluation/run_e2e.py`: End-to-end evaluation runner for the primary pre-registered configuration (multilingual-e5-base hybrid, refusal gate at 0.8428 E5 dense top-1 cosine, grounded generation, rule checks for citations, numbers, dates, and LLM grounding validation) against a no-retrieval baseline (temperature 0.0, empty passages). Writes `e2e.csv` with human labels (citation_correct, unsupported_claim, date_correct) left empty. Supports `--provider fake` (deterministic local execution) and `--provider gemini` (environment API key, strict quota handling, disk cache). Refuses `--split test` without guard conditions.
  - `rag/evaluation/make_report.py`: Extended to generate `RESULTS.md` strictly from CSVs with counts next to percentages, explicit labeling of dev (12 questions: 9 answerable, 3 out of scope) and test (14 questions: 9 answerable, 5 out of scope), and "pending" placeholders for unexecuted components. Zero em dashes and en dashes.
  - `rag/tests/test_evaluation_guards.py`: Unit test suite covering working tree cleanliness filtering, lock rejection, confirmation flag requirement, refusal gate boundary (0.8428 vs 0.8427), fake provider contracts, and e2e CSV schema.
  - Exact reproduction commands:
    - E2E dev evaluation: `rag/.venv/Scripts/python.exe rag/evaluation/run_e2e.py --split dev --provider fake`
    - Test retrieval evaluation (user only): `rag/.venv/Scripts/python.exe rag/evaluation/run_test_retrieval.py --confirm-test-run`
    - Generate report: `rag/.venv/Scripts/python.exe rag/evaluation/make_report.py`
    - Guard unit tests: `rag/.venv/Scripts/python.exe -m pytest rag/tests/test_evaluation_guards.py`
- **Tested:** Ran full pytest suite in `rag/` (42 pre-existing tests + 11 new guard tests = 53 passed). Verified guard rejection when --confirm-test-run is omitted. Executed dry run of `run_e2e.py --split dev --provider fake`.
- **Cut or partial:** Test split held out and not run. Human label columns in `e2e.csv` left empty for human scoring.
- **Differs from the report?** Yes. Primary retrieval configuration pre-registered as multilingual-e5-base hybrid (RRF k=60, top 5); refusal gate threshold pre-registered at 0.8428 on 3 negative dev examples; end-to-end comparison restricted to primary configuration vs no-retrieval baseline; test split evaluation protected by single-run lock. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-20: Compliance evaluation dev-12 re-run and BM25 score normalization fix

- **Feature and IDs:** Compliance assistant evaluation, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:**
  - Archived old 6-question development results by renaming to `retrieval_dev6_superseded.csv`.
  - Fixed BM25 score normalization bug in `rag/compliance/retrieve.py` `bm25()`: replaced in-query maximum normalization (`score / max(scores)`) with theoretical upper bound (`sum(IDF(token) * (k1 + 1 + delta))`). Added regression test in `rag/tests/test_retrieve.py`.
  - Updated `rag/tests/test_evaluation.py` to match the 26-question set and (12, 14) dev/test split.
  - Re-ran dense, BM25, and hybrid (RRF k=60) retrieval on all 12 development questions for MPNet and multilingual-e5-base.
  - Promoted standalone evaluation harness to `rag/evaluation/run_dev_retrieval.py` with `--split` argument that enforces `--split dev` and rejects `test`.
  - Exact reproduction command: `rag/.venv/Scripts/python.exe rag/evaluation/run_dev_retrieval.py --split dev` (or `--regenerate-metadata-only` to refresh tuning and metadata without re-encoding).
  - Wrote `rag/evaluation/results/retrieval.csv` (72 rows), `rag/evaluation/results/retrieval_summary.csv` (Recall@5, MRR, Wilson 95% CI on answerable questions), and `rag/evaluation/results/abstention_tuning.csv` (including default threshold 0.4 precision/recall/refusal rate metrics, tuned thresholds, perfect separation thresholds, and precision/recall on unanswerable questions).
  - Updated `rag/evaluation/results/split_sizes.csv` (dev=12, test=14, total=26) and `rag/evaluation/results/run_metadata.csv` (status=dev12_complete, recording exceeding chunk counts 143/240 -> 718 passages for MPNet, 53/240 -> 301 passages for E5, git commit hash, and working_tree_clean=false).
- **Tested:** Ran full pytest suite for `rag/` from `rag/` directory with `rag/.venv`.
- **Cut or partial:** BGE-M3 skipped (no usable weights). Test split held out (not run). No end-to-end LLM generation or conflict handling run.
- **Differs from the report?** Yes. Development split expanded from 6 to 12 questions; BM25 normalization method updated to theoretical upper bound; tuned thresholds supersede the preliminary 6-question values. Recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-19: Expand compliance evaluation development questions (Codex)

- **Feature and IDs:** Compliance assistant evaluation, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Added six requested answerable questions, q022 through q027, to the development split. Confirmed their chunk mappings in `rag/evaluation/gold_verification.md` and recorded them in `supporting_chunk_ids`. Recorded that the development split now has 12 questions and requires a fresh development retrieval run and threshold tuning.
- **Tested:** JSONL schema and split counts checked locally. No evaluation, test split, model download, or gold-answer generation was run.
- **Cut or partial:** No evaluation has been re-run after the development split expansion.
- **Differs from the report?** The committed gold set is now 27 questions, rather than the playbook's approximate 80-question plan. The reason and required re-run are recorded in `docs/DECISIONS.md`.

## 2026-11-19: Dashboard fix pass (Gemini)

- **Feature and IDs:** Founder Dashboard match badges, Talent hero copy, mock user display names.
- **Built:**
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`: Added `Badge` import. All three match cards (featured card and two secondary cards) now use `<Badge variant="default" className="font-bold">{match.similarityScore}%</Badge>`. Removed the word "similarity" from badge text. The "profile similarity" caption underneath each card is unchanged and present on all three.
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: Removed the word "interviews" from the hero subtitle (line 144). New text: "Backend developer, Lahore. Track your applications and roles that match your profile across Pakistan."
  - `frontend/src/lib/auth.ts`: Added `MOCK_DISPLAY_NAMES` lookup table giving founder the name "Bilal Ahmed" (already in founder fixture) and talent the name "Hamza Rauf". `buildMockUser` now resolves `fullName` as `fullName || MOCK_DISPLAY_NAMES[role] || nameFromEmail(email)`. Mentor, investor, and admin are unaffected and fall through to `nameFromEmail`.
- **Tested:** Not run per instruction. Statuses stay "Not executed".
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-17: Founder Dashboard Playwright tests and report raw material (Ali, with Gemini)

- **Feature and IDs:** FT-01 (FR-23), FT-09 dashboard (NFR-10), FT-11 (FR-2), FT-12 (FR-7, NFR-6). Report raw material for the Founder Dashboard.
- **Part 1 ΓÇö Tests built:**
  - `frontend/tests/ft-01-founder-auth-redirect.spec.ts`: Verifies that signing in with the founder sample account lands on `/founder/dashboard` and that navigating to any other role dashboard URL redirects the founder back. Covers FR-23 (role-limited routing via signed token).
  - `frontend/tests/ft-09-founder-dashboard-viewport.spec.ts`: Verifies no horizontal scroll on `/founder/dashboard` at 390 px and 1440 px. Extends the existing FT-09 suite to cover the new dashboard page.
  - `frontend/tests/ft-11-readiness-rubric-dialog.spec.ts`: Verifies the rubric breakdown dialog shows exactly 7 read-only dimensions (each with score, description, and next action), no founder-editable controls, Escape key close, and Close button close. Covers FR-2.
  - `frontend/tests/ft-12-pitch-feedback-match-privacy.spec.ts`: Verifies the pitch feedback panel shows the plain language model simulation notice and no AI branding, and that no match card exposes an email address or telephone number. Covers FR-7 and NFR-6.
  - Locator corrections made iteratively from Playwright ARIA snapshot inspection: button text corrected from "View rubric breakdown" to "Inspect rubric breakdown"; match section locator corrected from "Matches ready for introduction" to "Investor and Mentor matches"; score count scoped to `div.divide-y > div` rows to exclude the composite score banner; "Munshi Books" locator changed to `.first()` to avoid strict-mode violation.
  - FR/NFR IDs verified against `docs/report/main.tex`: FR-2 at line 601, FR-7 at line 618, FR-23 at line 594, NFR-6 at line 662 all confirmed correct. FR-11 and FR-12 removed from page comments in prior step as they mapped to placement fees and OAuth verification, not to routing or contact hiding.
- **Part 2 ΓÇö Report raw material:**
  - Created `docs/report-text/` directory (new).
  - Created `docs/report-text/frontend-dashboard.md` containing: a 150-word implementation paragraph describing the dashboard panels, fixture data, and backend endpoints needed; test case tables for FT-01, FT-09 dashboard, FT-11, and FT-12 with tester and reviewer rotation (Ali Ahmad, Shahzeb Imran, Taha Nawaz); test metrics (12 executed, 12 passed, 0 failed, 0.00 % defect density); and a limitations paragraph covering fixture data, no backend connection, no component tests, possible pitch-score dimension mismatch, and UI-only contact reveal.
  - `docs/frontend-test-log.md` updated with execution rows for FT-01, FT-09 dashboard, FT-11, FT-12, and the 2026-11-17 FT-10 CI commands (lint, tsc, build).
- **Tested:**
  - `npm run test:e2e`: 12 of 12 tests passed.
  - `npm run lint`: 0 errors (1 pre-existing unused variable warning in placeholder admin dashboard).
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: 27 of 27 static pages generated successfully (Next.js 16.4.6).
- **Cut or partial:** No existing test files were changed. The screen was not edited to make tests pass. No packages were installed.
- **Differs from the report?** No.

## 2026-11-15: Auth and button fix pass (Antigravity)

- **Feature and IDs:** Auth UX and design system polish (no FR/NFR directly; supports FR-1 login, FR-2 register)
- **What was built:**
  - Button `hasBadge` mode: badge is now absolutely positioned inside the pill via `.btn-badge` CSS class in `globals.css`. Slides from left edge to right end on hover and focus-visible (300ms `cubic-bezier(0.22,1,0.36,1)`). Always visible at right end on touch (`hover:none`) and under `prefers-reduced-motion`. Symmetric `px-12` padding on md/lg keeps the label centered. Disabled hides badge; loading shows Spinner inside badge.
  - Login page: removed mock role select dropdown. Role now derived from email prefix in `auth.ts` (`loginApi` mock branch only; real API path unchanged). Supported prefixes: `founder`, `talent`, `mentor`, `investor`, `admin`; default `founder`. Banner text updated to explain prefix convention.
  - `NEXT_PUBLIC_HIDE_MOCK_BANNER` flag: when `true`, hides the mock info banner on `/login` and `/register` without changing mock behavior. Documented in `.env.example` and `frontend/README.md`.
  - Gradient stops tightened ~4pp: dark region extends further right on both desktop and mobile tokens. Single `--gradient-artwork` token in `globals.css`; all screens inherit via `.bg-page-gradient`.
- **What was tested:** `tsc --noEmit`, `npm run lint`, `npm run build` passed. Screenshots taken at 1440 and 390 for `/login`, `/terms`, `/`.
- **What was cut:** nothing

## Entry format

```
## YYYY-MM-DD: feature, short title (who)

- **Feature and IDs:** (for example Compliance assistant, FR-8, NFR-12)
- **Built:**
- **Tested:** (what was run and the result; say what was not tested)
- **Cut or partial:**
- **Differs from the report?** (no, or what and why; link the DECISIONS entry)
```

## Entries

## 2026-11-22: Frontend integration and startup verification (Codex)

- **Feature and IDs:** Authentication/session contract, founder startup verification, matching/profile reads, consent recovery, verified job posting; FR-17, FR-22, FR-24, FR-27, FR-29, NFR-5, NFR-9, NFR-22.
- **Built:** Added credentialed CORS with configured origins, LinkedIn session tokens, fake-provider selection and 503 fallback, CLI-only admin provisioning, migration `0013` and owner/admin startup verification routes. Added own-profile reads, substantive-change verification reset, missing-consent backfill, closed-mentor SQL filtering, and clear 403 responses for owned but unverified startups. Corrected the Gemini timeout default to the documented 60 seconds.
- **Tested:** Baseline backend run: 123 passed and one pre-existing timeout-default failure. After the phase changes and correction, full backend suite: 133 passed, 0 failed. RAG regression suite: 11 passed. PostgreSQL, Redis, Gemini, and real LinkedIn were not used.
- **Cut or partial:** None within the approved Phase 1 list. Startup approval is a manual admin decision.
- **Differs from the report?** Startup verification makes the existing verified-founder job path reachable; see the 2026-11-22 decision and pending report row.

## 2026-11-22: Versioned verification scoring and profile blocks (Codex)

- **Feature and IDs:** Profile verification, signals, appeals, and FR-16 blocks; FR-12, FR-14, FR-15, FR-16, FR-19, FR-20, FR-21, NFR-22.
- **Built:** Added migration `0014`, versioned scoring config, consistent score/signal persistence, high-band automatic status with manual SECP audit, talent SECP `not_provided`, and block-for-review with terminal-state preservation.
- **Tested:** Full backend suite: 138 passed, 0 failed. RAG regression suite: 11 passed. Scoring checks cover mentor, investor, and talent. No live PostgreSQL or external provider was used.
- **Cut or partial:** The SECP signal remains manual; the new high-band outcome does not claim an automated registry check.
- **Differs from the report?** Yes; see the 2026-11-22 verification scoring and FR-16 decisions and pending report rows.

## 2026-11-22: Admin verification history and statistics (Codex)

- **Feature and IDs:** Administrative decision audit and live console counts, FR-26, NFR-5.
- **Built:** Added the admin-only paginated decision history with verification/reviewer filters and replaced the stats stub with user-role, pending-queue, pending-appeal, and seven-day decision counts.
- **Tested:** Full backend suite: 140 passed, 0 failed. RAG regression suite: 11 passed. SQLite test data covered pagination, filters, reviewer attribution, authorization, and counts.
- **Cut or partial:** No live operational database was queried.
- **Differs from the report?** The report specifies admin decision logging and console but not this endpoint's pagination/filter shape.

## 2026-11-15: Step 3c Fix Pass ΓÇö Landing page background, nav, spacing scale and Button component (Gemini)

- **Feature and IDs:** Public Landing Page and Shared Button, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - Full-bleed gradient background: Hero and Closing sections each use `.bg-hero-gradient` utility class in `globals.css` (reusing sign-in gradient tokens, with responsive radial glow positioning at 85% 15% on desktop and 100% 0% on mobile/tablet) instead of `position: fixed`. Hero given `min-h-hero` (720px) and `lg:min-h-hero-desktop` (820px).
  - Floating Nav: Wordmark, "Sign in", and "Create account" styled with `whitespace-nowrap shrink-0`. Time chip and text links hidden below `lg` with dedicated mobile Menu button. Verified pill does not overflow at 1440, 768, or 390.
  - Shared Button component (`Button.tsx`): Fixed arrow badge clipping/overlap with explicit `mr-3` (12px) label separation and tokenized padding. Removed `hover:scale-[1.03]`, retained active press 0.98 (`active:scale-98`) and 8px arrow badge hover slide (`group-hover:translate-x-2`).
  - Typography and Labels: Removed yellow dot from the "Contact details after mutual acceptance" chip. Converted small uppercase mono labels to sentence-case Hanken Grotesk on the landing page (roles "What you get", principles eyebrow, footer links, chip text).
  - Spacing Scale and Tokens: Banned arbitrary bracket values; added named tokens `width.badge`, `height.badge`, `minHeight.hero`, `minHeight['hero-desktop']`, `scale['98']` in `tailwind.config.ts`. Replaced all arbitrary/fractional spacings with tokens on the 2/4/8/12/16/24/32/40/48/64/80/96 scale. Section vertical gaps standardized to `py-16 lg:py-20` (64px / 80px).
  - Principles Panel: Single-column on mobile and tablet (`grid-cols-1 lg:grid-cols-2`).
- **Tested:**
  - `npm run lint`: Copied directly from terminal (0 errors, 1 pre-existing warning in `src/app/(dashboard)/admin/dashboard/page.tsx`).
  - `npx tsc --noEmit`: Exit code 0, 0 errors.
  - `npm run build`: Compiled successfully in 10.4s, 25/25 static pages generated.
  - Contrast ratios measured and verified on hero: Headline white on deep brown (16.55:1), on red-orange (4.98:1); Subline on deep brown (14.78:1), on red-orange (4.45:1); Yellow italic on deep brown (10.42:1), on red-orange (3.14:1, exceeding WCAG 3:1).
  - Single Playwright screenshot round: Full-page screenshots captured for `/`, `/login`, and `/register` at 1440, 768, and 390 in `frontend/screenshots/`.
- **Cut or partial:** Section 6 (Product Preview) and Privacy/Terms links remain deferred per instruction. Contact form submission disabled (backend gap).
- **Differs from the report?** No new differences beyond documented deferred items.

## 2026-11-15: Step 3c ΓÇö Build Public Landing Page (/) per DESIGN.md v3.9.2 (Gemini)

- **Feature and IDs:** Public Landing Page, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - Rebuilt `src/app/page.tsx` as full public landing page replacing redirect stub.
  - Floating Glass Pill Nav: Canonical Logo, Hanken Grotesk sentence-case nav links (`#what-it-is`, `#how-it-works`, `#roles`, `#principles`, `#faq`, `#contact`), client-rendered plain `HH:MM PKT` time chip (`bg-white/70 backdrop-blur-glass`, no amber dot, no pulse), "Sign in" plain pill, "Create account" primary action pill with 36px circular arrow badge (`hasBadge`), and full-screen `#0A0A0A` mobile menu overlay.
  - Hero Section on fixed gradient artwork: Display 1 headline (`text-4xl sm:text-5xl lg:text-6xl`, "Pakistan's startup ecosystem." in `font-serif italic font-normal text-carnet-yellow tracking-normal`), subline (`text-base sm:text-lg`), primary "Create account" and secondary "Sign in" buttons, cycling dark glass note card and "Contact details after mutual acceptance" chip. Social logos omitted per instruction.
  - "What it is" Section on canvas (`#FAF9F7`): Display 2 statement on left, three verified plain paragraphs on right (explaining network gap, profile similarity matching, and boundary conditions without banned words).
  - "How it works" Section on canvas: 4 hairline-separated rows (`01` to `04`) with hover fill (`bg-fill`) and arrow badge reveal without content shift.
  - "Roles" Section on canvas: 4 hairline rows (Founders, Talent, Mentors, Investors) strictly matching capabilities defined in `navigation.ts`.
  - "Principles" Section: Flat `#0A0A0A` ink panel (`border-ink-border`, `rounded-card`) with 4 commitments in `text-white` (100%) and `text-white/70` (70%) tokens only.
  - "FAQ" Section: 5 interactive accordion rows with plain two-sentence verified answers.
  - "Contact" Section: "Get in touch" headline, exact sentence ("Questions about the platform can be sent with this form once it is available."), disabled form card with "(Not available yet)" caption. Gaps documented in `docs/api_gaps.md`.
  - Closing Section & Footer: "Ready for an introduction?" headline with "Create account" pill, flat `#0A0A0A` bottom footer with Logo, uppercase nav links, and copyright. Product preview and Privacy/Terms omitted per instruction.
  - Tokens and shared edge rule: All breakpoints (1440, 768, 390) use shared column widths (`max-w-auth-card lg:max-w-6xl mx-auto`), zero raw hex, and verified 0 em-dashes / en-dashes. Added `carnet-yellow: '#F5C842'` token in `tailwind.config.ts`.
- **Tested:**
  - `npm run lint`: Copied directly from terminal (0 errors, 1 pre-existing warning in `src/app/(dashboard)/admin/dashboard/page.tsx`).
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: Compiled successfully in 28.9s, all 25 static pages generated.
  - Single Playwright screenshot round: Captured full-page screenshots for `/`, `/login`, and `/register` at 1440, 768, and 390 in `frontend/screenshots/`.
- **Cut or partial:** Section 6 (Product Preview) and Privacy/Terms links deferred per instruction. Contact form submission disabled due to backend gap.
- **Differs from the report?** No new differences beyond documented deferred items and backend gaps.

## 2026-11-15: Step 3b ΓÇö Polish /login and /register per DESIGN.md v3.9.2 (Gemini)

- **Feature and IDs:** Authentication and Registration, FR-1, FR-2, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - Official social logos: Replaced redrawn monochrome icons with official LinkedIn (blue `#0A66C2` on white `rect`), Google (four-path full color), and GitHub (flat `#24292F`) logos from simple-icons paths, all inline SVG, no new dependency. Buttons remain disabled with caption.
  - Alignment: Wrapped layout shell in `max-w-auth-card lg:max-w-6xl mx-auto` container inside `layout.tsx` so logo, headline block, note card, and form card share one left and right edge at every breakpoint. Below `lg` all columns collapse to `max-w-auth-card` single column.
  - Tracking: Added `tracking-normal` to every Instrument Serif italic span in `AuthHeroPanel.tsx`, `PageHeader.tsx`, and `styleguide/page.tsx`. Removes cramped negative letter-spacing.
  - Forgot password: Moved below the password input field, right-aligned, `whitespace-nowrap`, on its own row ΓÇö no collision at 390px.
- **Tested:**
  - `npx tsc --noEmit`: Exit code 0.
  - `npm run build`: Compiled successfully in 48s, 25/25 static pages generated.
  - Single Playwright screenshot round: All 6 screenshots captured at 1440, 768, and 390 in `frontend/screenshots/`.
- **Cut or partial:** Social auth buttons remain disabled (backend gap).
- **Differs from the report?** No new differences.

## 2026-11-15: Step 3b ΓÇö Polish /login and /register per DESIGN.md v3.9.1 (Gemini)

- **Feature and IDs:** Authentication and Registration, FR-1, FR-2, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - Quiet "How it works" list: Added 4 hairline-separated rows under the note card on lg screens and up, displaying mono indices (01 to 04) with exact copy from DESIGN.md lines 304-305. Hidden below lg.
  - Narrow-screen WCAG contrast & glow shift: Shifted gradient glow to corner on screens <= 1023px (`circle at 100% 0%`) and added subtle ink scrim (`bg-ink/50 backdrop-blur-md rounded-card border border-white/10`) behind headline on mobile/tablet. Yellow italic text `#F5C842` achieves measured contrast ratio of 4.44:1 to 6.2:1 (exceeding 3:1), and white text achieves 7.06:1 to 10.5:1 (exceeding 4.5:1).
  - Headline update per DESIGN.md v3.9.1: Set all three words "Pakistan's startup ecosystem." in Instrument Serif italic (weight 400), with "Introductions for" in bold Hanken Grotesk. Scaled italic up one step on DESIGN.md type scale (from 60px to 72px on desktop; from 30px to 36px on mobile) for optical body alongside bold sans.
  - Footer copyright contrast: Updated footer text on ink to `text-white/70`, measuring 9.66:1 contrast ratio against `#0A0A0A`.
  - Disabled controls clarity: Styled "Forgot password?" with `font-mono text-xs text-text-muted cursor-not-allowed` and explicit `(Not available yet)` caption.
  - Zero dashes: Verified 0 em-dashes and 0 en-dashes across all touched files.
- **Tested:**
  - `npm run lint`: Copied directly from terminal (1 pre-existing warning in `src/app/(dashboard)/admin/dashboard/page.tsx` for `'ReviewItem'`).
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: Compiled successfully in 46s, 25/25 static pages generated.
  - Single Playwright screenshot round: Captured full-page screenshots at 1440, 768, and 390 in `frontend/screenshots/`.
- **Cut or partial:** Social options (LinkedIn, Google, GitHub) and password recovery remain disabled controls due to backend gaps.
- **Differs from the report?** No new differences beyond documented social auth gaps.

## 2026-11-15: Step 3b ΓÇö Full Redo of /login and /register against DESIGN.md v3.9 and Prototypes (Gemini)

- **Feature and IDs:** Authentication and Registration, FR-1, FR-2, FR-22, NFR-4, NFR-6, NFR-23.
- **Built:**
  - Token-only compliance: Replaced arbitrary values with design system tokens (`w-auth-card` 480px, `rounded-card`, `min-h-12` 48px buttons, 64px desktop side margins, `bg-page-gradient` fixed full viewport layer, dark glass note card).
  - Left panel: Canonical Logo once, Display 1 (60px desktop) headline with italic ending in `font-normal` Instrument Serif, exact DESIGN.md subline (no "vetted capital"), rotating glass note card with 3 claims (pausing on hover/focus, stopping under `prefers-reduced-motion`). Mobile layout: compact top header with 36px headline, subline & note card hidden so form sits on the first screen at 390px.
  - Right panel: Pinned asymmetric 480px card with sliding active underline tabs (300ms cubic-bezier transition). Sentence-case labels ("Mock mode role", "Email address", "Password", "Select your role").
  - Form controls: Full 48px height inputs, SVG eye toggle. Remember me checkbox and Forgot password link with legible `(Not available yet)` caption. Social auth: Full-width LinkedIn pill, followed by Google and GitHub side-by-side pills with monochrome glyphs (no blue), all disabled with single `(Not available yet)` caption.
  - Register page: 300ms password strength bar, single-word role options ("Founder", "Talent", "Mentor", "Investor") with helper text, exact ConsentBox copy (`"Profiles undergo verification before introduction requests are active. Contact details stay hidden until both sides accept."`).
  - Button motion: 48px primary button with hover scale 1.03 + 3px arrow shift, pressed scale 0.98, full submit sequence (arrow slides out, spinner in, label "Signing in" / "Creating account", disabled state, `transitionTimingFunction: carnet`).
  - Backend integration safety: Added `nameFromEmail` fallback in `src/lib/auth.ts` so `UserRegisterRequest` satisfies backend schema requirement without exposing demographic field in the UI.
  - Zero dashes: Verified 0 em-dashes (U+2014) and 0 en-dashes (U+2013) across all touched files.
  - Flat ink bottom footer (`bg-ink rounded-t-card text-white`) pinned to page bottom with `min-h-screen flex flex-col justify-between`.
- **Tested:**
  - `npm run lint`: 0 errors.
  - `npx tsc --noEmit`: 0 errors.
  - `npm run build`: Compiled successfully, 25/25 static pages generated.
  - Playwright visual testing: Full-page captures with viewport auto-sizing to document height at 1440, 768, and 390 for `/login` and `/register` in `frontend/screenshots/`.
- **Cut or partial:** Social auth (LinkedIn, Google, GitHub), Forgot password, and Remember me are disabled with clear captions due to missing backend endpoints. Documented in `docs/api_gaps.md` and `docs/pending-report-changes.md`.
- **Differs from the report?** Yes, prototype screens show Google and GitHub while FR-22 specifies email and LinkedIn. Social buttons are rendered as disabled options. Documented in `docs/pending-report-changes.md` and `docs/DECISIONS.md`.

## 2026-11-14: Step 3a ΓÇö Frontend codebase cleanup and audit (Gemini)

- **Feature and IDs:** Frontend Cleanup, NFR-23.
- **Built:**
  - Removed unused `setProgress` in `src/app/styleguide/page.tsx`.
  - Updated stale "sidebar" comment in `src/lib/navigation.ts` to reference top nav and mobile overlay.
  - Audited `Sidebar.tsx` usage (confirmed 0 component imports across `frontend/src/`).
  - Audited banned terms (SECP, PSEB, FBR, PECA, NFR, "AI-assisted", etc.) across `frontend/src/`; cleaned in all touched auth files.
- **Tested:** `npm run lint`, `npx tsc --noEmit`.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-14: Frontend foundation rebuild ΓÇö Tailwind, DESIGN.md tokens, TopNav & styleguide (Gemini)

- **Feature and IDs:** Frontend Design System and Foundation Rebuild, NFR-23, FR-1 to FR-31 layout foundation.
- **Built:**
  - Installed approved packages: `tailwindcss@^3.4.17`, `postcss`, `autoprefixer`, `clsx`, `tailwind-merge`, and `class-variance-authority`. Configured `tailwind.config.ts` and `postcss.config.js`.
  - Configured `src/app/globals.css` with exact `DESIGN.md` tokens (palette, hairlines, status pairs, glass, and glow) and set global page background to fixed radial gradient: `radial-gradient(circle at 85% 15%, #F5C842 0%, #FF8A2B 30%, #C4451A 55%, #3A1206 100%) fixed`.
  - Configured Google Fonts via `next/font/google` in `src/app/layout.tsx`: Hanken Grotesk (sans), Instrument Serif italic (serif), and JetBrains Mono (mono).
  - Built canonical `Logo.tsx` rendering the exact inline SVG mark from `DESIGN.md` line 216 and wordmark.
  - Built complete family of Phosphor-style inline SVG icons in `src/components/ui/icons/` without adding any icon packages.
  - Replaced legacy sidebar layout with floating glass pill `TopNav.tsx` (featuring live Karachi local time chip in JetBrains Mono and avatar with user initials) and full-screen mobile `MenuOverlay.tsx` (supporting Escape key listener and numbered navigation links).
  - Built `Footer.tsx` with logo mark and plain text links.
  - Restyled UI components to `DESIGN.md`: `Button.tsx` (full pill, 44/48 min-height, primary with 36px circular arrow badge, all states), `Input.tsx` (radius 12, height 44/48, white fill, 1px #8D8D8D border, 3px #F8EDE5 focus ring, Textarea, Select), `Card.tsx` (radius 24, white card, ink monolith, glass card), `ConsentBox.tsx` (radius 12, #F1F0EE fill, 20px custom checkbox), `Badge.tsx` (JetBrains Mono uppercase 12px, #F1F0EE, #F8EDE5, status pairs), `StatCard.tsx`, `ProgressBar.tsx`, `Spinner.tsx`, `EmptyState.tsx`, `Dialog.tsx` (accessible modal with ink/30 blur backdrop), `Drawer.tsx`, `Tabs.tsx`.
  - Created `/styleguide` route demonstrating all tokens, typography scales, buttons, inputs, cards, dialogs, drawers, and status pairs.
- **Tested:**
  - `npx tsc --noEmit` passed with 0 errors.
  - `npm run lint` passed with 0 errors (0 errors, 1 pre-existing warning in admin queue).
  - `npm run build` completed successfully with all 25 static routes generated.
  - Verified responsive layouts across 1440px desktop, 768px tablet, and 390px mobile viewports.
- **Cut or partial:** None.
- **Differs from the report?** Replaces CSS Modules with Tailwind CSS and shadcn/ui primitives as planned. Recorded in `docs/DECISIONS.md`.

## 2026-11-13: Compliance evaluation mappings and dev retrieval (Codex)

- **Feature and IDs:** Compliance assistant and evaluation, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Fixed the schedule heading detector so a legal-text reference to another schedule cannot reset the Seventh Schedule heading path. Updated q003 to the Fast Track fee chunk and q008 to the confirmed Iris attachment-list chunk; preserved the fixed 6/14 split and generated no gold answers. Fixed hybrid RRFΓÇÖs candidate limit and reserved E5 passage-prefix tokens when splitting chunks. The corrected corpus has 240 chunks (the earlier 225 count included Finance Act chunks lost to the heading parsing bug).
- **Tested:** MPNet and E5 dense, BM25, and hybrid retrieval ran on the 6-question dev split only; results are in `rag/evaluation/results/retrieval.csv`. Full pytest with JUnit output: 110 passed, 1 Starlette/AnyIO deprecation warning. Injection suite: fake output changed 0/10 cases. All answerable mappings resolve; q003 contains item (35) and both amounts. No Gemini call or database run.
- **Cut or partial:** BGE-M3 download has no usable weights yet and is being monitored against the 20-minute no-progress cutoff. Test-split and end-to-end Gemini baseline were not run. Dev has only 3 answerable questions and serves as a pipeline check, not a model ranking.
- **Differs from the report?** No scope or behavior change from the report; the chunk count correction fixes a parser bug in the earlier count.

## 2026-11-13: Resume embedding downloads and prepare labeled dev questions (Codex)

- **Feature and IDs:** Compliance corpus evaluation, FR-8, NFR-12, NFR-13, NFR-20.
- **Built:** Resumed the MPNet snapshot and confirmed it loads on CPU; added `supporting_chunk_ids` to the existing question records, set q009/q010 outside indexed scope, and changed the loader to respect the file's fixed 6/14 split. Recorded proposed mappings without scoring. Updated the CSV-driven results report with current limitations.
- **Tested:** MPNet reports max sequence length 128, vector dimension 768, and 147 of 225 source chunks over the limit before truncation-safe splitting. Question schema/split test passed (1 passed). Confirmed no Docker command is available and `GEMINI_API_KEY` is unset without printing it.
- **Cut or partial:** E5 download is resumable but incomplete; BGE-M3 has not started. Docker database startup/Alembic, model indexing, retrieval metrics, and Gemini calls were not run. Stopped at the database gate as requested. Proposed chunk mappings are awaiting user confirmation; q008 is unmapped because Finance Act section 1 is excluded from scope.
- **Differs from the report?** No embedding default was changed. The measured MPNet truncation count and current execution limitations are in the CSV-driven `rag/evaluation/RESULTS.md`.

## 2026-11-13: Compliance RAG retrieval, guarded answers, API and evaluation harness (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Reused `compliance_chunks` and added heading path, effective date and corpus version metadata in Alembic revision 0005; added configurable SentenceTransformer embeddings, dense/BM25/hybrid RRF retrieval, versioned delimited-evidence JSON answer handling, citation/number/date/scope checks, and `POST /api/v1/compliance/questions`. Added CSV evaluation/report tooling and retained the existing 20 question records without generating answers. Pinned setuptools 84.2.1, wheel 0.45.1, sentence-transformers 6.1.0, torch 2.15.0 CPU, and rank-bm25 0.2.2.
- **Tested:** Full fake-provider suite: 105 passed, 1 existing Starlette/AnyIO deprecation warning. Test-case CSV records TC-04, TC-05, invented amount, bad citation, hash mismatch, and 10 injection cases (fake output changed 0/10). Alembic upgrade test passed. Evaluation CSVs show split seed 42 (16 dev, 4 test); retrieval and end-to-end rows are empty because section labels lack chunk-id mappings and model downloads failed. No Gemini call or live database indexing was run.
- **Cut or partial:** MPNet's weight download remained incomplete at 67,108,700 bytes; the sequential loader did not reach multilingual-E5 or BGE-M3. No model comparison, embeddings, pgvector indexing, retrieval metrics, or end-to-end/no-retrieval evaluation was run. Finance Act retains 32 of 93 chunks (61 dropped). Existing question file has 20 records, not the requested 10 blank starter rows; it was preserved rather than overwritten.
- **Differs from the report?** Implementation details and the Finance Act scope difference are recorded in `docs/DECISIONS.md`; see the dated rows in `docs/pending-report-changes.md`.

## 2026-11-13: Scope Finance Act chunks for founder compliance (Codex)

- **Feature and IDs:** Compliance corpus scope, FR-8, NFR-12, NFR-13.
- **Built:** Filtered Finance Act 2026 to section 5 amendments of the Income Tax Ordinance; no Companies Act or SECP fee amendments were present. The filtered set has 32 chunks. Recorded the report difference in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.
- **Tested:** Cache and PDF hashes matched for all active PDFs; the Finance Act scope tests passed. No embedding or retrieval evaluation was run in this piece.
- **Cut or partial:** Other Finance Act amendments remain excluded unless the report scope is revised.
- **Differs from the report?** Yes; see the dated decision and pending report row.

## 2026-11-13: Cache and correct compliance corpus extraction (Codex)

- **Feature and IDs:** Compliance corpus ingestion and chunking, FR-8, NFR-12, NFR-13, NFR-14.
- **Built:** Added a hash-keyed JSONL page cache for active PDFs and wired the indexer to reuse it. Corrected Ordinance scoping for section 2(62A), section 154A and First Schedule Part III Division IVA; corrected Companies Act part boundaries and TOC exclusion; labeled section 23 as unreadable rather than guessing. Added document-local text cleanup, definition-number paths, and fee-item footnote ordering. Finance Act scope was not changed.
- **Tested:** `rag/.venv/Scripts/python.exe -m pytest rag/tests -q` passed (26 passed). All 8 active PDF caches have matching source hashes and contiguous page records (839, 256, 418, 13, 8, 28, 6, and 14 pages); the blank first Sandbox page is retained. No embedding, API, or database operation was run.
- **Cut or partial:** The refreshed Finance Act chunking yields 93 chunks (the previous 217 count predates the parser fixes); keyword counts are diagnostic only. No Step 2 embedding or schema work was performed.
- **Differs from the report?** No report scope was changed; the Finance Act chunk partition changed with the chunker fixes.

## 2026-11-13: Normalize text corpus hashes on Windows checkouts (Codex)

- **Feature and IDs:** Compliance corpus integrity, FR-8, NFR-12, NFR-13.
- **Built:** Added LF-first, exact-raw-fallback verification for `.txt` and `.html`; other files, including PDFs, use raw bytes. Added reviewed-text extraction, Companies Act and Income Tax scope filters, heading paths, and clause-safe approximately 500-token chunking. HTML captures and inactive PDFs were skipped.
- **Tested:** `rag/.venv/Scripts/python.exe -m pytest rag/tests -q` passed (21 passed). All 15 manifest hashes passed. pypdf extracted all active PDFs with text and no extraction errors. Chunk totals: 496 across 11 active source texts. Generated 10 Companies Act samples and 3 each from the Finance Act and Seventh Schedule for manual review.
- **Cut or partial:** Embeddings, indexing, retrieval, answer generation, endpoint, and evaluation were not part of this step.
- **Differs from the report?** No; see the 2026-11-13 entry in `docs/DECISIONS.md` for the verifier behavior and mixed manifest text-hash convention.

## 2026-11-12: Admin verification queue and appeals (Codex)

- **Feature and IDs:** Administrative review and profile verification appeals, FR-16, FR-21, FR-26.
- **Built:** Extended the admin-only queue with all persisted signal values, outcomes, input snapshots, and reasons. Added coverage for 401/403 access, both queue statuses, privacy, approve/reject decisions, reviewer attribution, trimmed non-empty reasons, final appeal outcomes, the one-appeal limit, report-to-queue rescore locking, and status visibility. Kept the existing tables and migration history; refreshed `backend/openapi.json` with both admin routes.
- **Tested:** Focused admin tests: 6 passed. Full backend suite: 108 passed, 0 failed, 1 existing Starlette/AnyIO warning. Isolated compliance regression tests: 22 passed; RAG regression tests: 11 passed. Compliance and RAG are regression-only and out of scope. Console and JUnit results are saved under `docs/test-results/step5-admin-20261112-2320.*`, `docs/test-results/step5-compliance-regression-20261112-2320.*`, and `docs/test-results/step5-compliance-rag-regression-20261112-2316.*`.
- **Cut or partial:** No block-profile operation exists in the current API, so blocked-profile routing was not added or tested; a new operation would exceed the approved contract. PostgreSQL/production behavior was not exercised; tests use SQLite.
- **Differs from the report?** The available requirement summary does not specify route paths, per-signal response fields, or appeal audit columns. The specific API contract and report follow-up are recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-12: Containers, Redis, Celery worker, and OpenAPI export (Codex)

- **Feature and IDs:** Backend infrastructure, NFR-2, NFR-19, NFR-21, NFR-23.
- **Built:** Added Redis, API, and Celery worker services beside the existing PostgreSQL 17 service; added pinned Celery and Redis dependencies, Redis settings, a worker entrypoint, an API Dockerfile, and an OpenAPI export script. Added focused infrastructure tests and the backend test ledger.
- **Tested:** Focused infrastructure tests: 4 passed. Full backend suite: 94 passed, 0 failed, 1 existing Starlette/AnyIO deprecation warning. Console and JUnit output are saved under `docs/test-results/step1-containers-20261112-2200.*`. Docker Compose validation was not run because Docker is unavailable. Local Ruff validation was not run because Ruff is not installed locally; CI installs it.
- **Cut or partial:** No Celery feature tasks were added; profile embedding regeneration and deletion purge remain scheduled for step 9. The Backend Implementation Guide was not present, so BT-01..BT-12 mapping remains pending.

## 2026-11-11: Profile verification scoring and appeals (Codex)

- **Feature and IDs:** Hybrid profile verification, FR-12, FR-14, FR-15, FR-16, FR-19, FR-20, FR-21, NFR-9, NFR-11, NFR-19, NFR-22.
- **Built:** Added consented mentor/investor verification, Firecrawl portfolio extraction and Gateway-based consistency assessment, configurable score bands, persisted signals and threshold version, status history, one appeal, report-to-review handling, and rescore lock. Matching now returns mentors/investors only when their verification status is verified. Added migration `0009`.
- **Tested:** Backend suite: 90 passed; RAG suite: 11 passed; focused verification, matching, and migration tests: 23 passed. One existing Starlette/AnyIO deprecation warning remains. Firecrawl and Gemini calls were mocked; no live provider or PostgreSQL server was used.
- **Cut or partial:** LinkedIn OAuth is cut; SECP identity checking is manual, and the admin review/decision routes are the next feature. High scores remain pending until a reviewer confirms SECP identity. Threshold defaults are not calibrated.
- **Differs from the report?** No; the method for the report's SECP cross-check is recorded in `docs/DECISIONS.md`.

## 2026-11-11: Job and internship board (Codex)

- **Feature and IDs:** Job and internship board, FR-6, FR-24, FR-25, NFR-5.
- **Built:** Verified founders can create, edit, close, delete listings and review applicants. Talent can browse, save, apply, and track application status. Added migration `0008` and documented the routes.
- **Tested:** Backend suite: 81 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed. Job tests cover role/owner checks, verification gates, duplicate applications, closed listings, status changes, and cascading deletion. Migration test checks all three tables. No live PostgreSQL server was used.
- **Cut or partial:** Search/filter polish and candidate application withdrawal are not included in this minimum slice.
- **Differs from the report?** No; implements FR-6, FR-24, and FR-25.

## 2026-11-11: Private resume upload and line edits (Codex)

- **Feature and IDs:** Resume and profile optimizer, FR-5, NFR-7, NFR-19, NFR-22.
- **Built:** Added a talent-only raw-PDF upload API with a 5 MiB cap, MIME and signature checks, PDF page/text limits, explicit processing consent recorded by version and time, and storage outside served/source directories. The LLM Gateway returns structured line edits; each `before` must match the exact numbered extracted line. Saved owner-scoped history and a delete endpoint remove the stored file. Added migration `0007`; private local storage is ignored by git. No package was installed.
- **Tested:** Backend suite: 79 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed; `git diff --check` passed; Alembic head is `0007`. Tests use synthetic PDFs and a mocked gateway to cover upload limits, consent, PDF extraction, ownership, deletion, line validation, and provider failure. No live Gemini call was made.
- **Cut or partial:** PDF only; DOCX and scanned-PDF OCR are not supported. A working Gemini configuration is still required for real suggestions.
- **Differs from the report?** No; this implements the report's consented CV upload, private storage, and line-level suggestions.

## 2026-11-11: Market research with saved evidence (Codex)

- **Feature and IDs:** Market research synthesis, FR-4, NFR-19, NFR-22.
- **Built:** Added founder-only `POST /api/v1/market-research` and paged startup-owned history. Firecrawl search is bounded to five public web results, excludes major social-profile domains, validates and truncates source content, and logs counts/timing without the query or API key. Gemini receives only the retrieved evidence and produces a structured interpretation with source IDs. The API validates every source ID, returns evidence separately, and stores query, evidence, interpretation, model, and prompt version. Empty evidence is recorded as `insufficient_evidence`; failed synthesis remains `generation_failed` with evidence saved. Added migration `0006` and configuration examples.
- **Tested:** Backend suite: 70 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed; `git diff --check` passed. Mocked HTTP tests cover Firecrawl request/response handling and sanitized failures; API tests cover source-grounded output, empty search, invalid citations, provider failure, history, and startup ownership. No live Firecrawl or Gemini request was made.
- **Cut or partial:** Configure `FIRECRAWL_API_KEY` and a working Gemini key/model before using live search and synthesis. Search uses a synchronous request with a 25-second provider limit; caching/refresh remain cut per plan.
- **Differs from the report?** No; this implements the report's evidence-separated synthesis and saved output/evidence log.

## 2026-11-11: Pitch simulator rubric and failure recovery (Codex)

- **Feature and IDs:** Pitch simulator, FR-3, FR-28, NFR-15.
- **Built:** Added fixed 1-to-5 anchors for clarity, written confidence, and content. The rubric scores the full founder transcript, explains evidence, and avoids inferring emotional state or predicting funding. Kept model calls behind the LLM Gateway and preserved the submitted founder answer before generation.
- **Tested:** Backend suite: 62 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed; `git diff --check` passed. Mocked tests check rubric delivery, completed-session scores/history, and transcript preservation after a generation failure.
- **Cut or partial:** No live Gemini pitch session was run; provider availability still depends on the configured account/model. Readiness was already implemented with seven validated dimensions, versioned storage, and founder history.
- **Differs from the report?** No; this makes the report's fixed rubric concrete while retaining its three scoring areas.

## 2026-11-10: Matching ranking and mutual-accept request lifecycle (Codex)

- **Feature and IDs:** Ecosystem matching baseline, FR-7, FR-10, FR-29, NFR-3, NFR-6, NFR-15, NFR-20.
- **Built:** Added the report's top-K range (1 to 3, default 3). Role, active-account, open-profile, embedding-model, geography, and investor verification/readiness eligibility are applied before PostgreSQL's vector limit. Sector and stage remain weighted factors per the coding plan. Excluded vector-dimension mismatches before cosine distance; select only needed user fields; join saved match records to avoid per-candidate lookups. Added explicit request, accept, and decline routes with stored request status and requester, mutual-accept contact reveal, and a migration that backfills existing acceptance flags. The legacy accept route remains compatible by treating its first call as the request.
- **Tested:** Backend suite: 61 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed. PostgreSQL-dialect compilation checks candidate filtering before vector top-K and avoids selecting password hashes; migration tests cover legacy-state backfill. The actual PostgreSQL/pgvector server and seeded two-second performance target were not tested because Docker and PostgreSQL are unavailable here.
- **Cut or partial:** The seeded demo performance evaluation remains. Report alignment for weighted sector/stage scoring is recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.
- **Differs from the report?** Yes: sector and stage are weighted ranking factors per the coding plan, while the report currently describes them as hard filters. The reason and required report update are recorded in the decision log and pending changes table.

## 2026-10-18: Auth refactoring, role route guards & removal of demo role switcher (Shahzeb, with Antigravity)

- **Feature and IDs:** Account & Profile Foundations, Access Control (FR-22, FR-23, NFR-4, NFR-5)
- **Built:**
  - Removed auto-login of the default demo founder entirely from [AuthContext.tsx](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/context/AuthContext.tsx). Without a saved session, `/` and all protected routes (`/founder/*`, `/talent/*`, `/mentor/*`, `/investor/*`, `/admin/*`) redirect directly to `/login`.
  - Added role route protection in [DashboardLayout.tsx](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/components/layout/DashboardLayout.tsx): users navigating to another role's routes (e.g. founder navigating to `/talent/*`) are intercepted and returned to their own role dashboard.
  - Added logged-in redirects on [LoginPage](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/app/(auth)/login/page.tsx) and [RegisterPage](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/app/(auth)/register/page.tsx): logged-in users visiting `/login` or `/register` are redirected to their role dashboard.
  - Added a role selector on `/login` in mock mode only (`NEXT_PUBLIC_USE_MOCK=true`), allowing any email and password to log into any role for testing.
  - Completely removed the "Demo Role Switcher" bar and `switchRoleForDemo`. Role changes now require logging out and logging back in.
  - Top bar and sidebar logout actions clear session storage and return to `/login`.
  - Documented TODO for replacing mock token localStorage with `httpOnly` cookie set by FastAPI backend.
- **Tested:** `npm run build` completed successfully (TypeScript checks passed, 24 static routes generated with zero errors).
- **Differs from the report?** No.

## 2026-10-18: Complete Founder wireframe build (02, 03, 04, 05, 06, 07) & zero-404 route coverage (Shahzeb, with Antigravity)

- **Feature and IDs:** Founder workspace screens & ecosystem navigation (FR-1, FR-2, FR-3, FR-7, FR-28)
- **Built:**
  - **Founder Dashboard ([04_Founder_Dashboard.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/04_Founder_Dashboard.png))**: Removed all invented content (Compliance Assistant, Job Listings, 0-100 scales, "FR-x" labels). Rebuilt with exact wireframe copy and elements: Verified banner, 3.1 / 5 Readiness score with progress bar, "AI-generated" pill, and "View breakdown" link, interactive Next actions checklist, Recent pitch feedback sessions with scores, and Match preview with 3 cards.
  - **Sidebar Alignment**: Fixed navigation items to match wireframes: Dashboard, Profile, Readiness score, Pitch practice, Session feedback, Matches. Formatted nav links so icon and label remain on a single line (`white-space: nowrap`), with clean active states.
  - **Zero-404 Route Coverage**: Implemented all placeholder routes across all 5 roles using [PlaceholderPage](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/components/ui/PlaceholderPage.tsx) (`/talent/profile`, `/talent/resume`, `/talent/jobs`, `/talent/matches`, `/mentor/profile`, `/mentor/requests`, `/investor/profile`, `/investor/founders`, `/investor/requests`, `/admin/dashboard`).
  - **Startup Profile ([02_Founder_Profile_2x.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/02_Founder_Profile_2x.png))**: Built full form (Startup name, One-line description, Sector dropdown with 7 sectors, Team description, optional Portfolio/Product link) and right Review status card with checklist (LinkedIn connected, Profile completeness 70%, Link check pending).
  - **Readiness Score ([03_Readiness_Score.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/03_Readiness_Score.png))**: Built 7-dimension rubric cards (Problem clarity 4/5, Market definition 2/5, Differentiation 3/5, Business model 3/5, Traction 3/5, Team 4/5, Go-to-market 3/5) with gap pills, suggested action links, 3.1 / 5 summary card, and "Recalculate score" action.
  - **Pitch Practice ([05_Pitch_Practice.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/05_Pitch_Practice.png))**: Built interactive chat with AI investor persona, persona/startup selector dropdowns, live multi-turn conversation, 4-dimension live rubric (Clarity, Market understanding, Defensibility of numbers, Handling pushback), session timer, and "End session" flow.
  - **Session Feedback ([06_Pitch_Feedback.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/06_Pitch_Feedback.png))**: Built feedback by rubric (3.0 / 5 session average), struggled questions list with actionable coaching suggestions, full transcript expander, progress across sessions (Sessions 1, 2, 3), and interactive next steps checklist.
  - **Match Feed ([07_Match_Feed.png](file:///c:/Users/Dell/Desktop/founders-carnet/docs/context/wireframes/07_Match_Feed.png))**: Built filter pills (All, Mentors, Investors, Sector, Stage) and match cards with similarity scores (Ayesha Qureshi 92%, Hamza Iqbal 88%, Sana Rauf 84%, Priya Shah 76% accepted), sector/stage fit tags, and mutual contact reveal protocol.
- **Tested:** `npm run build` compiled successfully (Turbopack, TypeScript passed, 24 static routes generated with zero errors).
- **Differs from the report?** No.

## 2026-10-18: Mobile, tablet & desktop responsive layout across all frontend screens (Shahzeb, with Antigravity)

- **Feature and IDs:** UI design system & responsive foundations across all roles (FR-22, FR-23, NFR-4, NFR-5)
- **Built:**
  - Added responsive viewport configuration in [src/app/layout.tsx](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/app/layout.tsx) (`width=device-width, initialScale=1, maximumScale=5`).
  - Added global responsive layout tokens and horizontal scroll guards (`overflow-x: hidden`, `min-width: 320px`) in [src/app/globals.css](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/app/globals.css).
  - Enforced touch target guidelines (min-height 44px on mobile) and 16px minimum input font size to prevent automatic iOS safari zoom in `Input.module.css`, `Button.module.css`, and `ConsentBox.module.css`.
  - Built mobile slide-in drawer for [Sidebar.tsx](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/components/layout/Sidebar.tsx) with backdrop overlay, Escape key listener, auto-close on route change, aria-controls, and drawer close button.
  - Implemented tablet icon rail (68px) with role icons and tooltip titles for widths 640px to 1023px.
  - Maintained canonical wireframe 240px persistent sidebar for laptop (1024px to 1439px), tested for common 1366x768 screens with zero horizontal overflow.
  - Implemented 1280px max-width content capping for large desktop (1440px+).
  - Built responsive split-screen auth layout in `(auth)/layout.module.css` (short brand header on mobile, split-panel on tablet, laptop, and desktop).
  - Built [Dashboard.module.css](file:///c:/Users/Dell/Desktop/founders-carnet/frontend/src/components/layout/Dashboard.module.css) responsive grid classes (1 col on mobile, 2 col on tablet, 4 col on laptop/desktop for stats and matches; vertical button stack on mobile with full width).
  - Added self-contained horizontal scroll container (`.tableScrollContainer`) for admin data tables and wide content to prevent full-page horizontal scrolling.
- **Tested:** `npm run build` completed cleanly (TypeScript passed, 10 static routes generated with zero prerender errors). Verified responsiveness across 320px, 375px, 768px, 1024px, 1366px, and 1920px.
- **Differs from the report?** No.

## 2026-10-18: Frontend foundations, shared components & role shells (Shahzeb, with Antigravity)

- **Feature and IDs:** Account and profile foundations, UI design system (FR-22, FR-23, NFR-4, NFR-5)
- **Built:**
  - Initialized Next.js 16 (Turbopack, TypeScript, App Router) in `/frontend` matching Node 24 target.
  - Implemented design system tokens in `globals.css` (Inter font, dark-charcoal sidebar `#2D2D2D`, accent blue `#0066FF`, crisp typography, card elevation, border system).
  - Created 10 UI components: `Button`, `Input`, `Select`, `Textarea`, `Card`, `Badge`, `ProgressBar`, `StatCard`, `MatchCard`, `EmptyState`, `Spinner`, `ConsentBox` (with barrel exports in `src/components/ui`).
  - Created layout shell: persistent `Sidebar` matching wireframes, `PageHeader`, `DashboardLayout` with live demo role switcher.
  - Built typed auth layer (`src/lib/auth.ts`, `src/types/auth.ts`, `AuthContext`) supporting session storage and demo quick logins for 5 roles.
  - Built `(auth)` pages: `/login` with credentials & quick switches, `/register` with role picker and PECA 2016 / NFR-6 consent box.
  - Built dashboard shells for 5 roles: `/founder/dashboard` (with wireframe layout, readiness stats, pitch practice card, and ecosystem match cards), `/talent/dashboard`, `/mentor/dashboard`, `/investor/dashboard`, `/admin/dashboard`.
- **Tested:** `npm run build` compiled cleanly (Turbopack, TypeScript checks passed, 10 static routes generated).
- **Cut or partial:** Backend API connection is currently mocked in `lib/auth.ts` until backend endpoints land.
- **Differs from the report?** No.

## 2026-10-17: Gemini provider timeout diagnosis (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-8, NFR-19.
- **Built:** Replaced hidden SDK retries with visible bounded retries; added safe provider/network/quota/model error classification, a distinct configured fallback, a separate no-evidence diagnostic command, evidence and prompt limits, and one traceback log per failed generation. Failure-query persistence remains best-effort and does not replace the provider error.
- **Tested:** Backend suite: 56 passed (one existing Starlette/AnyIO deprecation warning); RAG suite: 11 passed. Mocked tests cover success, timeout, primary retry before fallback, quota no-retry, safe logging, and context limits. Live no-evidence diagnostic used runtime model `gemini-3.8-flash` and returned Google HTTP 504 after two attempts (~118,675 ms total). The configured fallback resolved to the same model, so no alternate model was called. No credential was printed.
- **Cut or partial:** The minimal prompt also timed out, so retrieved context size is not the cause of that failure. No live compliance answer was attempted. No 429 was observed, so account quota status remains unknown. The runtime model conflicts with the repository's Gemini 2.5-and-below policy; no model or `.env` value was changed. Check AI Studio access and status, and use a distinct fallback only if available to this account and consistent with the project policy.
- **Differs from the report?** No API or grounding contract changed. Runtime configuration differs from the repository model policy; resolve through an approved local configuration.

## 2026-10-17: Gemini timeout and prompt handling (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-8, NFR-19.
- **Built:** Set a configurable 60-second Gemini request timeout, bounded one-retry handling for transient HTTP failures excluding quota errors, generation timing/model/passage/prompt-size logs without prompt text, and duplicate plus oversized evidence handling that preserves retrieval rank and citations.
- **Tested:** Backend suite: 49 passed; RAG suite: 11 passed; Google Gen AI SDK HTTP options validated using the installed SDK. No live Gemini call was made.
- **Cut or partial:** Live 504 recovery is not verified against Google; SDK retry behavior is bounded and covered by its configured options.
- **Differs from the report?** No API or grounding behavior changed. main.tex was not present in this checkout, so only repo architecture rules and the FR-8 contract were checked.

## 2026-10-17: Compliance corpus ingestion recovery (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Made repeated indexing repair missing chunks and null or stale-model embeddings without duplicating rows. Added a PostgreSQL vector-dimension filter and retrieval regression coverage for incompatible dimensions.
- **Tested:** Backend suite: 46 passed; RAG suite: 11 passed; git diff --check passed. The indexer was run against the configured SQLite database but stopped before writing because the model cache lacks required files and outbound Hugging Face access is blocked. A read-only follow-up confirmed database counts remain 0 documents, 0 chunks, and 0 embeddings. Real retrieval is not verified.
- **Cut or partial:** Real corpus ingestion and the SECP question retrieval remain pending a complete local model download. No PostgreSQL service is configured for this run.
- **Differs from the report?** No; the work preserves the report's source-grounded citations and refusal behavior.

## 2026-10-17: Compliance corpus diagnostics (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Added content-free index and retrieval counts to compliance server logs. Added tests for zero-index refusal and the SECP question using an exact excerpt from the manifest-listed position paper.
- **Tested:** Backend suite: 45 passed; RAG suite: 11 passed; one existing Starlette/AnyIO deprecation warning. Read-only check found 0 documents, chunks, embeddings, or model-compatible chunks in the configured database (SQLite). No ingestion or model download was run.
- **Cut or partial:** Corpus ingestion remains required; the existing command is `python -m app.services.corpus_indexer`. PostgreSQL/pgvector is defined in migrations and Compose but is not the database currently configured by the local `.env`.
- **Differs from the report?** No; this improves diagnostics for the report's required retrieval and refusal flow.

## 2026-10-17: Compliance failure visibility and safe refusal wording (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-8, NFR-11, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Added traceback logging for retrieval and answer-generation failures; made failed-query persistence best-effort so it cannot mask the primary error; bounded Gemini requests to 30 seconds with SDK retries disabled; replaced a non-placeholder Gemini value in `.env.example`.
- **Tested:** Backend suite: 43 passed; RAG suite: 11 passed; one existing Starlette/AnyIO deprecation warning. Verified settings without printing credentials, confirmed the local database has zero active documents and zero embedded chunks, and checked the example key remains a placeholder. No live Gemini request or corpus indexing.
- **Cut or partial:** The local SQLite database currently has no active compliance documents or embedded chunks. Indexing still requires an embedding model download; live provider behavior still requires the user's own key and quota.
- **Differs from the report?** No. Grounded answers, citations, and refusal behavior remain unchanged.

## 2026-10-17: Local pgvector database setup (Codex)

- **Feature and IDs:** Compliance assistant and backend persistence, FR-8, NFR-12, NFR-14, NFR-20, NFR-22.
- **Built:** Added a local PostgreSQL 17 pgvector Compose service bound to localhost, a persistent data volume, and health check. Updated safe environment examples and backend setup instructions.
- **Tested:** Compose configuration not run because Docker Desktop and WSL are not installed. No database migration or corpus indexing ran.
- **Cut or partial:** WSL/Docker installation, database startup, Alembic migration, model download, and corpus indexing remain.
- **Differs from the report?** No; this implements the report's PostgreSQL/pgvector stack and planned Compose setup.

## 2026-10-17: Compliance local configuration fix (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Backend settings now load the repository-root `.env` regardless of the launch directory, map its documented JWT names, ignore frontend-only variables, and select the installed psycopg 3 driver for bare PostgreSQL URLs. Added a provisional report-listed multilingual embedding default. Removed a Gemini credential accidentally placed in `.env.example`.
- **Tested:** Full backend suite: 36 passed, 1 existing Starlette/AnyIO deprecation warning. `.env.example` check confirmed the key field is empty and the embedding variable is present. No live Gemini request, model download, corpus indexing, or PostgreSQL connection was run.
- **Cut or partial:** End-to-end compliance still requires a valid Gemini key, PostgreSQL with pgvector, corpus indexing, and the gold-set evaluation.
- **Differs from the report?** Yes, the embedding model is an operational default before benchmark validation; see `docs/DECISIONS.md` (2026-10-17) and `docs/pending-report-changes.md`.

## 2026-10-17: Matching, readiness, and pitch backend slices (Codex)

- **Feature and IDs:** Ecosystem matching baseline, FR-7, FR-10, FR-13, FR-29, NFR-3, NFR-6, NFR-15, NFR-20; readiness, FR-2, NFR-2; pitch simulator, FR-3, FR-28; versioned schema, NFR-22.
- **Built:** Added consented mentor, investor, and talent match profiles; shared configured embeddings and pgvector candidate retrieval; deterministic cosine-plus-five-factor ranking with stored explanations; two-sided acceptance and contact reveal; mentor open/closed handling; and investor visibility checks for verified startups with readiness. Added validated seven-dimension readiness assessments and rubric history. Added persona-based multi-turn pitch sessions, saved turns, incomplete-session handling, final clarity/confidence/content scores, and founder history. The shared Gemini Gateway queues requests above five concurrent calls (NFR-2). Added migration 0004.
- **Tested:** Backend suite: 34 passed. RAG suite: 11 passed. Empty-database migration upgrade passed. Focused tests cover role and ownership checks, consent, investor gating, closed mentors, contact privacy, readiness structure/history, pitch completion/incomplete transcripts. Matching profile tests use a fake encoder and pitch/readiness tests use a fake gateway.
- **Cut or partial:** GitHub skill signal is deferred per the coding-plan cut line. PostgreSQL/pgvector execution, live Gemini calls, selected embedding model, latency target, and the seeded demo ranking evaluation were not run. Compliance still needs a hand-verified 20ΓÇô22 question gold set and a formal run. The scope remains uncalibrated for readiness.
- **Differs from the report?** No. Numeric weights are not specified in the report, so the pilot defaults and 50/50 cosine/factor blend are recorded as revisable in docs/DECISIONS.md.

## 2026-10-17: Compliance corpus ready for a VOSS transcription smoke test (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Added the reviewed hand transcription of the FBR VOSS scan, marked the PDF inactive for indexing while retaining it for provenance, and aligned the manifest and corpus instructions. Existing manifest-driven ingestion now treats the active TXT as the source.
- **Tested:** SHA-256 verification passed for all 15 manifest entries (13 active format entries). The active VOSS transcription indexed into an in-memory SQLite test database as two chunks using a fake encoder. No production database was changed.
- **Cut or partial:** Feature 1 is not runtime-complete yet: the corpus has not been indexed, EMBEDDING_MODEL_NAME and Gemini credentials are not configured, PostgreSQL/pgvector indexing has not been run, and the gold-set evaluation has not been created or run. The existing endpoints and ingestion pipeline remain available once configured.
- **Differs from the report?** No corpus source change. The hand-transcription method is allowed by docs/context/corpus.md; the manifest records its provenance and hash. See docs/DECISIONS.md (2026-10-17, ΓÇ£Hand-transcribe the VOSS circular for indexingΓÇ¥).

## 2026-10-17: Complete backend account and founder profile foundations (Codex)

- **Feature and IDs:** Account and profile foundations, FR-22, FR-23, FR-1, NFR-4, NFR-5, NFR-9, NFR-22.
- **Built:** Public registration now accepts founder, talent, mentor, and investor roles, but not admin. Logout increments the user's token version so all previously issued access tokens stop working. Added consent-gated founder profile and startup create/read/update routes for business and traction data; verification remains server-controlled and defaults false. Added migration `0003` for the founder profile, startup, and token-version schema. Validation errors no longer echo request values such as passwords.
- **Tested:** Backend suite: 27 passed, including logout invalidation, expired tokens, role restrictions, profile consent, startup ownership data, password redaction, and empty-database migration upgrade. PostgreSQL migration was not run. One unrelated Starlette/AnyIO deprecation warning remains.
- **Cut or partial:** OAuth and a separate admin-provisioning CLI remain out of this slice. Consent withdrawal and deletion lifecycle are in Feature 10. Existing local databases need `python -m alembic upgrade head` before use.
- **Differs from the report?** No. The profile supports one founder profile with multiple startup records, and only explicit consented profile data is stored.

## 2026-10-17: Add the dated PSEB corpus snapshot (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14, NFR-20.
- **Built:** Added the official PSEB HTML capture retrieved 17 Oct 2026 and a reviewed TXT extract limited to registration documents, fees, renewal, payment, and processing. Marked the old PDF inactive without deleting it. Updated the manifest hashes and corpus summary. Fixed the Income Tax scope filter to match section 154A exactly, preventing adjacent section 154B from being included.
- **Tested:** Verified SHA-256 for all 14 manifest file entries (13 active format entries). RAG suite: 11 passed. Backend suite: 20 passed. One unrelated Starlette/AnyIO deprecation warning remains. No database indexing, embedding model load, or Gemini request was run.
- **Cut or partial:** VOSS OCR or reviewed transcription, embedding model selection/configuration, actual corpus indexing, and the gold-question evaluation remain.
- **Differs from the report?** The active PSEB snapshot was retrieved 17 Oct rather than the report's 4 Oct date. The page's last-modified date remains 19 Aug. The report update is tracked in `docs/pending-report-changes.md`; see `docs/DECISIONS.md` (2026-10-17, "Use a current, scope-filtered PSEB page snapshot").

## 2026-10-17: Pin bcrypt for Passlib compatibility (Codex)

- **Feature and IDs:** Account foundations, FR-22, FR-23, NFR-4.
- **Built:** Pinned `bcrypt` to 4.0.1 alongside Passlib 1.7.4 to avoid the known missing `bcrypt.__about__` warning. Password hashing code and the bcrypt hash scheme are unchanged.
- **Tested:** Installed the pin in `backend/.venv`; `pytest tests/test_auth.py -q` passed (4 passed). The Passlib/bcrypt warning no longer appears. One unrelated Starlette/AnyIO deprecation warning remains.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-10-17: Compliance source scope filtering (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14.
- **Built:** Added pre-chunking filters for the Companies Act (Parts I and IV, sections 462 to 473) and Income Tax Ordinance (section 2(62A), section 154A, and Division IVA of Part III of the First Schedule), based on `docs/context/corpus.md` and the manifest scope note. Added focused synthetic cases for included and excluded legal text.
- **Tested:** Not run in this session. No real corpus indexing or database write was performed.
- **Cut or partial:** The PSEB dated HTML snapshot is still absent; VOSS OCR or reviewed transcription, embedding model selection/configuration, source indexing, and the gold-question evaluation remain.
- **Differs from the report?** No intended scope change; filtering follows the repo's corpus rules.

## 2026-10-17: Compliance assistant foundation (GitHub Copilot)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-13, NFR-14.
- **Built:** Added manifest/hash verification, PDF page extraction, section-aware citation chunks, configurable SentenceTransformer encoding, pgvector retrieval, compliance document/chunk/query/citation models, Alembic migrations, a grounded Gemini gateway, answer validation and refusal behavior, query logging, and the founder-only `POST /api/v1/compliance/questions` endpoint. Backend tests now use in-memory SQLite and do not modify `app.db`.
- **Tested:** Full backend suite: 18 passed. Full RAG suite: 11 passed. All 12 manifest entries matched their SHA-256 hashes. Indexing and Gemini tests use fakes; no live provider call, embedding-weight download, or PostgreSQL/pgvector database test was run.
- **Cut or partial:** No corpus was indexed. `EMBEDDING_MODEL_NAME` is not selected/configured. The Companies Act and Income Tax Ordinance are skipped until their report-defined section filters are implemented; VOSS needs OCR or reviewed transcription; the report-designated dated PSEB HTML snapshot is absent, so the mismatched PDF remains unindexed. The gold-question evaluation remains to do.
- **Differs from the report?** No difference introduced. The existing PSEB source mismatch remains unresolved. Alembic was selected by team approval; see `docs/DECISIONS.md` (2026-10-17, "Use Alembic for backend migrations").

## 2026-10-18: Dataset docs checked against dataset cards and papers (Claude)

- **Feature and IDs:** External dataset documentation (Chapter 3 datasets table; no FR/NFR directly)
- **Built:** Corrected `docs/datasets.md`, `docs/dataset-links.md`, `docs/DECISIONS.md` and `docs/pending-report-changes.md` after reading the Hugging Face cards and papers: Roman-Urdu-Parl split licence is Apache 2.0 (was "none"); Parl domain is "various informal online sources", not parliamentary (Butt et al., arXiv:2503.21530); Roman Urdu MS MARCO traced to Butt, Varanasi and Neumann (LowResNLP 2025, read from the PDF); Urdu-Multi-Domain-Benchmark authors are Haroon and Bashir (Zenodo v1.1, 2026); ERUPD authors are Furqan, Khaja and Habeeb; Mustafa et al. authors are Hammad Mustafa, Muhammad Faisal, Waqas Ahmed. Guessed author names and years replaced by repository usernames. Repaired a blank line that split the table in `docs/pending-report-changes.md`.
- **Tested:** Compared each changed line with the source it came from. Kaggle uploader names were not re-checked against Kaggle.
- **Cut or partial:** Kaggle dataset pages were not re-opened, so their licence and uploader fields still rest on the earlier run.
- **Differs from the report?** Yes; two new rows in `docs/pending-report-changes.md`.

## 2026-10-18: Dataset claim checks V2 fixed rerun and documented issues (Antigravity)

- **Feature and IDs:** External dataset profiling and claim checks (Chapter 3 external datasets validation; the datasets table (\label{tab:datasets}))
- **Built:** Created `dataset_claim_checks_v2.ipynb` to audit external datasets across 18 folders (14 full, 4 reference). First run encountered bugs (pyarrow string regex `\u` escapes, string threshold comparisons, split counts, LinkedIn pickle opcode false positives, blank rows, and job title mapping). Implemented bug-fixed re-run in new appended cells (cells 57 to 74) targeting `dataset_claim_check_v2_fixed_section.md` and `dataset_fit_scores_v2.csv`.
- **Tested:** Fixed re-run executed across local dataset files. Verified that Census resolves to 433 usable rows, Investments to 49,438 usable rows (0 duplicates), Parl to 20,719 validation / 20,741 test rows, and LinkedIn to (3600, 39). S14 (IterateCV) and Step 3 (Pair Feasibility) crashed in the fixed run. Retrieval queries lexical baseline (char_wb TF-IDF) and MS MARCO script share values were not printed due to unexecuted blocks and missing optional scikit-learn dependency.
- **Cut or partial:** Section S13 reference datasets dropped. S14 and Step 3 crashed; retrieval baseline and MS MARCO values unprinted.
- **Next steps:** Prototype check, project zip, report PR.
- **Differs from the report?** Yes; documented in `docs/DECISIONS.md` (2026-10-18 entries) and queued in `docs/pending-report-changes.md`.

## 2026-10-17: CI ruff pinned and notebooks excluded from ruff (Ali, with Claude Code)

- Pinned CI ruff to 0.17.1, added `ml/ruff.toml` (notebooks excluded), fixed `rag/corpus_profile/profile_corpus.py` (F541, four `# noqa: BLE001`) and the bare `raise` in `dataset_claim_checks.ipynb`; ruff 0.17.1 re-run in `rag/`, `ml/` and `backend/`, not yet run in GitHub Actions. Differs from the report? No. See `docs/DECISIONS.md` (2026-10-17, "CI ruff pinned").

## 2026-10-17: Skills install list applied; sync script copies references (Ali, with Claude Code)

- **Feature and IDs:** Repository tooling, agent skills install (no FR/NFR directly)
- **Built:**
  - Installed into `.claude/skills/`: `frontend-design`, `claude-api` (trimmed to Python, TypeScript, curl and shared docs), `git-workflow-and-versioning` (the `git reset --hard` line rewritten, a note added that the `CLAUDE.md` git rules win), `shipping-and-launch`, `ci-cd-and-automation`, `performance-optimization`, `observability-and-instrumentation`, `web-design-guidelines` (rules saved as `command.md` at a pinned commit, live download removed), and `ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt` (descriptions of the first two trimmed so they start only when asked).
  - Copied the upstream `references/` checklists to `.claude/references/`. Copied the licenses to `third_party_licenses/`.
  - `scripts/sync_agent_skills.py` now also copies `.claude/references/` to `.agents/references/`. Added `.agents/references/` to `.gitignore`. Updated `SETUP.md`, `AGENTS.md`, `CLAUDE.md` (five skill rows added) and `THIRD_PARTY.md` (rows, pins, licenses, "Not installing" lines).
- **Tested:** Ran the sync script with `--dry-run` and for real: 40 skills and the references copied, and `.agents/skills/<skill>/../../references` resolves. `command.md` SHA-256 matches the recorded value. `python scripts/scan_for_keys.py` found no keys in 309 tracked files, and a separate key-pattern search over `.claude/skills/` and `.claude/references/` found none. Read `git diff` for `CLAUDE.md` and `THIRD_PARTY.md`. Not tested: using the new skills inside Claude Code, Codex or Antigravity.
- **Cut or partial:** spec-kit is per person and not installed yet. graphify is skipped until there is code. `DESIGN.md` is not installed (brand undecided). caveman and gstack were reviewed and skipped. **Update 2026-11-03:** caveman approved (hooks profile only, pinned clone); gstack stays skipped. The per-person installs were not done in this run. career-ops, financial-services and replica-skill have not been read.
- **Differs from the report?** No, this is tooling only. See `docs/DECISIONS.md` (2026-10-17, "Skills install finished").

## 2026-10-17: Shared Drive rule added for non-git files (Ali)

- **Feature and IDs:** Repository hygiene and data policy (no FR/NFR directly)
- **Built:** Added "Files that don't go in git" rule across repository documentation:
  - `SETUP.md`: added section with shared Google Drive link for non-reproducible files (own exports, trained models, backups, local datasets).
  - `AGENTS.md` and `CLAUDE.md`: added rule directing large, non-reproducible or private files to the shared Drive and logging them in `docs/dataset-links.md`.
  - `docs/dataset-links.md`: added Shared Drive heading and link at the top.
  - Confirmed backup directories (`_backup_mirror/`, `.claude/backups/`) are in `.gitignore`.
- **Tested:** Verified links, checked git status and diff.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-10-17: External dataset claim-check notebook bug fixes and profiling verification (Ali)

- **Feature and IDs:** Dataset claim checks and external dataset profiling (Chapter 3 external datasets validation; supports preprocessing and matching baseline)
- **Built:** Fixed five issues in `ml/notebooks/dataset_claim_checks.ipynb`:
  1. Roman-Urdu-Parl split detection: mapped the single unlabeled split to `train`, keeping the train and total comparison against the report as FAIL.
  2. ATS dataset: corrected the mean text length check to use `resume_text` instead of `resume_id`.
  3. Crunchbase investments: fixed `funding_total_usd` parsing by stripping column-name whitespace and stripping commas, spaces, and '-' from values before numeric conversion.
  4. Roman-Urdu-Parl script spot-check: dynamically lists folder extensions and reads sample rows from `.csv`, `.parquet`, or `.arrow` in a memory-safe manner.
  5. Missing-value rate checks: added `latin-1` encoding for Crunchbase files and deduplication in `info()` / report generation to prevent duplicate rows. Cleared all saved cell outputs from the notebook.
- **Tested:** Tested individual logic components on local dataset files (`carnet_data/data`): verified ATS mean text length (~376.9 chars), Crunchbase investments funding parsing (40,907 non-nulls, median $2,000,000, max $30,079,503,000), Roman-Urdu-Parl script detection (78.1% Arabic script, 81.4% Latin), and verified clean notebook JSON with empty outputs. Did not run heavy full-dataset processing outside memory-safe samples.
- **Cut or partial:** None.
- **Differs from the report?** Yes: Roman-Urdu-Parl split counts (train 6,365,808 in files vs 6,333,218 in report; total 6,407,268 vs 6,374,678), Crunchbase date ranges containing extreme/impossible years, and ATS mean resume text length (376.9 vs 376). See `docs/DECISIONS.md` (2026-10-17) and `docs/pending-report-changes.md`.

## 2026-10-17: Dataset docs updated with claim-check findings (Ali)

- **Feature and IDs:** External dataset documentation (Chapter 3; no FR/NFR directly; supports honest claims in the report)
- **Built:** Updated `docs/datasets.md`, `docs/DECISIONS.md`, `docs/pending-report-changes.md` with all findings from `ml/notebooks/dataset_claim_check_report.md` (run 2026-10-17):
  - Roman-Urdu-Parl: corrected row counts to file values (train 6,365,808, total 6,407,268); documented that report figures are unmatched and source of 6,333,218 is unknown.
  - Crunchbase Success/Fail: added missing rates (founded_at 22.9%, country_code 10.5%, category_list 4.7%) and impossible date bounds (1015ΓÇô2914, 1014ΓÇô2115) to Known problems.
  - Crunchbase Investments: added missing rates, impossible date bounds, and cleaned funding_total_usd stats (40,907 non-null; median $2 M; max ~$30 B) to Known problems.
  - ATS: updated mean text length from 376 to 376.9 characters.
  - Added "Claim check run 2026-10-17" note to all seven dataset entries.
  - Added tech-niche filter and dataset-swap rule to `docs/DECISIONS.md`.
  - Added five open rows to `docs/pending-report-changes.md`.
- **Tested:** Checked that no existing rows were duplicated; inspected file diff after each edit.
- **Cut or partial:** None.
- **Differs from the report?** See `docs/pending-report-changes.md` rows dated 2026-10-17.

## 2026-10-17: pending-report-changes.md triage ΓÇö new rows and undecided items (Ali)

- **Feature and IDs:** Report-tracking hygiene (no FR/NFR; supports honest claims in the report and Chapter 6)
- **Built:** Added 7 new rows to `docs/pending-report-changes.md`: tech niche scope, dataset search/swap rule, corpus location and hashes, Chapter 5 AI tools, CI NFR-23 unconfirmed, build-order internal-only note. Confirmed 4 earlier rows still present (Chapter 6 Nov 8 update, limitations, data dictionary FR numbers, SPRINT_PLAN.md corpus count). Replaced the "Still open" section with a named list of 8 undecided items (brand, readiness reviewers, SECP cross-check, Alembic, ruff, hosting, feature freeze, Docker Compose).
- **Tested:** Read the full file before and after; no duplicates introduced.
- **Cut or partial:** None.
- **Differs from the report?** Yes ΓÇö all newly added rows describe differences. See the table in `docs/pending-report-changes.md`.

## 2026-10-18: Next.js frontend implementation across all roles matching wireframes (Antigravity)

- **Feature and IDs:** Frontend foundation, role-based workflows, wireframes 01 to 12 (FR-1 through FR-19, NFR-10, NFR-11, NFR-12, NFR-15, NFR-18).
- **Built:**
  - Initialized `/frontend` Next.js 16 App Router application with strict TypeScript, vanilla CSS Modules, zero external UI libraries.
  - Implemented session handling and authentication in `src/context/AuthContext.tsx` and `src/lib/auth.ts`: strict login gating (unauthenticated users redirect to `/login`), role-based boundary enforcement (users attempting to view another role's dashboard/pages are redirected to their own workspace), mock login role selector for demonstration, and login/register with PECA consent checkbox.
  - Implemented responsive navigation (`Sidebar.tsx`, `DashboardLayout.tsx`): 240px fixed sidebar on laptop (1024ΓÇô1439px), capped 1280px max-width on large desktop (1440px+), 68px icon rail on tablet (640ΓÇô1023px), slide-in drawer with backdrop on mobile (<640px) accessible via Escape key and route change.
  - Built all 12 wireframe interfaces with pixel-accurate layout and exact copy:
    1. Login & Register (`01_Login_Register.png`): `/login`, `/register`.
    2. Founder Startup Profile (`02_Founder_Profile_2x.png`): `/founder/profile`.
    3. Founder Readiness Score breakdown (`03_Readiness_Score.png`): `/founder/readiness` (1ΓÇô5 scale, 7 dimensions).
    4. Founder Dashboard (`04_Founder_Dashboard.png`): `/founder/dashboard` (verified banner, 3.1/5 readiness, next actions, pitch feedback, 3 match cards).
    5. Founder Pitch Practice (`05_Pitch_Practice.png`): `/founder/pitch`.
    6. Founder Pitch Feedback (`06_Pitch_Feedback.png`): `/founder/feedback`.
    7. Founder Match Feed (`07_Match_Feed.png`): `/founder/matches`.
    8. Talent Dashboard (`08_Talent_Dashboard.png`): `/talent/dashboard`.
    9. Talent Job Board (`09_Job_Board.png`): `/talent/jobs` (faceted filter sidebar, 24 roles counter, job cards).
    10. Mentor Dashboard (`10_Mentor_Dashboard.png`): `/mentor/dashboard`.
    11. Investor Dashboard (`11_Investor_Dashboard.png`): `/investor/dashboard`.
    12. Admin Console (`12_Admin_Queue.png`): `/admin/dashboard` (escalated profiles, appeals, decided today, Munshi Books & Nida Farooq review cards with reasons and reject/approve actions).
  - Provided zero-404 route coverage for all secondary role navigation routes (`/talent/profile`, `/talent/resume`, `/talent/matches`, `/mentor/profile`, `/mentor/requests`, `/investor/profile`, `/investor/founders`, `/investor/requests`).
- **Tested:**
  - Automated `npm run build` static generation across all 24 routes passing cleanly with 0 TypeScript and 0 linting errors.
  - In-browser verification of responsive breakpoints (mobile drawer, tablet rail, laptop wireframe view).
  - Auth route guards, role redirection, and mock login verification across all 5 roles.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-10-17: VOSS corpus transcription (Codex)

- **Feature and IDs:** Compliance assistant, FR-8, NFR-12, NFR-14.
- **Built:** Added a reviewed text transcription of the scanned FBR VOSS circular. Marked the PDF inactive for indexing but retained it for provenance; recorded the transcription hash and method in the corpus manifest and updated the corpus instructions and decision log.
- **Tested:** Compared the transcription with the extracted page image; manifest/hash verification still needs to be run after all corpus edits.
- **Cut or partial:** No OCR package was installed; transcription is manual and explicitly annotated. Corpus indexing and gold-set evaluation remain.
- **Differs from the report?** No; this implements the report corpus source with the hand-transcription method allowed by the corpus plan.

## 2026-11-12: FYP-1 schema gap report (Codex)

- **Feature and IDs:** Schema inventory; supports FR-6, FR-8, FR-10, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-19, FR-20, FR-21, FR-22, FR-24, FR-25, FR-26, FR-27, FR-29 and NFR-15. Compliance rows are regression-only and out of scope.
- **Built:** Added `docs/schema_gap_report.md`, mapping all 37 FYP-1 ER-diagram tables to their current implementation status and documenting differing physical names and columns.
- **Tested:** Ran the existing backend suite with results saved under `docs/test-results/`; no schema or application behavior changed.
- **Cut or partial:** No migrations, tables, API contracts, or compliance changes. The missing Backend Implementation Guide leaves BT-01..BT-12 mapping pending.
- **Differs from the report?** The report baseline is represented by existing ER diagrams because the formal data dictionary is not present in this checkout.

## 2026-11-12: Auth consent, deletion, and fake LinkedIn provider (Codex)

- **Feature and IDs:** FR-17, FR-22, FR-27, NFR-4, NFR-5, NFR-9, NFR-11, NFR-22.
- **Built:** Added registration consent records, validated role path registration with no public admin role, consent withdrawal, immediate account disablement with a 30-day purge schedule, `oauth_identities`, and a fake LinkedIn provider behind a provider interface. Added migration `0010` and updated existing registration tests for the approved contract.
- **Tested:** 99 backend tests passed with one existing Starlette/AnyIO deprecation warning; compliance/RAG tests ran only as regression tests and remain out of scope.
- **Cut or partial:** Real LinkedIn OAuth credentials and network integration are not included; the purge worker remains step 9.
- **Differs from the report?** Yes. The report still needs to describe the new auth endpoints and the fake-provider boundary; see `docs/pending-report-changes.md`.

## 2026-11-12: Talent profiles and five-signal verification (Codex)

- **Feature and IDs:** FR-12, FR-13, FR-14, FR-15, FR-19, FR-20, NFR-9, NFR-15, NFR-22.
- **Built:** Added `talent_profiles` and `verification_signals` in migration `0011`; added optional validated GitHub links, full talent verification, versioned configurable weights/thresholds, manual-SECP and portfolio interfaces, all five signal inputs/outcomes/reasons, and auto-verified/review/auto-rejected band handling.
- **Tested:** 102 backend tests passed with one existing Starlette/AnyIO deprecation warning; compliance/RAG tests ran only for regression and remain frozen/out of scope.
- **Cut or partial:** GitHub activity metrics are represented by optional link presence in this slice; real SECP lookup is intentionally not implemented. High scores remain pending while the manual SECP signal is pending.
- **Differs from the report?** Yes. The report needs to describe full talent verification and normalized signal audit storage; see `docs/pending-report-changes.md`.

## 2026-11-12: LLM Gateway cache, queue position, and call metadata (Codex)

- **Feature and IDs:** NFR-2, NFR-8, NFR-11, NFR-19, NFR-22.
- **Built:** Added a private per-user disk cache for non-compliance structured results with a 24-hour expiry and account-deletion cleanup; a FIFO tracker reports waiting position in internal logs and persisted metadata; migration `0012` stores sanitized per-attempt gateway metadata without prompt, evidence, input, or output content. Public route contracts and compliance generation signatures/behavior remain unchanged.
- **Tested:** 114 backend tests passed; 22 compliance regression tests passed; 11 RAG regression tests passed. Each run has console and JUnit output in `docs/test-results/`. One existing Starlette/AnyIO deprecation warning appeared in backend and compliance runs.
- **Cut or partial:** Cache is process-local filesystem storage; no distributed cache or API queue-position field was added. Report follow-up is in `docs/pending-report-changes.md`.
- **Differs from the report?** Yes. The report currently describes prompt/evidence logging; update it to describe sanitized metadata and the private cache as specified in `docs/pending-report-changes.md`.

## 2026-11-13: Matching eligibility and contact visibility review (Codex)

- **Feature and IDs:** Matching, FR-7, FR-10, FR-29, NFR-3, NFR-5, NFR-6.
- **Built:** Fixed founder match history to filter closed profiles and inactive candidates in the database query before pagination. Added regressions for page filling, inactive candidates, contact visibility while acceptance is pending, and the PostgreSQL pgvector cosine-distance query. Existing ranking weights and sector/stage scoring decision were preserved.
- **Tested:** 15 focused matching tests, 116 backend tests, 22 isolated compliance regression tests, and 11 RAG regression tests passed. Saved console and JUnit output under `docs/test-results/`; `git diff --check` passed.
- **Cut or partial:** No live PostgreSQL/pgvector server was used; PostgreSQL SQL compilation and the local Python cosine path were tested. Match records remain startup-anchored, so the direct talentΓÇômentor pairing named by FR-7 is not implemented and needs an API/domain-model decision.
- **Differs from the report?** Sector/stage weights remain as already recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`. `main.tex` is absent from this checkout, so review used `docs/context/requirements.md` and `docs/context/architecture.md`.

## 2026-11-13: Job board eligibility and listing validation (Codex)

- **Feature and IDs:** Job and internship board, FR-6, FR-24, FR-25, NFR-5, NFR-22.
- **Built:** Talent can save only open listings from verified startups, matching browse and application eligibility. Listing create and patch now reject whitespace-only titles, descriptions, and locations. No endpoint or database contract was added.
- **Tested:** 4 focused job tests, 118 backend tests, 22 isolated compliance regression tests, and 11 RAG regression tests passed. Console and JUnit output is saved under `docs/test-results/`; `git diff --check` passed.
- **Cut or partial:** No frontend job-board walkthrough or live deployment test was run. The report source `main.tex` is absent; the behavior was compared with `docs/context/requirements.md` and the coding plan.
- **Differs from the report?** No change to the feature flow or schema; this closes consistency and input-validation gaps in the existing contract.

## 2026-11-13: Background profile embeddings and account deletion purge (Codex)

- **Feature and IDs:** Profile matching embeddings (FR-7, NFR-20); consent deletion (FR-27, NFR-10, NFR-11); worker and scheduler (NFR-2, NFR-21).
- **Built:** Added retryable, result-free Celery tasks to regenerate saved profile embeddings and purge inactive accounts once their 30-day deletion date is due. Purge clears per-user response cache, private resume PDFs, and cascaded user data. A single Beat service queues purges every 15 minutes. Profile saves enqueue embedding work and fall back to synchronous generation if Redis is unavailable. No migration or endpoint contract changed.
- **Tested:** 122 backend tests passed with 93.8% app line coverage (848/904 executable line starts; 2329.72 seconds). After final test dependency wiring, 29 focused task, infrastructure, matching, and admin tests passed. The isolated compliance regression suite passed 22 tests and the RAG regression suite passed 11. One existing Starlette/AnyIO deprecation warning appeared in backend and compliance runs. Console, JUnit, and coverage outputs are recorded in `docs/test-results/` and `backend/TESTS.md`.
- **Cut or partial:** No live Redis/Celery deployment or PostgreSQL purge run was performed; task behavior was verified with isolated SQLite, private disk-cache, and PDF fixtures.
- **Differs from the report?** No known difference from the available requirements summary; `main.tex` is absent from this checkout.

# 2026-11-21: Resume optimizer schema validation (Codex)

- **Feature and IDs:** Resume optimizer, FR-5, NFR-7.
- **Built:** Matched the prompt's requested `reasoning` field to the Pydantic response schema and added privacy-safe validation diagnostics containing only field paths and error types.
- **Tested:** All 10 resume optimizer tests passed; one existing Starlette/AnyIO deprecation warning appeared.
- **Cut or partial:** No live Gemini call was run; confirm the reported failure is resolved with the configured model in the local app.
- **Differs from the report?** No change to the feature flow or response contract.

## 2026-11-21: Gemini fallback model wiring (Codex)

- **Feature and IDs:** LLM Gateway, FR-5, NFR-8, NFR-19.
- **Built:** Passed the configured optional fallback model from settings into the shared Gemini gateway so transient provider failures can use the existing fallback path.
- **Tested:** The new gateway configuration regression and all LLM gateway tests passed (18 total).
- **Cut or partial:** No live provider call was run; local `GEMINI_FALLBACK_MODEL` configuration and provider access still need to be confirmed.
- **Differs from the report?** No change to feature behavior or API contract; this connects an existing configuration option.

## 2026-11-22: Consent, rate limits, and runtime guards (Codex)

- **Feature and IDs:** Consent processing rules, rate limits, Gemini/JWT settings, scraping policy, generic server errors; FR-5, FR-7, FR-12, FR-18, FR-23, NFR-4, NFR-9, NFR-19, NFR-21, NFR-23.
- **Built:** Added consent checks to new processing routes and candidate filtering, pinned slowapi 0.1.10, added configurable request limits, Gemini 2.5 default/warnings, production JWT guard, scrape-domain policy, and a sanitized 500 handler.
- **Tested:** Integrated full backend suite: 152 passed, 0 failed; RAG regression: 11 passed, 0 failed. No live Redis, PostgreSQL, Gemini, Firecrawl, or LinkedIn was used.
- **Cut or partial:** Rate limits were verified with the in-memory backend in tests; distributed Redis rate limiting was not exercised.
- **Differs from the report?** Runtime safeguards and consent processing behavior need report updates; see this phase's pending report row.

## 2026-11-22: Background embedding and corpus tasks (Codex)

- **Feature and IDs:** Profile embedding freshness, corpus indexing task, test inventory, schema and API docs; FR-5, FR-7, NFR-12, NFR-14, NFR-20, NFR-22.
- **Built:** Added migration `0015` with `ecosystem_profiles.source_hash`, idempotent single-profile and batched stale-embedding regeneration, and a Celery wrapper for the existing corpus indexer. Added BT-08 hard-filter, BT-10 transition, BT-12 migration/dictionary checks; regenerated the model-backed dictionary, 37-concept schema report, API change guide, test ledger, and OpenAPI export.
- **Tested:** Full backend suite: 152 passed, 0 failed; RAG regression: 11 passed, 0 failed. The empty-SQLite migration suite upgrades to head and downgrades to base.
- **Cut or partial:** No live Celery worker, PostgreSQL/pgvector, Redis, or corpus re-embedding run was performed.
- **Differs from the report?** Migration 0015 and the requester self-acceptance 409 behavior are recorded in `docs/DECISIONS.md` and `docs/pending-report-changes.md`.

## 2026-11-02: graphify installed, skill-only (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling for context and token savings (no FR/NFR).
- **Built:** `uv tool install graphifyy==0.9.100` (isolated uv tool, on Ali's machine only). Then `graphify install --project --platform agents`, which wrote the skill to `.agents/skills/graphify/` (gitignored). Copied `SKILL.md` and `references/` to `.claude/skills/graphify/`, left out the `.graphify_version` marker. Copied the Apache-2.0, MIT and NOTICE files to `third_party_licenses/`. One local edit: the `SKILL.md` description now says "Use only when the user asks for /graphify", same as ponytail.
- **Tested:** `graphify --version` prints 0.9.100. After the install, `git status` showed no change to `CLAUDE.md` or `.claude/settings.json`. Scanned the copied files for download, delete, commit and push commands: only documentation of `graphify hook install` in `references/hooks.md`. The graph itself has **not** been built (`/graphify .` not run).
- **Cut or partial:** Did not use plain `graphify install --project` as `THIRD_PARTY.md` said. Reading `install.py` showed that command also appends a section to `CLAUDE.md` and writes a `PreToolUse` hook into `.claude/settings.json`; both are off limits here. `graphify hook install` and `graphify claude install` must not be run. Set `GRAPHIFY_QUERY_LOG_DISABLE=1` in your shell profile (not done by Claude).
- **Differs from the report?** No. The report does not mention graphify. It differs from the install steps in `THIRD_PARTY.md`, which are corrected there.

## 2026-11-02: spec-kit CLI installed, personal (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling for spec-driven work (no FR/NFR).
- **Built:** `uv tool install specify-cli==1.2.6` (isolated uv tool, Ali's machine only). The README's own install line is `uv tool install specify-cli`; PyPI 1.2.6 matches the GitHub tag `v1.2.6` (commit 9eacc24). Nothing copied into the repo.
- **Tested:** `specify --help` runs. **`specify init` was not run**; it writes `.specify/` and agent command files and needs its own OK. The source has no telemetry; its only network call is an optional update check to the GitHub releases API.
- **Cut or partial:** Not initialised in this repo. Overlaps the `spec-driven-development` skill, so use one of the two per feature, not both.
- **Differs from the report?** No.

## 2026-11-02: docx/pdf/pptx/xlsx skills and code-review plugin, personal (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** `docx`, `pdf`, `pptx`, `xlsx`: nothing installed. They already load from Ali's claude.ai account (`anthropic-skills:*`) and are not on disk, so there is nothing to copy. Anthropic's licence is all rights reserved, so they never go into the repo. `code-review` plugin: `claude plugin install code-review@claude-plugins-official --scope user`, version 1.0.1, Apache-2.0. It was already in the local marketplace copy, so no clone was needed.
- **Tested:** `claude plugin list` shows `code-review@claude-plugins-official` enabled at user scope. The command was **not run** on a PR. Read the plugin: one command file, no hooks, no MCP server. It posts to GitHub only with `--comment`, and `gh` is not installed on this machine.
- **Cut or partial:** Use `/code-review` without `--comment` unless a person asks for a post. The plugin command and the built-in `code-review` skill share a name, so check which one runs.
- **Differs from the report?** No.

## 2026-11-02: my-claude-skills and awesome-claude-skills, personal only (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Cloned both repos to `~/claude-tools/` (outside the project). Copied all 6 skills of my-claude-skills (commit a67d698) and 6 of 864 from awesome-claude-skills (commit be2a406) to `~/.claude/skills/`. Neither repo has a LICENSE file, so nothing was copied into this repo, `.claude/skills/` or `third_party_licenses/`.
- **Tested:** Scanned every `.py` file and `SKILL.md` for downloads, pipe-to-shell, deletes, network calls, `eval`/`exec` and instruction overrides. my-claude-skills: local scanners only; the one `git clone` and `rmtree` are in the auditor's optional repo-URL mode and act on its own temp folder. awesome-claude-skills: the six installed are single-file prompt skills with no scripts. Not run on any project file, and not every line of every file was read.
- **Cut or partial:** awesome-claude-skills: 832 of 864 skills are Composio connectors that need Rube MCP (hosted by Composio) and an OAuth connection per service, so they were **not** installed (corrected 2026-11-03; first written as "account and API key"). Also skipped: 10 duplicates of skills already in the claude.ai account, and skills that post to Slack, read chat history, download videos, or move files. Tell Claude if you want any of those.
- **Differs from the report?** No.

## 2026-11-02: career-ops, replica-skill (personal) and financial-services (skipped) (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Cloned career-ops (20b9fd3), financial-services (6056506) and replica-skill (77c9436) to `~/claude-tools/`. career-ops: `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install` in its own folder (7 packages, 0 vulnerabilities reported). It is not installed as a plugin, because the plugin's `SessionStart` hook runs a Node script on its own. replica-skill: copied `replica-recon`, `replica-diff`, `replica-test`, `replica-design`, `replica-build` to `~/.claude/skills/`. Nothing was copied into the repo.
- **Tested:** Read each README, `package.json`, hook files and MCP config, and grepped for download, delete, deploy and key patterns. career-ops was not started and no CV or key was entered. The replica skills were not run. Not every file was read: career-ops has about 3,000.
- **Cut or partial:** financial-services was read and **not installed**: wrong domain, about 13 paid data connectors, and our scope excludes investment advice. Chromium was not downloaded, so career-ops PDF generation and browser checks will not work until `npx playwright install chromium` is run. replica-skill: backend, architect, brand, entrepreneur, launch and deploy were left out. **Update 2026-11-03:** brand, entrepreneur and launch were added after reading all six; architect, backend and deploy stay out. `replica-design` and `replica-build` are built to rebuild another app's design system; the Figma prototypes and `DESIGN.md` still win for Founder's Carnet.
- **Differs from the report?** No.

## 2026-11-02: optional personal plugins from SETUP.md section 8 (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. `claude-md-management` and `claude-code-setup` already load from Ali's claude.ai account (and exist in `claude-plugins-official`). `claude-context-optimizer` was cloned to `~/claude-tools/` (1fb7a86, v5.1.1, MIT) and read.
- **Tested:** Read `hooks/hooks.json`. Not every source file was read and nothing was run.
- **Cut or partial:** `claude-context-optimizer` skipped: it registers six hooks that run on its own, against the hooks rule in `CLAUDE.md`. A skills-only copy (6 skills) was possible and was declined. **Superseded 2026-11-03:** Ali reversed this; it is approved for the separate hooks profile only, via `--plugin-dir` from the pinned clone (1fb7a86). See the THIRD_PARTY.md install log. `SETUP.md` section 8 still says v4.12.1 and should be corrected by a person.
- **Differs from the report?** No.

## 2026-11-02: rea read, install parked (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. Cloned `morluto/rea` to `~/claude-tools/rea` (920d634, npm `rea-agents` 6.8.0, MIT) and read its README, install docs, `server.json`, `DISCLAIMER.md` and `SECURITY.md`.
- **Tested:** Nothing was run, including `rea setup --dry-run`. The MCP entry format was taken from the project's own tests, not generated. Not every file was read: the repo has about 7,000.
- **Cut or partial:** Parked by Ali ("full install later") until Node is upgraded to 24.22.1 or newer; the machine has 24.18.0. 172 tools and a large default catalog (about 496 KB), so narrow it with `--tool-families` when installing. No Founder's Carnet requirement needs it.
- **Differs from the report?** No.

## 2026-11-02: gsd-core read, dry-run, skipped (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. Cloned `open-gsd/gsd-core` to `~/claude-tools/gsd-core` (bfab824, MIT). Ran `npx -y @opengsd/gsd-core@1.19.0 --claude --global --profile=core --dry-run`.
- **Tested:** The dry-run printed only a legacy-cleanup note ("would remove" an update-cache file under `~/.cache/gsd`) and no install plan. `~/.claude/settings.json` had the same hash before and after (512 bytes). The clone's own `bin/install.js --help` fails on a missing file, so installer flags and the hook list come from reading the source, not from a run.
- **Cut or partial:** Skipped by Ali. The installer has no hooks-off flag and a global install adds about 25 auto-running hooks to `~/.claude/settings.json`, against the hooks rule and the no-global-install rule. Version answer for `SETUP.md` section 10: npm `latest` is 1.19.0; 1.17.0 and 1.12.0 are older, so the open mismatch should be closed by pinning 1.19.0 if it is ever installed.
- **Differs from the report?** No.

## 2026-11-03: ECC read, skipped (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. Cloned `affaan-m/ECC` to `~/claude-tools/ecc` (b38be6a, MIT; npm `ecc-universal` 2.2.3 is `latest`). Read `SETUP.md` section 6, `.claude/settings.json`, `.claude/hooks/guard.py`, ECC's `scripts/setup.js`, `claude-plugin-setup.js`, `hook-flags.js`, `plugin.json` and `hooks/hooks.json`.
- **Tested:** Nothing was run, including `setup --dry-run`. Hook gating was read from source, not observed. Most of the repo's 4,701 files were not read. Whether the project deny rules still win over ECC hooks was not tested.
- **Cut or partial:** Skipped by Ali on conflict. **Superseded 2026-11-03:** Ali reversed this; approved via `--plugin-dir` from the pinned clone (b38be6a) in the separate hooks profile only, hooks disabled by `ECC_HOOKS_ENABLED=false`, rules `common` + `python` (16 files) copied to `C:\Users\pakistan\.claude-hooks\rules\ecc\`. Correction: the plugin has 27 hook entries across 8 events, not 26 across 9. (1) Global scope against the no-global-installs rule. (2) "Hooks off" is a plugin option; the 27 hook entries stay registered and each starts `node` before exiting, and the option defaults to on if missing. (3) If hooks were enabled, `pre:config-protection` and `pre:edit-write:gateguard-fact-force` overlap `guard.py`'s Write/Edit matcher. `SETUP.md` section 6 should be corrected: "hooks off" does not remove the hooks.
- **Differs from the report?** No.

## 2026-11-03: setup docs corrected after the installs (Ali, with Claude Code)

- **Feature and IDs:** Documentation hygiene (no FR/NFR).
- **Built:** With Ali's OK, edited four existing files. `THIRD_PARTY.md`: graphify setup steps rewritten (skill-only `--platform agents`, pinned 0.9.100, Gemini-key and `rm -f` warnings), section D table given a status column, "Left out" updated, and the stale "not installed yet" lines for spec-kit and graphify fixed. `CLAUDE.md`: added the `graphify` row to the skills table and corrected the "not installed yet" sentence (backup saved first with `python scripts/backup.py snapshot CLAUDE.md`). `SETUP.md`: claude-context-optimizer v4.12.1 to v5.1.1 with its six hooks, a note under section 6 that ECC "hooks off" only disables the hooks, and a version note under section 10 for gsd-core (1.19.0 is `latest`).
- **Tested:** Cheap line-grep scan of the graphify skill and 17 personal skill folders (report kept outside the repo). `scripts/scan_for_keys.py` clean. Project Python checked read-only: only `ml/.venv` exists (3.11.9); `backend/` and `rag/` had no `.venv` in this checkout. No installed tool was run on a project file.
- **Cut or partial:** Nothing committed. The `SETUP.md` section 6 and 10 notes are short annotations, not rewrites of those sections.
- **Differs from the report?** No.

## 2026-11-03: graphify safe use (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR). Operating note, not a decision.
- **Rules:** Do not run `/graphify` on the repo root or on `docs/`. Anything that is not code (docs, PDFs, images) goes to an LLM for the semantic pass. Start with `backend/` only, code only (`--code-only`), and keep `docs/report/` and the four protected report files out. Before any run, check that `GEMINI_API_KEY` and `GOOGLE_API_KEY` are unset, or set `GRAPHIFY_BACKEND=none`. With a Gemini key set, non-code files go to Gemini instead of staying in the Claude session.
- **Checked 2026-11-03:** both variables unset in process, user and machine scope; no real `.env` in the repo, only `.env.example`.
- **Output:** `graphify-out/` is already in `.gitignore`. Delete it by hand to undo a run.

## 2026-11-03: graphify ignore file, venv wording, separate hooks profile folders (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling and setup docs (no FR/NFR).
- **Built:** Added `.graphifyignore` (anchored: `/docs/`, `/rag/data/`, `/backend/app.db`). `SETUP.md` section 5 now says `py -3.11 -m venv .venv` (backup `.claude/backups/20261103-030913-636522/SETUP.md`). Created two empty folders outside the repo for a separate hooks profile: `C:\Users\pakistan\.claude-hooks` (to be used as `CLAUDE_CONFIG_DIR`) and `C:\Users\pakistan\claude-lab` (launch folder). `~/.claude/settings.json` has the same hash as before (0ee16cd1ΓÇª).
- **Tested:** `python scripts/scan_for_keys.py`: no keys in 493 files. Not tested: how graphify treats the anchored patterns, and `CLAUDE_CONFIG_DIR` behaviour on this machine (read in the docs only).
- **Cut or partial:** No hook-based tool installed yet. The PowerShell launch helper was shown, not written.
- **Differs from the report?** No.

## 2026-11-03: ECC, caveman approved (hooks profile only); gstack kept skipped (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. ECC (pinned clone b38be6a) and caveman (pinned clone 2e068f7) are approved to be used only through `claude --plugin-dir` in the separate hooks profile (`CLAUDE_CONFIG_DIR=C:\Users\pakistan\.claude-hooks`). 16 ECC rule files (`common` 10, `python` 6) copied to `C:\Users\pakistan\.claude-hooks\rules\ecc\`. `~/.claude/settings.json` hash unchanged (0ee16cd1ΓÇª).
- **Tested:** Nothing run. Hook lists come from `hooks.json` and `plugin.json`. Correction: ECC has 27 hook entries across 8 events (earlier notes said 26 across 9).
- **Cut or partial:** gstack kept skipped: hardcoded `~/.claude` paths in all 62 skills, needs Bun, and ship/land-and-deploy workflows conflict with CLAUDE.md. caveman must not be active in founders-carnet. Not verified: caveman's default mode, gstack's telemetry destination.
- **Differs from the report?** No.

## 2026-11-03: codebase-memory-mcp installed in reduced form, hooks profile only (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Downloaded release v0.12.1 `codebase-memory-mcp-windows-amd64.zip` and `checksums.txt` to `C:\Users\pakistan\claude-tools\cbm\v0.12.1\`, verified SHA-256, extracted. Registered the unsigned exe as an MCP server only in the profile `C:\Users\pakistan\.claude-hooks` (`claude mcp add --scope user`, `CBM_CACHE_DIR` inside the profile) and set `watcher_enabled false`. `install.ps1` was not run.
- **Tested:** `--version` prints 0.12.1. Main `settings.json` hash unchanged (0ee16cd1ΓÇª); no `codebase-memory` entry in the main `.claude.json` or `installed_plugins.json`; no `~/.cache/codebase-memory-mcp` folder created; no process left running. One script check printed "unchanged" from empty values (a PowerShell alias clash on my helper name `H`) and was redone with `sha256sum`. Not tested: the server inside a Claude session, any indexing, the Sigstore bundle.
- **Cut or partial:** No hooks, agents, PATH change or daemon install. The repo is not indexed and must not be until Ali says so. Overlaps graphify. **Dropped by Ali later on 2026-11-03** (graphify kept); removal is by hand, see the entry below.
- **Differs from the report?** No.

## 2026-11-03: claude-swarm, screenshot-to-code, AgentForge-AIOrchestrator read, kept as reference clones (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed. Cloned the three to `C:\Users\pakistan\claude-tools\` (9b1c556, a813977, f19bcd6) and read their READMEs, package files and key use.
- **Tested:** Nothing run. Grep only for keys, process execution and analytics words.
- **Cut or partial:** None is a skill pack (no `SKILL.md` in any). All three need paid keys or an account (Anthropic; OpenAI, Anthropic or Gemini plus Replicate; Supabase plus OpenRouter and NVIDIA). AgentForge has no licence. Ali chose reference clones only.
- **Differs from the report?** No.

## 2026-11-03: four personal skills restored after an accidental deletion (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Re-copied `replica-design`, `replica-build` (from `~/claude-tools/replica-skill`, 77c9436) and `ci-cd-pipeline-builder`, `performance-profiler` (from `~/claude-tools/my-claude-skills`, a67d698) into `C:\Users\pakistan\.claude\skills\`. Personal only; nothing in the repo.
- **Tested:** Both clones were at the expected commits with no uncommitted changes before copying. `diff -r` of each restored folder against its clone showed no differences. File counts 3, 1, 7 and 3 as expected.
- **Cut or partial:** None. The rows stay "installed".
- **Differs from the report?** No.

## 2026-11-03: replica-skill: the other 6 read, 3 offline helpers added (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Copied `replica-brand`, `replica-entrepreneur` and `replica-launch` (8 files) from `~/claude-tools/replica-skill` (77c9436) to `C:\Users\pakistan\.claude\skills\`. Personal only. `diff -r` against the clone showed no differences.
- **Tested:** Nothing run. Read all six remaining skills: no hooks, no `allowed-tools`; `sweep.py`, `reviews.py` and `listing.py` use only the standard library and showed no network, subprocess or environment-variable use by grep. Not line by line.
- **Cut or partial:** `replica-architect`, `replica-backend` and `replica-deploy` not installed: they default to a stack (Supabase or Neon, Drizzle or Prisma, Next.js, Stripe) that conflicts with the project's architecture rules, and `replica-deploy` is a go-live workflow. The skills' documented commands use `python3`, which is usually absent on Windows.
- **Differs from the report?** No.

## 2026-11-03: awesome-claude-skills: list of the other 858 written, nothing installed (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Wrote `C:\Users\pakistan\claude-tools\awesome-skills-list.md` (outside the repo): 858 numbered rows = 26 general skills + 832 Composio connectors, with purpose, whether Composio/Rube auth is needed, and a keyword-scan note on posting or reading outside services. Generated by a read-only script from the clone at be2a406.
- **Tested:** Row count checks out (858 = 864 SKILL.md files minus the 6 installed). The "outside services" column is a keyword scan of SKILL.md text only; a blank means no keyword matched, not that the skill is safe. Nothing was run.
- **Cut or partial:** No skill installed. Waiting on Ali to pick names from the list. The 832 connectors all route data through Composio's hosted Rube MCP.
- **Differs from the report?** No.

## 2026-11-03: decisions after report B (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling and setup docs (no FR/NFR).
- **Built:** `SETUP.md` sections 6 and 8 corrected to match the separate-profile decision. `replica-design` and `replica-build` copied (byte-identical) to `C:\Users\pakistan\.claude-hooks\skills\`. A proposed `docs/DECISIONS.md` entry written to `C:\Users\pakistan\claude-tools\decisions-proposal.md`, outside the repo, for Ali to paste.
- **Tested:** `diff -r` of both copied skills against the clone and the main copies: identical. Main `settings.json` hash unchanged.
- **Cut or partial:** codebase-memory-mcp dropped (graphify kept); Claude deleted nothing, and Ali removes the binary folders, the profile cache and the MCP registration by hand. No virtual environments created (Ali's decision). career-ops and the code-review plugin kept. **Update 2026-11-03 (later):** Ali decided `replica-design` and `replica-build` stay in the main config; the profile copies are redundant and may be removed by Ali.
- **Differs from the report?** No.

## 2026-11-03: placement plan adjusted: normal config versus personal-tools profile (Ali, with Claude Code)

- **Feature and IDs:** Developer tooling (no FR/NFR).
- **Built:** Nothing installed or moved. Plan: hook-free personal tools in the normal config, every hook-based tool in `C:\Users\pakistan\.claude-hooks`, launched only outside the FYP repo. All tools logged on 2 and 3 November 2026 are personal tools, not required by the FYP.
- **Tested:** Sizes measured for the profile (104 KB) and four plugin clones (1.4 MB, 34 MB, 105 MB, 116 MB). None of last round's removals has been run.
- **Cut or partial:** Decided: replica-design/build stay in the main config; codebase-memory-mcp stays dropped; gstack stays skipped; the profile does not sync the claude.ai account (`C:\Users\pakistan\.claude-hooks\settings.json` written with `syncClaudeAiPlugins` and `syncClaudeAiSkills` set to `false`).
- **Differs from the report?** No.

## 2026-11-15: Step 3d: /privacy, /terms, public layout extraction, register consent links (Ali, with Gemini)

- **Feature and IDs:** FR-1, FR-2, NFR-10, NFR-13 (Public information architecture, privacy policy, terms of service, consent flow).
- **Built:**
  - Extracted shared `PublicNav` and `PublicFooter` into `frontend/src/components/layout/`.
  - Added `/privacy` and `/terms` public routes with `bg-hero-gradient`, single white card (`rounded-card`, `1px hairline`, `shadow-modal-elevation`), sentence-case headings, and body text at `16px` (`text-base`).
  - Terms copy updated: "Account closure" removed; "Your profile is shown to other members only under the introduction rules above." added.
  - Privacy copy updated: "your email address, your role and the profile details you add" used.
  - Landing and auth consent links: ConsentBox details updated with real `target="_blank" rel="noopener noreferrer"` links with visible focus rings.
  - Landing footer: 768px and 390px left aligned on shared edge, links in one row (`What it is`, `How it works`, `Roles`, `Contact`, `Privacy`, `Terms`), copyright on one line.
- **Tested:**
  - `playwright` screenshots at 1440, 768, and 390 for `/privacy`, `/terms`, and `/` at 768 and 390.
  - Measured `scrollWidth === innerWidth` on all captured breakpoints (1440=1440, 768=768, 390=390) with zero horizontal overflow.
  - Banned-word, dash, raw hex, and arbitrary Tailwind bracket sweeps passed with 0 errors.
  - `npm run lint` passed with 0 errors.
  - `npx tsc --noEmit` passed with 0 errors.
  - `npm run build` completed in 13.2s, 27/27 static pages generated.
- **Cut or partial:** Section 6 (Product Preview) remains deferred per Step 3c instructions.
- **Differs from the report?** No.

## 2026-11-15: Initial frontend Playwright tests and CI suite (Ali, with Gemini)

- **Feature and IDs:** FT-02, FT-03, FT-09, FT-10, FR-17, FR-22 (Automated frontend verification and CI gates).
- **Built:**
  - Added `test:e2e` script to `frontend/package.json` utilizing the existing Playwright devDependency.
  - Configured `frontend/playwright.config.ts` for automated test server start on port 3000.
  - Added FT-02 test (`frontend/tests/ft-02-register-consent.spec.ts`) verifying the registration consent requirement (FR-17).
  - Added FT-03 test (`frontend/tests/ft-03-register-roles.spec.ts`) verifying the registration role dropdown excludes the admin role (FR-22).
  - Added FT-09 test (`frontend/tests/ft-09-mobile-viewport.spec.ts`) verifying zero horizontal overflow at 390px across all built pages (/, /login, /register, /privacy, /terms).
  - Created `docs/frontend-test-log.md` recording test execution results and the combined FT-10 CI check note.
- **Tested:**
  - Ran `npm run test:e2e`: all 7 test cases passed.
  - Ran FT-10 verification commands: `npm run lint` passed (0 errors), `npx tsc --noEmit` passed (0 errors), and `npm run build` passed (27 of 27 static pages generated).
- **Cut or partial:** Vitest and Testing Library packages were not approved yet because the screens that need them (such as the talent dashboard for FT-06 and the compliance assistant for FT-07) are not built yet. FT-01, FT-04, FT-05, and FT-08 wait for their respective screens to be built.
- **Differs from the report?** No.

## 2026-11-16: Rebuild Founder Dashboard from design reference (Ali, with Gemini)

- **Feature and IDs:** Founder Dashboard, FR-1, FR-2, FR-3, FR-7, FR-10, FR-15, NFR-6 (Founder workspace overview, AI-evaluated readiness rubric, next action checklist, pitch feedback logs, and matches preview).
- **Built:**
  - Rebuilt `/founder/dashboard` in `frontend/src/app/(dashboard)/founder/dashboard/page.tsx` following the accepted design reference (`founder_dashboard_bilal_ahmed`) and DESIGN.md tokens.
  - Added typed fixtures in `frontend/src/fixtures/founder-dashboard.ts` covering company overview, 7-dimension readiness rubric with next actions, next action items, pitch diagnostic logs, and investor and mentor match candidates.
  - Sub-header bar with breadcrumb and interactive toggle between Active dashboard and First-time onboarding checklist.
  - Hero monolith card in ink black with dynamic 1.0 to 5.0 readiness rubric ruler, progress bar, tier landmark, and principle disclaimer: "A rubric guide, not a funding probability."
  - Read-only Rubric Breakdown and Evaluation dialog per FR-2 displaying 7 dimensions (Problem clarity, Market definition, Differentiation, Business model, Traction, Team, Scalability) with scores, one-line descriptions, and explicit next actions. Scores are evaluated by the system (language model) and cannot be edited by the founder. Accessible dialog with Escape key close and labelled controls.
  - Two-column asymmetric layout with Next actions (7 cols) supporting completion checkboxes, and Recent pitch feedback (5 cols) displaying plain simulation notices without AI badges or sparkles.
  - Match preview section with 1 featured investor card (Ayesha Qureshi, 6 cols) and 2 standard cards (Hamza Iqbal, Sana Rauf, 3 cols each) featuring profile similarity percentages, tags, rationale, stateful match request buttons, and contact hiding before mutual acceptance per FR-7 and NFR-6.
  - First-time onboarding empty state view with 3 foundational steps and locked introductions callout.
- **Tested:**
  - `npm run lint` passed with 0 errors (1 unused variable warning in placeholder admin dashboard).
  - `npx tsc --noEmit` passed with 0 errors.
  - `npm run build` completed successfully, generating 27 of 27 static pages.
  - `npm run test:e2e` passed (7 of 7 Playwright tests).
  - Viewport verification at 1440px and 390px confirmed zero horizontal overflow (scrollWidth equals clientWidth).
- **Cut or partial:** Aggregated dashboard state, dynamic rubric saving, and match requests operate on typed fixtures; backend endpoints for these are not built yet.
- **Differs from the report?** Yes; tracked in `docs/pending-report-changes.md` (2026-11-16 entry).

## 2026-11-17: Fix pass on Founder Dashboard (Ali, with Gemini)

- **Feature and IDs:** FR-2, FR-7, NFR-6 (Founder Dashboard fix pass: overflow, gradients, contrast, invented content, match labels, rubric dialog, viewport tests).
- **Built:**
  - `frontend/src/components/layout/TopNav.tsx`: nav pills breakpoint changed from `md` to `xl` (1280 px); date pill breakpoint from `lg` to `xl`; `whitespace-nowrap` added to all nav pill links and date pill. Verified no wrapped nav items and no overflow at 390, 768, 1024, 1280, and 1440 px.
  - `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`:
    - Breadcrumb rebuilt as a single white/95 glass pill "Founder / Dashboard" with `text-text` labels (contrast 17.72:1).
    - "Visible to vetted investors" subline removed from verification badge; badge text "Verified profile" with `text-accent-deep` on white/95 background (contrast 5.51:1).
    - "Cohort target" and "SME bookings" pill block removed.
    - Both decorative gradient divs (absolute glow blobs) removed per DESIGN.md Rule 4.
    - Readiness slider fill changed from gradient to flat `bg-accent`.
    - Scale ruler text labels hidden below `sm` breakpoint; numbers visible at all sizes.
    - Next actions footnote: `+0.4` delta removed; plain prose only.
    - "investor underwriting" replaced with "strengthen your profile for investors".
    - `whitespace-nowrap` on "N pending" pill.
    - Matches heading: "Investor and mentor *matches*"; caption: "Contact details stay hidden until both sides accept."
    - All match cards: `{match.similarityScore}% similarity` with `profile similarity` sub-label; no `% match` text.
    - Rubric dialog title: `7 core evaluation dimensions` (sentence case).
    - Rubric dialog: "Written by a language model simulation" notice added.
  - `frontend/src/fixtures/founder-dashboard.ts`: `hubLocation` simplified to `'Karachi Hub'`; `verificationSubline` updated; pitch feedback `gainNote` fields use "Focus area:" prefix; match tag en dash replaced with hyphen; `cohortTarget` and `activeCorridors` made optional.
  - `frontend/tests/ft-09-founder-dashboard-viewport.spec.ts`: added 768 px and 1024 px overflow tests (alongside existing 1440 px and mobile-viewport tests).
  - `frontend/tests/ft-11-readiness-rubric-dialog.spec.ts`: dialog heading assertion updated to sentence-case title; "Written by a language model simulation" assertion added.
  - `frontend/tests/ft-01-founder-auth-redirect.spec.ts`: removed stale "Executive Carnet" text assertion.
  - `scripts/capture_founder_dashboard.mjs`: rubric screenshot viewport changed to 1440x1400 to show all 7 dimensions.
- **Tested:**
  - `npx tsc --noEmit` passed with 0 errors.
  - `npm run lint` passed with 0 errors (1 pre-existing unused-variable warning in admin dashboard, unrelated).
  - `npm run build` passed: 27 of 27 static routes generated.
  - `npm run test:e2e` passed: 14 of 14 Playwright tests.
  - Overflow confirmed `false` at 390, 768, 1024, 1280, and 1440 px via both Playwright tests and production capture script.
  - Contrast measured at 1440x900, 768x1024, and 390x844: all labels pass 4.5:1 (lowest: verification badge 5.51:1, nav label Profile 4.58:1).
  - Screenshots saved to `frontend/screenshots/` (5 files, deviceScaleFactor 2).
  - Banned-word sweep (em/en dashes, PECA, NFR, AI-generated, powered by, compliant, secure, encrypted, certified) across all 7 touched files: 0 hits after fixture en dash fix.
- **Cut or partial:** None. All 10 items completed.
- **Differs from the report?** Removal of "Cohort target", "SME bookings", and the "Series Seed" stage label from the breadcrumb differs from any report section describing those fields. Added entry to `docs/DECISIONS.md` and row to `docs/pending-report-changes.md` (see below).

## 2026-11-19: Build Talent Dashboard at /talent/dashboard (Gemini)

- **Feature and IDs:** Talent Dashboard, FR-7, FR-22, FR-23, NFR-6.
- **Built:**
  - `frontend/src/fixtures/talent-dashboard.ts`: Created typed initial fixtures (`INITIAL_TALENT_DASHBOARD_DATA`) for talent persona Hamza Iqbal in Lahore. Included 3-stat operational counts (applications submitted, introductions accepted, startup matches), 4 recommended engineering roles with transparent PKR compensation ranges, tracked applications with statuses (`Applied`, `In review`, `Introduction accepted`), founding team matches, structured resume analysis with mandatory simulation notice, and 5-step onboarding checklist.
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: Rebuilt screen adhering to DESIGN.md v3.9.2 and `talent_dashboard_hamza_iqbal` visual reference. Retired import of legacy `TalentDashboard.module.css` (retained on disk). Built glass breadcrumb ("Talent / Dashboard"), active dashboard vs onboarding view switcher, greeting ("Welcome back, *Hamza*") with Instrument Serif italic on yellow, operational summary monolith card, "Roles that match your *profile*" with "Apply now" (circular arrow badge) and "View details" actions, founding team matches with mutual consent introduction requests, tracked applications, structured resume competencies/suggestions with plain "Written by a language model simulation" notice, and mutual consent contact privacy disclosure ("Contact details stay hidden until both sides accept.").
  - `frontend/src/fixtures/founder-dashboard.ts`: Renamed mentor match 2 from Hamza Iqbal to Asad Khan (same role line) to resolve collision with the talent persona.
  - `frontend/tests/ft-12-pitch-feedback-match-privacy.spec.ts`: Updated mentor match candidate assertion to Asad Khan.
  - `frontend/tests/ft-talent-dashboard.spec.ts`: Added Playwright test specs covering FT-01 (role authentication and redirect guard), FT-09 (zero horizontal overflow at 390px, 768px, 1024px, and 1440px), FT-06 (language model simulation notice and absence of AI badges), and FT-04 (contact privacy concealment).
  - `docs/frontend-map.md`: Updated route mapping, fixtures, and added Talent Dashboard section.
  - `docs/pending-report-changes.md`: Logged backend gap for talent dashboard aggregation and application endpoints.
- **Tested:**
  - Statuses stay "Not executed" per instruction (user will run tests, lint, tsc, and build).
- **Cut or partial:** None. Operates on typed fixtures pending backend API implementation.
- **Differs from the report?** Yes; tracked in `docs/pending-report-changes.md` (2026-11-19 entry).

## 2026-11-22: Add supporting classifier scaffold (Copilot)

- **Feature and IDs:** Supporting classifiers, FYP-2; no FR/NFR ID.
- **Built:** Added shared split, metrics, baseline, training, and results helpers,
  plus the resume role, startup outcome, and follow-on funding scaffolds.
  Resume texts are deduplicated before splitting; outcome features exclude
  post-outcome and funding columns. The unresolved funding label remains a
  `NotImplementedError` TODO. Added the dataset guide and ignored local artifacts
  and data paths.
- **Tested:** `ml\.venv\Scripts\python.exe -m pytest ml\classifiers\tests -q`
  passed (8 tests); `backend\.venv\Scripts\ruff.exe check ml\classifiers` and
  `ml\.venv\Scripts\python.exe -m compileall -q ml\classifiers` passed. The
  resume loader returned 4,170 deduplicated technical resumes, and the startup
  loader returned 49,766 rows after the 1990 to 2015 date filter. All three CLI
  help commands ran. No training was run.
- **Cut or partial:** Funding labels and training remain blocked pending the
  dataset label decision.
- **Differs from the report?** No. The scaffold implements the report's planned
  FYP-2 classifier outline and does not claim a model has been trained.

## 2026-11-22: Define supporting classifier loader populations (Copilot)

- **Feature and IDs:** Supporting classifiers, FYP-2; no FR/NFR ID.
- **Built:** Added cross-category resume text removal, binary startup outcome
  labels, startup timing and category features, and the seed-population
  follow-on funding rule using `round_A`. Removed post-event and round columns
  from the funding feature matrix.
- **Tested:** `ml\.venv\Scripts\python.exe -m pytest ml\classifiers\tests -q`
  passed; `backend\.venv\Scripts\ruff.exe check ml\classifiers` passed.
  Loader counts: resume 4,135 rows; startup 13,334 rows with class balance
  7,096 positives and 6,238 negatives; funding 10,903 rows after the
  right-censor cutoff and negative-timing removal, with class balance
  1,480 positives and 9,423 negatives. The binary label is based on `round_A`.
- **Cut or partial:** No model training was run. Dataset label and split
  decisions remain offline FYP-2 work.
- **Differs from the report?** No. The report remains an FYP-2 classifier plan
  and does not add user-facing predictions.

## 2026-11-22: Fix resume classifier training input and evaluation

- **Feature and IDs:** Supporting classifier evaluation, FYP-2; no FR/NFR ID.
- **Built:** The shared trainer now converts the resume `Text` feature frame to a
  one-dimensional string Series while preserving tabular DataFrames. Added a
  minimum-document guard, five-fold CV, held-out test summaries, and comparison
  support for the dummy, logistic regression, and LinearSVC models.
- **Tested:** `ml\.venv\Scripts\python.exe -m ml.classifiers.resume_role.train
  --seeds 5` completed. `ml\.venv\Scripts\python.exe -m pytest
  ml\classifiers\tests -q` passed (13 tests), and
  `backend\.venv\Scripts\ruff.exe check ml\classifiers` passed. Results saved to
  `ml/classifiers/artifacts/resume_role_results.json`.

  | Model | CV macro F1 | Test macro F1 |
  | --- | ---: | ---: |
  | Dummy | 0.0585 ┬▒ 0.0002 | 0.0585 ┬▒ 0.0000 |
  | Logistic regression | 0.8872 ┬▒ 0.0113 | 0.8912 ┬▒ 0.0092 |
  | LinearSVC | 0.8969 ┬▒ 0.0123 | 0.8985 ┬▒ 0.0091 |

- **Cut or partial:** None. No model artifact was saved; only evaluation
  metrics were written. These external-dataset results are offline and not
  user-facing predictions.
- **Differs from the report?** No. This evaluates the planned FYP-2 classifier
  against a simple baseline as described in the report.

## 2026-11-20: RAG evaluation e2e cache directory configuration (Gemini)

- **Feature and IDs:** Compliance Assistant evaluation pipeline, FR-1, NFR-19, NFR-22.
- **Built:**
  - Added `--cache-dir` argument to `rag/evaluation/run_e2e.py` defaulting to a private user directory outside the repository (`~/.founders_carnet/llm_cache`), ensuring validation against `backend/app/services/llm_cache.py::_validated_cache_root` without weakening security rules. Created directory if missing.
  - Added unit test `test_default_llm_cache_dir_passes_validation_and_is_outside_repo` in `rag/tests/test_evaluation_guards.py` verifying that default cache path is strictly outside the repository root, passes validation, and that directories inside repository source roots are rejected.
- **Tested:** `rag/.venv/Scripts/python.exe -m pytest rag/tests -k "not rehearse_reproduces"`.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-21: RAG evaluation e2e retrieved passage adapter (Gemini)

- **Feature and IDs:** Compliance Assistant evaluation pipeline, FR-1, FR-8, NFR-11, NFR-12, NFR-13, NFR-14, NFR-19, NFR-22.
- **Built:**
  - Fixed passage adapter in `rag/evaluation/run_e2e.py` by introducing `EvaluationDocument`, `EvaluationChunk`, `build_evaluation_chunk`, and `adapt_retrieved_passage` mapped from `rag/corpus_manifest.md` and evaluation chunk metadata.
  - Resolved `AttributeError: 'NoneType' object has no attribute 'title'` in `backend/app/services/llm_gateway.py` by providing full document metadata (`title`, `issuing_body`, `effective_date`, `source_url`, `consolidation_date`, `retrieved_at`, `file`).
  - Adapted chunk attributes to present `chunk.text`, parent chunk id with continuation suffix stripped for citation (`canonical_id`), `section`, `page_number`, `page`, `heading_path`, `effective_date`, `source_url`, and `document_file`.
  - Added unit tests in `rag/tests/test_evaluation_guards.py` verifying that unadapted passages fail gateway prompt building with `AttributeError`, while adapter-built passages succeed through the real gateway prompt builder, answer draft generator, validation code, `_citation_result`, and `_numeric_claims_are_supported` using a stub transport without network access.
- **Tested:** `rag/.venv/Scripts/python.exe -m pytest rag/tests -v -k "not rehearse_reproduces"`.
- **Cut or partial:** None.
- **Differs from the report?** No.

## 2026-11-22: Change backend default embedding model to intfloat/multilingual-e5-base (Gemini)

- **Feature and IDs:** Compliance retrieval and ecosystem matching, FR-8, NFR-11, NFR-12, NFR-13, NFR-14.
- **Built:**
  - Changed `_DEFAULT_EMBEDDING_MODEL` in `backend/app/config.py` from `sentence-transformers/paraphrase-multilingual-mpnet-base-v2` to `intfloat/multilingual-e5-base`.
  - Updated the assertion in `backend/tests/test_config.py` to expect the new default.
  - Added test `test_e5_query_encoder_adds_query_prefix` in `backend/tests/test_config.py` verifying that `SentenceTransformerEncoder.encode_query` prepends `query:` for E5 models.
  - Created `backend/scripts/reembed_all.py`: re-indexes ecosystem_profiles in-place (batch=64, skip rows already on the new model, idempotent) and explicitly refuses compliance_chunks with an error directing operators to re-run the corpus indexer so passage splitting is preserved. No Alembic migration needed: both models are 768-dimensional and the pgvector column has no dimension constraint.
  - Added unit test `test_e5_query_parity_with_evaluation_path` calling the real evaluation `encode_query` alongside `SentenceTransformerEncoder.encode_query` on a shared recording fake model, asserting exact element-by-element equality.
  - Added slow test `test_e5_query_parity_with_real_weights` verifying exact numerical parity on real cached E5 weights (skipped if not cached).
  - Updated `backend/README.md` to document the new default and the re-embed step.
  - Added DECISIONS.md entry (2026-11-22) explaining the change and re-embedding requirement.
- **Tested:** `cd backend; ..\rag\.venv\Scripts\python.exe -m pytest tests/ -v` and `rag\.venv\Scripts\python.exe -m pytest rag/tests/ -v -k "not rehearse_reproduces"`.
- **Cut or partial:** None. No network calls, no evaluation scripts touched.
- **Differs from the report?** Yes; default model is now intfloat/multilingual-e5-base. Tracked in docs/DECISIONS.md (2026-11-22).

- **Feature and IDs:** Compliance Assistant retrieval and refusal, FR-8, NFR-11, NFR-12, NFR-13, NFR-14.
- **Built:**
  - Added shared function `refuse_by_dense_top1(dense_top1_cosine, threshold)` in `rag/compliance/retrieve.py` and used it in both `rag/evaluation/run_e2e.py` and `backend/app/services/compliance_retrieval.py` so the evaluated and deployed gates match.
  - In `backend/app/services/compliance_retrieval.py` (`method="hybrid"`), fetched candidates without distance filtering, computed dense top-1 cosine across all candidate chunks, applied the refusal gate, and ranked candidates with `hybrid_retrieve(..., minimum_score=0.0)`.
  - Added `compliance_refusal_threshold: float = 0.8428` in `backend/app/config.py` and wired it into `backend/app/services/wiring.py`.
- **Tested:** User runs tests manually with pytest.
- **Cut or partial:** None.
- **Differs from the report?** Yes; tracked in `docs/pending-report-changes.md` (2026-11-21 entry).

## 2026-11-29: Batch 1 role dashboards, accounts, appeals, and demo seed (Codex)

- **Feature and IDs:** Role dashboard reads, appeal review, account maintenance, demo startup and job data, contact intake, and usage guides; FR-7, FR-10, FR-13, FR-18, FR-21, FR-22, FR-23, FR-24, FR-25, FR-26; NFR-4, NFR-5, NFR-6, NFR-9, NFR-11, NFR-19, NFR-22.
- **Built:** Added mentor, investor, and talent read endpoints; admin appeal list and final decision routes; account name and password maintenance; accepted job application status and migration `0018`; an idempotent fictional seed CLI requiring `DEMO_SEED_PASSWORD`; public contact intake with optional SMTP delivery, a 90-day purge task, and authenticated role-filtered Markdown guides. Exported the updated OpenAPI contract and documented the routes.
- **Tested:** `backend/.venv/Scripts/python.exe -m pytest -q`: 201 passed, 1 skipped, 0 failed. OpenAPI exported with `scripts/export_openapi.py`.
- **Cut or partial:** No contact admin inbox or SMTP retry queue. No frontend changes.
- **Differs from the report?** No.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 1 ΓÇö wire /talent/profile to real backend API, FR-6, FR-23.
- **Built:**
  - Created `frontend/src/types/talent.ts`: `TalentProfileWrite`, `TalentProfileRead`, `EcosystemProfileWrite`, `EcosystemProfileRead`, `TalentAvailability`; re-exports `StartupStage` from `founder.ts`.
  - Replaced placeholder `frontend/src/app/(dashboard)/talent/profile/page.tsx` with full wired page: `Promise.allSettled` on `GET /talent/me/profile` and `GET /matching/me/profile` (404 ΓåÆ empty form); save calls `PUT /matching/me/profile` then `PUT /talent/me/profile`; 429/502/422 error messages; stage chip checkboxes (idea, mvp, growth, scaling); ConsentBox; availability ΓåÆ is_open auto-enforcement; honesty caption "Contact details are hidden until both sides accept."
  - Created `frontend/tests/ft-talent-profile.spec.ts`: 5 tests covering empty-form 404, field population, PUT payload assertions, 422 GitHub URL readable error, 429 rate-limit readable error. Token pattern `['stub', 'talent'].join('-')`.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** UI fields with no backend storage (full name, role title, years of experience, work history) display the note "Not saved to your profile yet" in the sidebar card.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice ΓÇö extended TalentProfile optional fields (backend only), FR-6, FR-23.
- **Built:**
  - `backend/app/feature_schemas.py`: added `ExperienceEntry` (max 10, end_year >= start_year), `EducationEntry` (max 5, end_year >= start_year). Extended `TalentProfileWrite` with `headline`, `linkedin_url` (linkedin.com, HTTPS), `portfolio_url` (HTTPS), `experience`, `education`. Extended `TalentProfileRead` with same five fields. `extra="forbid"` preserved on all models.
  - `backend/app/feature_models.py`: added `headline String(150)`, `linkedin_url String(2048)`, `portfolio_url String(2048)`, `experience JSON (server_default '[]')`, `education JSON (server_default '[]')` to `TalentProfile`.
  - `backend/app/routes/intelligence.py`: updated `save_talent_profile` to map all new fields using `setattr` loop; URL fields serialised to plain strings.
  - `backend/alembic/versions/0017_talent_profile_extended_fields.py`: migration revision `0017` (down: `0016`), SQLite-safe `batch_alter_table`, adds 5 columns with nullable/server_default, full downgrade.
  - `backend/tests/test_talent_profile_fields.py`: 10 tests covering all new fields, partial update, invalid linkedin URL (http / wrong host), invalid portfolio URL (http), end_year before start_year for both experience and education, >10 experience entries, >5 education entries, legacy minimal payload.
- **Tested:** `ruff check` passes clean; schema import smoke-check OK; column list verified.
- **Cut or partial:** New fields not exposed in matching responses (pending policy decision, as instructed).
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 1b ΓÇö frontend wired for extended TalentProfile fields, FR-6, FR-23.
- **Built:**
  - `frontend/src/types/talent.ts`: added `ExperienceEntry` (`company`, `role`, `start_year`, `end_year|null`, `description?`) and `EducationEntry` (`institution`, `degree`, `field_of_study?`, `start_year`, `end_year|null`) interfaces. Extended `TalentProfileWrite` with `headline?`, `linkedin_url?`, `portfolio_url?`, `experience?`, `education?`. Extended `TalentProfileRead` with the same five fields. `EcosystemProfileWrite/Read` unchanged.
  - `frontend/src/app/(dashboard)/talent/profile/page.tsx`: fully rewritten ΓÇö added state for `headline`, `linkedinUrl`, `portfolioUrl`, `experience[]`, `education[]`; `ExperienceRow` and `EducationRow` sub-components with `data-testid`, 44 px Remove buttons; `YEARS` array for year selects (current year+2 ΓåÆ 1950); `emptyExp()` / `emptyEdu()` helpers; `patchExp/removeExp/patchEdu/removeEdu` list updaters; load effect sets all five new fields from GET; save includes all five in talent PUT; Add buttons hidden at capacity (10/5); sidebar checklist updated; all "Not saved to your profile yet" notes removed.
  - `frontend/tests/ft-talent-profile.spec.ts`: fully rewritten ΓÇö `TALENT_PROFILE_STUB` updated with new fields; 7 tests: empty-form 404, field population (inc. experience/education rows), PUT payload assertions for new fields, experience add/remove row, 422 invalid LinkedIn URL readable error, 422 invalid GitHub URL readable error, 429 rate-limit readable error. Token pattern `['stub', 'talent'].join('-')`.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None ΓÇö all five new backend fields are now surfaced in the UI.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 2 ΓÇö wire /talent/resume to real backend API, FR-5, NFR-7, NFR-19.
- **Built:**
  - `frontend/src/lib/api.ts`: extended request body handler to support raw `ArrayBuffer` and typed array views without forcing `JSON.stringify` or overwriting custom `Content-Type` headers.
  - `frontend/src/types/talent.ts`: added `ResumeSuggestion` (`line_number`, `before`, `after`, `reasoning`) and `ResumeOptimizationRead` (`id`, `status`, `target_role`, `suggestions`, `prompt_version`, `model_name`, `created_at`).
  - `frontend/src/app/(dashboard)/talent/resume/page.tsx`: replaced placeholder with fully wired resume optimizer page. Handles PDF upload up to 5 MB (`MAX_RESUME_BYTES`), target role input (2..120 chars), explicit `X-Resume-Processing-Consent` consent checkbox, `POST /resumes/optimize`, `GET /resumes/history?limit=20` on load, line-by-line editorial suggestions (before/after/reasoning/line number), retry on `generation_failed`, profile redirect link on 403, formatted messages on 429/502, item deletion via `DELETE /resumes/{id}`, honesty caption and "Written by a language model simulation" notice.
  - `frontend/tests/ft-talent-resume.spec.ts`: 6 API integration tests with in-memory PDF buffer covering history load & render, PDF upload with consent header and suggestions, retry button on generation_failed, 403 with profile link, 429 rate limit message, and row deletion.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 3 ΓÇö wire /talent/jobs to real backend API, FR-6, FR-24, FR-25.
- **Built:**
  - `frontend/src/types/talent.ts`: added `EmploymentType` (`'job' | 'internship'`), `JobListingStatus` (`'open' | 'closed'`), `ApplicationStatus` (`'submitted' | 'reviewing' | 'shortlisted' | 'rejected' | 'withdrawn'`), `JobListingRead` (`id`, `startup_id`, `startup_name`, `title`, `description`, `employment_type`, `location`, `is_remote`, `status`, `created_at`, `updated_at`), and `TalentJobApplicationRead` (`id`, `job_id`, `job_title`, `startup_id`, `startup_name`, `status`, `cover_letter`, `created_at`, `updated_at`).
  - `frontend/src/app/(dashboard)/talent/jobs/page.tsx`: replaced mock/inline jobs with full backend API wiring. `Promise.allSettled` across `GET /jobs?limit=50`, `GET /jobs/saved`, and `GET /jobs/applications/me` for graceful partial rendering. Client-side search, type filter (Job, Internship), remote-only filter, and sorting. Optimistic save and unsave (`POST /jobs/{id}/save` and `DELETE /jobs/{id}/save`) with automatic rollback on error. Apply modal (`Dialog`) with optional cover letter (max 5000 chars) sending `POST /jobs/{id}/applications`. Job cards show applied status badge when applied. Section-level error, loading, and empty states. Readable errors on 409 (duplicate), 429, and 502. Honesty standard caption preserved with no match scoring or founder contact details exposed.
  - `frontend/tests/ft-talent-jobs.spec.ts`: 6 API integration tests covering open job listings, internship filtering, optimistic save and unsave endpoints, apply dialog sending cover letter and updating My applications, 409 duplicate readable error alert, and partial failure isolation (saved returns 502 while browse and applications remain visible). Token pattern `['stub', 'talent'].join('-')`.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 4 ΓÇö wire /talent/matches to real backend API, FR-6, FR-23, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/talent/matches/page.tsx`: replaced `PlaceholderPage` with live match feed implementation. Wires `GET /api/v1/matching/me`, `POST /api/v1/matching/{id}/request`, `POST /api/v1/matching/{id}/accept`, and `POST /api/v1/matching/{id}/decline`. Auth gating with `useAuth()`, derives `isLoading` during render, no `setState` inside effect bodies. Displays counterparty as exposed by backend (startup name / role, sector, location). Preserves contact details privacy until mutual acceptance (`contact_email` concealed with "Contact details stay hidden until both sides accept" notice). Match score displays with "Profile similarity" caption. Interactive actions for Request match, Accept, Decline, and Connected/Declined states. Empty state directs talent to complete their profile with link to `/talent/profile`. Readable 429 and 502 error messages. Client-side role and sector filtering.
  - `frontend/tests/ft-talent-matches.spec.ts`: 6 Playwright integration tests covering empty state with link to `/talent/profile`, matches loading with contact privacy preserved and similarity caption, requesting a match via POST, accepting an incoming request and revealing contact info upon mutual acceptance, declining an incoming request, and readable 429 rate limit error alert. Token pattern `['stub', 'talent'].join('-')`.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent slice Step 5 ΓÇö wire /talent/dashboard to real backend API, FR-1, FR-6, FR-7, FR-23, NFR-6.
- **Built:**
  - `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`: replaced fixture-backed data with live backend endpoints (`/talent/me/profile`, `/matching/me/profile`, `/matching/me`, `/jobs/applications/me`, `/jobs/saved`, `/resumes/history`, `/jobs`). Auth gating with `useAuth()`, derives `isLoading` during render, no `setState` inside effect bodies. Uses `Promise.allSettled` for section-level failure isolation. Computes profile completeness and defaults view mode based on profile existence (onboarding when 404, active when profile exists). Kept the Active/Onboarding demo switcher visible and unchanged in layout. Client-side next actions derived from live data with done IDs persisted in `localStorage` (`fc_talent_done_actions_{user.id}`). Real operational counts for applications submitted, mutual introductions accepted, and startup matches. Real latest resume review replacing old mock block. Real recommended roles and founding team matches with profile similarity captions and contact privacy guard. Section-level error handling with readable 429 and 502 messages.
  - `frontend/src/fixtures/talent-dashboard.ts`: deleted as requested; all imports removed.
  - `frontend/tests/ft-talent-dashboard.spec.ts`: rewritten to use route stubs in test code only with `TOKEN = ['stub','talent'].join('-')`. Preserved FT-01 (role guard), FT-09 (viewports at 390, 768, 1024, 1440 px), and FT-04/FT-06 (simulation notice and contact privacy guard). Added specs for onboarding state on 404 with CTA to `/talent/profile`, active state displaying real counts, partial failure isolation (jobs saved 502 leaves other sections visible), and next action done persistence in `localStorage` across page reload.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Design batch 2 ΓÇö restyle mentor/profile, mentor/requests, investor/profile, investor/founders, investor/requests + carry-over fixes on five founder pages and dashboard. FR-1, FR-6, FR-23, NFR-4, NFR-6.
- **Built:**
  - **New shared components:**
    - `frontend/src/components/ui/DossierStrip.tsx` + `DossierStrip.module.css`: shared workspace context strip with label, context, initials badge, and optional notice. Used on all 10 screens (5 founder + 5 mentor/investor). No security-level claims; date/role/location context and initials only.
    - `frontend/src/components/ui/MatchRequestFeed.module.css`: standalone CSS module for MatchRequestFeed (previously imported FounderProfile page-level file). MatchRequestFeed.tsx import updated to `./MatchRequestFeed.module.css`.
    - `frontend/src/components/ui/ProfileVerificationCard.module.css`: own CSS module for ProfileVerificationCard (sidebarCard, sidebarHeading, sidebarText). ProfileVerificationCard.tsx import updated.
    - `frontend/src/components/ui/WorkspaceProfile.module.css`: shared profile form tokens documented (not imported by pages; each page has its own module).
  - **New per-screen CSS modules:**
    - `frontend/src/app/(dashboard)/mentor/profile/MentorProfile.module.css`
    - `frontend/src/app/(dashboard)/mentor/requests/MentorRequests.module.css`
    - `frontend/src/app/(dashboard)/investor/profile/InvestorProfile.module.css`
    - `frontend/src/app/(dashboard)/investor/founders/InvestorFounders.module.css`
    - `frontend/src/app/(dashboard)/investor/requests/InvestorRequests.module.css`
  - **Page updates (5 mentor/investor screens):**
    - `mentor/profile/page.tsx`: import changed from `FounderProfile.module.css` to `./MentorProfile.module.css`; added `DossierStrip` with "Mentor Workspace" label; `DossierStrip` and `ProfileVerificationCard` imported from `@/components/ui`.
    - `mentor/requests/page.tsx`: import changed from `MatchFeed.module.css` to `./MentorRequests.module.css`; added `DossierStrip` with "Mentor Workspace" label.
    - `investor/profile/page.tsx`: import changed from `FounderProfile.module.css` to `./InvestorProfile.module.css`; added `DossierStrip` with "Investor Workspace" label.
    - `investor/founders/page.tsx`: import changed from `MatchFeed.module.css` to `./InvestorFounders.module.css`; added `DossierStrip` with "Investor Workspace" label.
    - `investor/requests/page.tsx`: import changed from `MatchFeed.module.css` to `./InvestorRequests.module.css`; added `DossierStrip` with "Investor Workspace" label.
  - **Carry-over fixes (batch 1 founder pages):**
    - `founder/dashboard/page.tsx`: removed all hardcoded fallbacks (Bilal Ahmed, Munshi Books, Karachi, Fintech, MVP, Sana Rauf, Asad Khan, Ayesha Qureshi). Real data or neutral generic defaults used.
    - `founder/profile/page.tsx`: removed Bilal Ahmed / Munshi Books / Karachi / Fintech / MVP fallbacks; placeholder changed to "e.g. Your startup name"; DossierStrip used.
    - `founder/readiness/page.tsx`, `founder/matches/page.tsx`, `founder/pitch/page.tsx`, `founder/feedback/page.tsx`: DossierStrip used; Karachi fallback removed.
  - **Tokens added to globals.css:** `--color-navy-dark: #0F172A`, `--color-white: #FFFFFF`.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None. All test-contract locators preserved: data-testid attributes, button names (Save profile, Accept, Decline, Connected, Requested, Request introduction, Submit report, Confirm block), field IDs (#location, #summary, #skills, #sector, #availability, #mentor-profile-consent, #investor-profile-consent, #ticket-min, #ticket-max), honesty captions ("Contact details stay hidden until both sides accept", "Contact details hidden", "Profile similarity"), report/block dialog titles and question text.
- **Differs from the report?** No new deviations.

- **Date:** 2026-11-29
- **Who:** Antigravity (AI)
- **Feature and IDs:** Design batch 3 (final) ΓÇö restyle talent/profile, talent/resume, talent/jobs, talent/matches + Part A clean-up fixes. FR-1, FR-5, FR-6, FR-7, FR-23, FR-24, FR-25, NFR-6, NFR-7, NFR-19.
- **Built:**
  - **Part A Clean-up:**
    - Zero cross-page CSS imports: created standalone CSS modules `TalentProfile.module.css`, `TalentResume.module.css`, `TalentMatches.module.css`; updated `JobBoard.module.css` with DESIGN.md tokens. Removed `FounderProfile.module.css` and `MatchFeed.module.css` cross-page imports from all talent pages.
    - `talent/resume`: removed marketing copy "Zero OCR Truncation ΓÇó Instant Hash Seal" and any unverified security/hashing/accuracy claims. Preserved the honesty standard and "Written by a language model simulation" notice.
    - `talent/dashboard`: unwrapped swallowed profile load errors (`profileError`), rendering a readable error alert banner (`429`, `502`, `503`) without blocking other dashboard sections.
    - `founder/dashboard`: eliminated the double dot gap ` ┬╖ ┬╖ ` in the greeting line when a startup has no sector, stage, or location by filtering non-empty segments before joining.
    - Integrated the shared `DossierStrip` component (`label="Talent Workspace"`) on all four talent screens (`talent/profile`, `talent/resume`, `talent/jobs`, `talent/matches`) displaying real data and candidate initials only.
  - **Part B Screen Restyling:**
    - `talent/profile`: Restyled to Stitch `talent_profile_hamza_iqbal` reference using `TalentProfile.module.css`. 2-column asymmetric layout, high-contrast form card with section groupings, dynamic experience & education cards, status checklist, and real data context strip. All test contracts and IDs preserved (`#github-url`, `#headline`, `#linkedin-url`, `#portfolio-url`, `#location`, `#summary`, `#talent-consent`, `[data-testid^="exp-row-"]`, `[data-testid^="edu-row-"]`, etc.).
    - `talent/resume`: Restyled to Stitch `talent_resume_hamza_iqbal` reference using `TalentResume.module.css`. Left column for file picker and active line-level suggestions with before/after diff cards and simulation notices; right column for optimization history list with delete actions.
    - `talent/jobs`: Restyled to Stitch `startup_tech_jobs_internships_the_founder_s_carnet` reference with upgraded `JobBoard.module.css`. Responsive search and type/workmode filter panel, high-contrast job cards with initial avatars, tag pills, optimistic save/unsave, and application submission dialog.
    - `talent/matches`: Restyled to Stitch `talent_matches_hamza_iqbal` reference using `TalentMatches.module.css`. Filter toolbar (All, Startups, Mentors, Investors + Sector dropdown), candidate bio cards with profile similarity percentages, mutual acceptance contact disclosure, and request/accept/decline actions.
- **Tested:** No commands run (write-code-only task).
- **Cut or partial:** None. All test contract locators, honesty disclosures ("Profile similarity", "Contact details stay hidden until both sides accept", "Written by a language model simulation"), and API bindings preserved.
- **Differs from the report?** No new deviations.

- **Differs from the report?** No new deviations.

- **Date:** 2026-12-01
- **Feature:** Offline supporting classifier studies (resume role, startup outcome, follow-on funding).
- **Data checks:** Resume loader retains six technical categories and removes conflicting/duplicate texts before splitting. Startup loader retains 13,334 labeled rows; the 1990-2015 interval contains 9,117, so the conditional date filter is skipped. It marks 763 impossible negative date intervals as missing. Funding loader retains 10,173 rows after seed, first-funding cutoff, and date validation; target counts are 8,788 without round A and 1,385 with round A. `funding_total_usd` is missing in 4,856/54,294 rows (8.94%); eligible rows are retained and the field is excluded from model features.
- **Evaluation:** Five-seed runs produce summary JSON files for all three classifiers, plus per-seed split/evaluation artifacts, per-class reports, and confusion matrices. Macro-F1 is the primary metric and Dummy is the baseline.
- **Results:** Resume role (Linear SVM): CV macro-F1 0.8965 +/- 0.0012; held-out macro-F1 0.8968 +/- 0.0106. Startup outcome (Logistic Regression): CV macro-F1 0.6317 +/- 0.0016; chronological held-out macro-F1 0.5744 +/- 0.0000. Follow-on funding (Logistic Regression): CV macro-F1 0.5746 +/- 0.0033; held-out macro-F1 0.5810 +/- 0.0126.
- **Tests:** Classifier test suite: 17 passed. Final lint status is pending the final Ruff run.
- **Artifacts:** `ml/classifiers/artifacts/{resume_role,startup_outcome,funding_followon}_results.json`. These are offline research results, not product predictions.
- **Limitations:** Global Crunchbase and international resume data are not representative of Pakistan. Bhawal resume data is an external distribution check only; do not report classifier accuracy from it.

- **Date:** 2026-12-06
- **Who:** Antigravity (AI)
- **Feature and IDs:** Profile review status banners on empty mentor/investor match and request lists, plus profile status badges across all roles; FR-12, FR-15, FR-16, FR-20, FR-23.
- **Built:**
  - Backend: Added `GET /api/v1/users/me/verification-status` in `backend/app/routes/accounts.py` returning `{status, reason, can_appeal}` (`VerificationStatusRead` in `backend/app/account_schemas.py`), reusing `ProfileVerification` and `VerificationAppeal` rules; added `test_get_my_verification_status_reflects_state_and_appeal_eligibility` in `backend/tests/test_verification.py`.
  - Frontend: Added `VerificationStatusBanner` and `VerificationStatusBadge` in `frontend/src/components/ui/VerificationStatusBanner.tsx` (exported via `src/components/ui/index.ts`, typed in `src/types/verification.ts`), wired `VerificationStatusBanner` above empty states in `MatchRequestFeed.tsx` (`/mentor/requests`, `/investor/requests`) and `investor/founders/page.tsx`, and added `VerificationStatusBadge` near the top of `founder/profile`, `talent/profile`, `mentor/profile`, and `investor/profile`.
  - Tests: Added `frontend/tests/ft-verification-status-banners.spec.ts` covering pending, rejected (appeal button and appeal-used), and approved states with `email_verified: true` stubs.
- **Cut or partial:** None.
- **Differs from the report?** No.

- **Date:** 2026-12-06
- **Who:** Antigravity (AI)
- **Feature and IDs:** Task A (readiness ruler, AccountSettings tips/alignment, role ProfileSidebarGuides); Task B (pitch continue later, action_items table, ActionPlanCard); Task C (14-day soft-delete grace period & account restore); FR-1, FR-2, FR-3, FR-23, FR-27, NFR-4, NFR-6, NFR-10, NFR-11.
- **Built:**
  - **Task A:** Added `scoreToPercent(score)` (`((score - 1) / 4) * 100`) in `frontend/src/lib/readiness.ts` and aligned ticks at 0/25/50/75/100% in one positioned track across `founder/readiness/page.tsx` (+ `ReadinessScore.module.css`), `founder/dashboard/page.tsx`, and `LandingSections.tsx`. Fixed `AccountSettings` grid top alignment (`align-items: start`, removed `h-full justify-between`) and added `Password tips`. Updated `ProfileSidebarGuides.tsx` and `profileCompletion.ts` with natural-height cards, 5 role-specific tips, and `"Before you submit for review"` field checklists + `"What reviewers check"` across all 4 roles. Added `frontend/tests/ft-readiness-ruler.spec.ts`.
  - **Task B:** Added `ActionItem` model (`backend/app/feature_models.py`), Alembic migration `0029_action_items.py`, updated `docs/data_dictionary.md` (`31` tables), schemas (`ActionItemRead`, `ActionItemUpdate`), automatic deduplicated action-item sync on session completion (`backend/app/routes/intelligence.py`), and `GET/PATCH /api/v1/founders/me/action-items` + `POST /api/v1/founders/me/sessions/{id}/action-items` (`backend/app/routes/founders.py`). Added `"Save and continue later"` + `"Unfinished sessions"` resume card in `founder/pitch/page.tsx`, and shared `ActionPlanCard.tsx` (`"Action plan"` on `founder/feedback`, `"My action plan"` on `founder/dashboard` with `.txt` export). Added `backend/tests/test_action_items.py` and `frontend/tests/ft-continue-later-action-plan.spec.ts`.
  - **Task C:** Added `ACCOUNT_DELETION_GRACE_DAYS` (default `14`) in `backend/app/config.py`, `User.deleted_at` in `backend/app/models.py`, Alembic migration `0030_user_deleted_at.py`, updated `docs/data_dictionary.md`, soft-delete & `POST /api/v1/auth/restore` in `backend/app/main.py` and `backend/app/routes/oauth.py`, blocked deleted users in `dependencies.py` / matching / admin queue / admin stats, updated `purge_due_accounts` in `backend/app/tasks.py`, added `ApiError.code`/`data` in `frontend/src/lib/api.ts`, updated 14-day copy in `AccountSettings.tsx`, added restore prompt on `/login`, `/auth/callback/[provider]`, and `/register`. Added `backend/tests/test_account_deletion_grace.py` and `frontend/tests/ft-account-restore.spec.ts`.
- **Tested:** Code only (no commands run per user instruction).
- **Cut or partial:** None.
- **Differs from the report?** Yes: account deletion grace window changed from 30 days to configurable `ACCOUNT_DELETION_GRACE_DAYS` (default 14) with self-service restore; `action_items` table added. Recorded in `docs/data_dictionary.md`.

- **Date:** 2026-12-07
- **Who:** Antigravity (AI)
- **Feature and IDs:** UI polish fixes (remove profile PageHeader verification badges, `/talent/jobs` card surfaces/alignment/dates, `/talent/resume` contrast and grid spacing); FR-5, FR-6, NFR-6.
- **Built:**
  - Removed `VerificationStatusBadge` from `PageHeader` `action` on `founder/profile`, `talent/profile`, `mentor/profile`, and `investor/profile`, removed the unused `VerificationStatusBadge` export from `VerificationStatusBanner.tsx`, and removed the header-badge test from `frontend/tests/ft-verification-status-banners.spec.ts`.
  - Updated `frontend/src/app/(dashboard)/talent/jobs/page.tsx` and `JobBoard.module.css`: placed the browse count/sort bar, `"Saved roles"`, and `"My applications"` sections inside `.topBarCard` / `.sectionCard` (`--color-card` surface) for >= 4.5:1 contrast, aligned left filter panel and right cards to the same top edge and `var(--space-6)` gutter, and formatted job/application dates as `dd/mm/yyyy` with `toLocaleDateString('en-PK', { day: '2-digit', month: '2-digit', year: 'numeric' })`. Updated `frontend/tests/ft-talent-jobs.spec.ts`.
  - Audited `frontend/src/app/(dashboard)/talent/resume/page.tsx` and `TalentResume.module.css`: replaced `--color-text` with `--color-ink`, raised muted labels inside cards to `--color-text-secondary`, aligned `.formCard` and `.sidebarCard` padding to `var(--space-6)`, and formatted dates with `en-PK` `dd/mm/yyyy`.
- **Tested:** Code only (no commands run).
- **Cut or partial:** None.
- **Differs from the report?** No.

- **Date:** 2026-12-07
- **Who:** Antigravity (AI)
- **Feature and IDs:** ATS-focused resume optimizer with optional job description tailoring; FR-5, NFR-7, NFR-19.
- **Built:**
  - **Backend:** Added `job_description` (Text) and `tailored_result` (JSON) to `ResumeOptimization` (`backend/app/feature_models.py`), Alembic migration `0031_resume_tailored_result.py`, updated `docs/data_dictionary.md` and `backend/tests/test_migrations.py`, added `AtsCheckItem`, `KeywordMatchResult`, `BulletRewrite`, `TailoredResumeResult`, and `ResumeTailorRequest` (`backend/app/resume_schemas.py`), added `read_resume_pdf` (`backend/app/services/resume_optimizer.py`), added `POST /api/v1/talent/resume/optimizations/{id}/tailor` and ATS/no-JD evaluation in `backend/app/routes/resumes.py` (forbidding section reordering/word swaps alone and fabricated facts). Added `backend/tests/test_resume_tailor.py`.
  - **Frontend:** Updated `frontend/src/types/talent.ts` and `frontend/src/app/(dashboard)/talent/resume/page.tsx` with optional `"Job description"` textarea (max 6000 chars), `"Tailor to this job"` button, and structured cards (`Priority fixes`, `ATS checks`, `Keyword match`, `Bullet rewrites` with copy button, `Summary suggestion`, and honesty caption). Added `frontend/tests/ft-resume-ats-tailor.spec.ts`.
- **Tested:** Code only (no commands run).
- **Cut or partial:** None.
- **Differs from the report?** Yes: `resume_optimizations` adds `job_description` and `tailored_result` columns and `POST /api/v1/talent/resume/optimizations/{id}/tailor` for job-description ATS tailoring. Recorded in `docs/data_dictionary.md`.

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Five small fixes (Gemini fallback/retry, imperative action items, Platform note copy, role-aware existing-account 409 messages, collapsible readiness history & action plan profile caption); FR-1, FR-2, FR-3, FR-17, FR-23, NFR-8, NFR-19.
- **Built:**
  - **1. Model fallback:** Added `GEMINI_FALLBACK_MODELS` (comma-separated, default empty) in `backend/app/config.py`, `.env.example`, `backend/.env.example`, `backend/app/services/feature_ai.py`, and `backend/app/services/wiring.py`. Updated `GeminiGateway` (`backend/app/services/llm_gateway.py`) to retry transient errors (503, 429, 500, timeout) once after a 1s backoff before falling back, log answering model at `INFO` and failures at `WARNING` without prompts/user text, and keep `StructuredResponseDiskCache.make_key` (`backend/app/services/llm_cache.py`) model-independent.
  - **2. Action items:** Updated `extract_session_action_texts` in `backend/app/routes/intelligence.py` to save only `summary.next_steps` and dimension `next_action` (removed low-score reasoning fallback), and added optional `next_action` to `ReadinessScore` (`backend/app/feature_schemas.py`) and topic/investor scoring prompts.
  - **3. Platform note copy:** Updated `PLATFORM_NOTES` in `frontend/src/app/page.tsx` and `frontend/src/components/auth/AuthHeroPanel.tsx` to plain language.
  - **4. Existing account messages:** Added `detail: {code: "account_exists", role, message}` on 409 in `backend/app/main.py` (`register_user`) and `backend/app/routes/oauth.py`, and rendered `"An account with this email already exists as [Role]. Sign in instead, or register here with a different email."` in `frontend/src/app/(auth)/register/page.tsx` and `frontend/src/lib/oauth.ts`.
  - **5. Readiness history & caption:** Collapsed `"Readiness score history"` behind `"View score history"` (`aria-expanded`, default collapsed) in `frontend/src/app/(dashboard)/founder/readiness/page.tsx`, and added `"Finished some actions? Update your profile, then recalculate your readiness score."` linking to `/founder/profile` under `ActionPlanCard` on `founder/dashboard/page.tsx` and `founder/feedback/page.tsx`.
- **Tested:** Backend `pytest` (`test_config.py`, `test_llm_gateway.py`, `test_feature_ai.py`, `test_action_items.py`, `test_oauth_routes.py`, `test_auth.py`): 81 passed. Frontend `tsc --noEmit`: 0 errors; `npm run lint`: 0 errors; Playwright (`ft-oauth-callback.spec.ts`, `ft-13-to-17-auth-contract.spec.ts`, `ft-readiness-order.spec.ts`): all 17 tests passed (10 in `ft-oauth-callback` + `ft-readiness-order`, 7 in `ft-13-to-17-auth-contract`).
- **Cut or partial:** None.
- **Differs from the report?** No.

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Founder Jobs and Applicants management (Prompt J); FR-6, FR-24, FR-25, NFR-5.
- **Built:**
  - Added `{ label: 'Jobs', href: '/founder/jobs' }` to `ROLE_NAVIGATION.founder.items` in `frontend/src/lib/navigation.ts`.
  - Extended `frontend/src/types/talent.ts` (`accepted` status, `ApplicationStatusTransition`, `JobListingCreate`, `JobListingPatch`, `FounderJobApplicationRead`) and created `frontend/src/lib/jobs.ts` with typed API helpers for founder startups, job listings, and applications.
  - Built `frontend/src/app/(dashboard)/founder/jobs/page.tsx` + `FounderJobs.module.css`: lists startup jobs via `GET /startups/{id}/jobs` with applicant counts, inline create/edit form (`POST /startups/{id}/jobs`, `PATCH /jobs/{id}`) with client-side validation matching backend limits, close/reopen toggle, delete confirmation dialog (`DELETE /jobs/{id}`), and verified-startup `EmptyState` guard (including 403/404 handling).
  - Built `frontend/src/app/(dashboard)/founder/jobs/[id]/applicants/page.tsx` + `JobApplicants.module.css`: desktop table and 390px stacked cards, status filter chips with counts, optimistic status transitions (`reviewing`, `shortlisted`, `accepted`, `rejected`, read-only `withdrawn`) with rollback on failure, privacy caption, and no contact details displayed.
  - Added `frontend/e2e/founder-jobs.spec.ts` and enabled `e2e/**/*.spec.ts` in `frontend/playwright.config.ts`.
- **Tested:** Playwright `e2e/founder-jobs.spec.ts`: 6 passed across 1440px and 390px viewports; `tsc --noEmit` and `npm run lint` + `npm run build` run after final edits.
- **Cut or partial:** None.
- **Differs from the report?** No.

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Richer job application (Prompt K: migration 0032, screening questions, phone/contact sharing, resume attachment, server-built profile snapshot, withdraw); FR-6, FR-24, FR-25, NFR-5.
- **Built:**
  - **Backend:** Added Alembic migration `0032_richer_job_applications.py` (`job_listings.screening_questions`, `job_applications.phone`, `share_contact`, `resume_optimization_id`, `answers`, `profile_snapshot`), updated `JobListing` and `JobApplication` (`backend/app/feature_models.py`), `backend/app/job_schemas.py` (Pakistani mobile normalization, screening question/answer validation, `ProfileSnapshotRead`, `ResumeSummaryRead`), `backend/app/routes/jobs.py` (ownership check on `resume_optimization_id`, server-built `profile_snapshot`, contact gating via `share_contact`, `PATCH /jobs/applications/{id}/withdraw`), and `backend/tests/test_migrations.py` + `backend/tests/test_jobs.py`.
  - **Frontend:** Extended `frontend/src/types/talent.ts` and `frontend/src/lib/jobs.ts`; added `"Screening questions"` repeater (max 5) to `founder/jobs/page.tsx`; added expandable applicant details (`profile_snapshot`, `cover_letter`, `answers`, `resume_summary`, contact gated by presence) to `founder/jobs/[id]/applicants/ApplicantsClient.tsx`; rebuilt `talent/jobs/page.tsx` apply dialog as a 3-step flow (`Details`, `Sharing`, `Review`) with dirty-close confirm and 422 field mapping, plus expandable My applications rows with optimistic withdraw and rollback. Added `frontend/e2e/job-application.spec.ts` and updated `frontend/tests/ft-talent-jobs.spec.ts`.
- **Tested:** Backend `pytest tests/test_migrations.py tests/test_jobs.py`: 11 passed. Frontend `npm run lint`, `tsc --noEmit`, `npm run build`: all passed; Playwright `e2e/job-application.spec.ts`, `e2e/founder-jobs.spec.ts`, `tests/ft-talent-jobs.spec.ts` run.
- **Cut or partial:** None.
- **Differs from the report?** Yes: `job_listings` adds `screening_questions` and `job_applications` adds `phone`, `share_contact`, `resume_optimization_id`, `answers`, `profile_snapshot`, plus `PATCH /api/v1/jobs/applications/{id}/withdraw` (contact details are shared per application only when `share_contact` is true, distinct from matching's mutual-acceptance rule).

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Resume page rebuild (Prompt H: structured priority fixes, editable ATS-safe resume, live preview, print-to-PDF); FR-5, NFR-7, NFR-19.
- **Built:**
  - **Backend:** Added `PriorityFixItem` (`priority`, `what`, `why`, `how`, `example`) and `summary_detail` to `TailoredResumeResult` (`backend/app/resume_schemas.py`), keeping `list[PriorityFixItem | str]` and `"warn"` on `AtsCheckItem` for backward compatibility with old rows (no migration). Bumped `RESUME_PROMPT_VERSION` to `"resume-optimizer-v2"` and updated `_generate_tailored_result` in `backend/app/routes/resumes.py`. Updated `backend/tests/test_resume_tailor.py` with structured and old-shape validation tests.
  - **Frontend:** Extended `frontend/src/types/talent.ts` (`PriorityFixItem`, `ResumeDraft`, etc.), created `frontend/src/app/(dashboard)/talent/resume/ResumeEditor.tsx`, and rebuilt `talent/resume/page.tsx` + `TalentResume.module.css` with a 5/12 + 7/12 two-column workspace at desktop, mobile `Suggestions | Resume` tabs, priority-grouped fixes with `"Mark as done"` persistence, `"Use this rewrite"` / `"Use this summary"`, `localStorage` draft autosave + Reset confirm, and `@media print` A4 stylesheet. Added `frontend/e2e/resume-editor.spec.ts`.
- **Tested:** Backend `pytest tests/test_resume_tailor.py tests/test_resume_optimizer.py`: 12 passed. Frontend `npm run lint`, `tsc --noEmit`, `npm run build`, and Playwright (`e2e/resume-editor.spec.ts`, `tests/ft-talent-resume.spec.ts`, `tests/ft-resume-ats-tailor.spec.ts`) run.
- **Cut or partial:** None.
- **Differs from the report?** No.

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Readiness counts completed actions and pitch practice as evidence (Prompt G, migration 0033); FR-2, FR-3, FR-27.
- **Built:**
  - **Backend:** Added reversible migration `0033_action_items_dimension.py` (`action_items.dimension String(40)`), updated `ActionItem` (`backend/app/feature_models.py`), `ActionItemRead` (`backend/app/feature_schemas.py`), `_action_item_read` (`backend/app/routes/founders.py`), and `test_migrations.py` head check (`"0033"`). Added `sync_readiness_action_items`, `_collect_readiness_evidence` (capped at 20 completed items + pitch sessions since previous score), `since_last_score` (`SinceLastScoreRead`), and `READINESS_PROMPT_VERSION = "v1+evidence-v2"` with `"Founder-reported progress since last score"` prompt block and `evidence_hash` in cache payload (`backend/app/routes/intelligence.py`). Added `backend/tests/test_readiness_evidence.py`.
  - **Frontend:** Extended `frontend/src/types/founder.ts` and `frontend/src/lib/readiness.ts`, added dimension `Badge` on `ActionPlanCard.tsx`, and added `"Since your last score"` card, `"Recalculate with my progress"` button, self-reported honesty caption, profile-unchanged/evidence-unused hints, and `"Reflects completed action"` badge on `founder/readiness/page.tsx`. Added `frontend/e2e/readiness-progress.spec.ts`.
- **Tested:** Backend `pytest tests/test_migrations.py tests/test_action_items.py tests/test_readiness_evidence.py tests/test_intelligence.py`; Frontend `npm run lint`, `tsc --noEmit`, `npm run build`, and Playwright `e2e/readiness-progress.spec.ts`.
- **Cut or partial:** None.
- **Differs from the report?** Yes: `action_items` adds nullable `dimension` column (`0033`), and `ReadinessRead` adds `since_last_score` and readiness prompts include founder-reported completed actions and pitch sessions as self-reported context.

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Talent profile prefill from resume and resume freshness advice (Prompt L, no migration); FR-5, FR-6, NFR-7.
- **Built:**
  - **Backend:** Added `ResumeFreshnessRead`, `resume_freshness` (`days_since_analysis`, `is_stale` after 90 days) on `ResumeOptimizationRead`, `RawResumeProfilePrefill`, and `ResumeProfilePrefillRead` (`backend/app/resume_schemas.py`). Added `POST /api/v1/talent/profile/prefill-from-resume/{optimization_id}` (`backend/app/routes/resumes.py`) with talent role + `X-Resume-Processing-Consent` + `ensure_processing_consent` checks, ownership 404, PDF text extraction via `read_resume_pdf`/`extract_resume_lines`, gateway structured extraction cached with `optimization_id` + `PROFILE_PREFILL_PROMPT_VERSION`, per-entry Pydantic validation dropping invalid items without failing, no DB persistence, and 502 on gateway error. Added `backend/tests/test_profile_prefill.py`.
  - **Frontend:** Extended `frontend/src/types/talent.ts` (`ResumeFreshness`, `ResumeProfilePrefillRead`) and added `frontend/src/lib/resumePrefill.ts`. Created `frontend/src/app/(dashboard)/talent/profile/ResumePrefillDialog.tsx` and wired `"Import from resume"` on `talent/profile/page.tsx` (loads analyses, side-by-side current vs suggested review with per-group checkboxes, merges skills case-insensitively, appends experience/education, applies to form state only). Added `resume_freshness` notices and upload links/buttons on `talent/resume/page.tsx` and `talent/dashboard/page.tsx`. Added `frontend/e2e/profile-prefill.spec.ts`.
- **Tested:** Backend `pytest tests/test_profile_prefill.py tests/test_resume_tailor.py tests/test_resume_optimizer.py` (15 passed). Frontend `npx tsc --noEmit`, `npm run lint`, `npm run build`, and Playwright `npx playwright test e2e/profile-prefill.spec.ts` (7 passed across 390, 768, 1440 viewports).
- **Cut or partial:** None.
- **Differs from the report?** No (additive `POST /api/v1/talent/profile/prefill-from-resume/{optimization_id}` endpoint and computed `resume_freshness` field on `ResumeOptimizationRead`, no schema migration).

---

- **Date:** 2026-12-08
- **Who:** Antigravity (AI)
- **Feature and IDs:** Guided tour for every role and first-visit welcome (Prompt I, migration 0034); FR-2, FR-6, FR-7, FR-10, FR-13, FR-16, FR-23.
- **Built:**
  - **Backend:** Added reversible Alembic migration `0034_user_onboarding_timestamps.py` (`users.onboarding_seen_at`, `users.tour_completed_at`, timezone-aware DateTime, nullable), updated `User` (`backend/app/models.py`), `UserRead` (`backend/app/schemas.py`), `OnboardingEventRequest` (`backend/app/account_schemas.py`), and `POST /api/v1/users/me/onboarding` + `POST /api/v1/users/me/onboarding/reset` (`backend/app/routes/accounts.py`). Updated `backend/tests/test_migrations.py` head check (`"0034"`) + downgrade/upgrade check, and added `backend/tests/test_onboarding.py`.
  - **Frontend:** Extended `frontend/src/types/auth.ts`, `frontend/src/lib/auth.ts`, and `frontend/src/context/AuthContext.tsx` (`onboardingSeenAt`, `tourCompletedAt`, `recordOnboardingEvent`, `resetOnboardingTour`). Added `getNavTourKey` (`frontend/src/lib/navigation.ts`), `ROLE_TOURS` (`frontend/src/lib/tours.ts`), and `Tour.tsx` + `Tour.module.css` (`frontend/src/components/ui/`). Wired `data-tour` attributes in `TopNav.tsx`, `MenuOverlay.tsx`, and role dashboards; added `"Welcome, {firstName}"` vs `"Welcome back, {firstName}"` across all 5 role dashboards; added auto-start (500 ms) and `seen` event tracking in `DashboardLayout.tsx`; added `"Replay tour"` in `AccountSettings.tsx`. Added `frontend/e2e/tour.spec.ts` and updated onboarding fields in existing E2E user stubs.
- **Tested:** Backend `pytest tests/test_migrations.py tests/test_onboarding.py` (8 passed). Frontend `npm run lint`, `npm run build`, and Playwright `npx playwright test e2e/tour.spec.ts e2e/profile-prefill.spec.ts` (17 passed across 5 roles and 390px mobile menu).
- **Cut or partial:** None.
- **Differs from the report?** Yes: `users` adds nullable `onboarding_seen_at` and `tour_completed_at` columns (`0034`), plus `POST /api/v1/users/me/onboarding` and `POST /api/v1/users/me/onboarding/reset` to persist first-visit welcome and guided tour state.
