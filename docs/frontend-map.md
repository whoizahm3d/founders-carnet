# Frontend Map

Generated 2026-11-15. Updated 2026-11-16. Source of truth for routes, components, tokens, and decisions.

---

## Routes and Page Sources

| Route | File |
|---|---|
| `/` | `src/app/(public)/page.tsx` |
| `/login` | `src/app/(auth)/login/page.tsx` |
| `/register` | `src/app/(auth)/register/page.tsx` |
| `/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` — password reset request form with `ForgotPassword.module.css` and `SlideSubmit`, redirects to `/reset-password?email=...` on 202, 422/429/503 alerts, signed-in redirect |
| `/reset-password` | `src/app/(auth)/reset-password/page.tsx` — 6-digit code reset (`?email=...`) and token link reset (`?token=...`) wrapped in `<Suspense>`, `SlideSubmit`, `PasswordStrength`, 60s resend cooldown, `ResetPassword.module.css` |
| `/verify-email` | `src/app/(auth)/verify-email/page.tsx` — 6-digit code entry (`SlideSubmit`, 60s resend cooldown, 503 Try again) and link-based verification wrapped in `<Suspense>`, routes email/password users to `/login` and OAuth users to role dashboard |
| `/auth/callback/[provider]` | `src/app/auth/callback/[provider]/page.tsx` — public OAuth callback for `google`, `github`, and `linkedin` wrapped in `<Suspense>`, validates state, exchanges code with `X-OAuth-State`, redirects unverified users to `/verify-email` and verified users to role dashboard |
| `/privacy` | `src/app/(public)/privacy/page.tsx` |
| `/terms` | `src/app/(public)/terms/page.tsx` |
| `/founder/dashboard` | `src/app/(dashboard)/founder/dashboard/page.tsx` |
| `/founder/profile` | `src/app/(dashboard)/founder/profile/page.tsx` — restyled to Stitch `founder_profile_bilal_ahmed` reference; hero identity deck, 2-column layout, verification status checklist, enterprise summary card; retains all form field locators; includes `team_size` (1 to 200), `is_registered` ("Registered with SECP or NTN"), optional `offered_salary_min`/`offered_salary_max`, and `work_mode` (`onsite`/`hybrid`/`remote`) |
| `/founder/readiness` | `src/app/(dashboard)/founder/readiness/page.tsx` — restyled to Stitch `readiness_score_founder_workspace` reference; hero ink monolith card with oversized score numeral and 1-5 ruler gauge, `Card` `guide` variant ("How to read your readiness guide"), 7-vector ledger list, projector-sized typography, inline Try again error handling |
| `/founder/pitch` | `src/app/(dashboard)/founder/pitch/page.tsx` — collapsible instructions card, styled `Select` persona/startup controls (including Startup advisor), auto-growing textarea (Shift+Enter newline, Enter send), starter chips, persona chat bubbles with typing indicator, `Question X of Y` counter, confirm-to-complete flow, calm inline Try again errors |
| `/founder/feedback` | `src/app/(dashboard)/founder/feedback/page.tsx` — restyled to Stitch `session_feedback_founder_workspace_1`/`_2` references; dossier context strip, simulation notice, rubric scores with progress bars, question list, transcript toggle, session history |
| `/founder/matches` | `src/app/(dashboard)/founder/matches/page.tsx` — restyled to Stitch `matches_founder_workspace` reference; dossier context strip, filter bar with role pills and sector dropdown, match cards with similarity score pills and contact disclosure protection |
| `/founder/jobs` | `src/app/(dashboard)/founder/jobs/page.tsx` — founder job and internship listings (`FounderJobs.module.css`), create/edit form with backend-aligned validation, close/reopen, delete confirmation dialog, unverified startup empty state |
| `/founder/jobs/[id]/applicants` | `src/app/(dashboard)/founder/jobs/[id]/applicants/page.tsx` — applicant list (`JobApplicants.module.css`), desktop table + 390px stacked cards, status filter chips with counts, optimistic status transitions with rollback, no contact details shown |
| `/talent/dashboard` | `src/app/(dashboard)/talent/dashboard/page.tsx` — wired; unswallowed `profileError` alert with 429/502/503 readable messages; shows `resume_freshness` note with upload link when an analysis exists |
| `/talent/profile` | `src/app/(dashboard)/talent/profile/page.tsx` — restyled to Stitch `talent_profile_hamza_iqbal` reference; `TalentProfile.module.css`, DossierStrip, 2-column layout, dynamic experience & education rows, `ResumePrefillDialog.tsx` ("Import from resume" into draft state), optional `expected_salary_min`/`expected_salary_max`, `preferred_work_mode`, and `employment_type`, all field locators preserved |
| `/talent/resume` | `src/app/(dashboard)/talent/resume/page.tsx` — restyled to Stitch `talent_resume_hamza_iqbal` reference; `TalentResume.module.css`, DossierStrip, PDF uploader, `resume_freshness` note, optional Job description input (`Tailor to this job`), ATS cards (`Priority fixes`, `ATS checks`, `Keyword match`, `Bullet rewrites` with copy, `Summary suggestion`), simulation & honesty notices |
| `/talent/jobs` | `src/app/(dashboard)/talent/jobs/page.tsx` — restyled to Stitch `startup_tech_jobs_internships_the_founder_s_carnet` reference; upgraded `JobBoard.module.css`, DossierStrip, search & filter controls, optimistic save/unsave, application dialog |
| `/talent/matches` | `src/app/(dashboard)/talent/matches/page.tsx` — restyled to Stitch `talent_matches_hamza_iqbal` reference; `TalentMatches.module.css`, DossierStrip, role/sector filter bar, profile similarity scores, contact privacy guard |
| `/talent/*` | `src/app/(dashboard)/talent/` (dashboard, profile, resume, jobs, matches wired and restyled — talent slice complete) |
| `/mentor/dashboard` | `src/app/(dashboard)/mentor/dashboard/page.tsx` |
| `/mentor/profile` | `src/app/(dashboard)/mentor/profile/page.tsx` — restyled to Stitch `mentor_profile_asad_khan` reference; `MentorProfile.module.css`, DossierStrip, 2-column layout, SECP verification card, stage checkboxes, all field locators preserved |
| `/mentor/requests` | `src/app/(dashboard)/mentor/requests/page.tsx` — restyled to Stitch `mentor_requests_asad_khan` reference; `MentorRequests.module.css`, DossierStrip, shared `MatchRequestFeed` with report/block and privacy notice |
| `/mentor/*` | `src/app/(dashboard)/mentor/` (profile + requests restyled & wired; sessions, startups, feedback are placeholder) |
| `/investor/dashboard` | `src/app/(dashboard)/investor/dashboard/page.tsx` |
| `/investor/profile` | `src/app/(dashboard)/investor/profile/page.tsx` — restyled to Stitch `investor_profile_sana_rauf_1` reference; `InvestorProfile.module.css`, DossierStrip, PKR ticket sizes, accreditation card, all field locators preserved |
| `/investor/requests` | `src/app/(dashboard)/investor/requests/page.tsx` — restyled to Stitch `investor_requests_sana_rauf` reference; `InvestorRequests.module.css`, DossierStrip, shared `MatchRequestFeed` |
| `/investor/founders` | `src/app/(dashboard)/investor/founders/page.tsx` — restyled to Stitch `founders_the_founder_s_carnet` reference; `InvestorFounders.module.css`, DossierStrip, sector/stage dropdowns with test-contract IDs, similarity score pills |
| `/investor/*` | `src/app/(dashboard)/investor/` (profile + requests + founders wired; pipeline is placeholder) |
| `/admin/*` | `src/app/(dashboard)/admin/` (dashboard, users, analytics) |
| `/<role>/settings` | `src/app/(dashboard)/{founder,talent,mentor,investor,admin}/settings/page.tsx` — shared `AccountSettings` (`src/components/account/AccountSettings.tsx` + `AccountSettings.module.css`) for profile name (`PATCH /users/me`), verification resend, password change (`POST /auth/change-password`), and account deletion request (`POST /users/me/deletion-request`), reached via `TopNav` / `MenuOverlay` avatar link |

---

## UI Components (`src/components/ui/`)

- **Button** `Button.tsx`: variants: `primary` `secondary` `ghost`; sizes: `sm` `md` `lg`; props: `onDark` `hasBadge` `loading` `leftIcon` `rightIcon`; absolute badge slides from left to right end on hover or focus; symmetric padding keeps label centered
- **Input** `Input.tsx`: props: `label` `hint` `error` `leftIcon` `rightIcon`
- **Textarea** `Input.tsx`: props: `label` `hint` `error`
- **Select** `Input.tsx`: props: `label` `hint` `error` `placeholder` `options`
- **Badge** `Badge.tsx`: variants: `default` `accent` `success` `warning` `error` `dark` `outlined`; props: `icon`
- **Card** `Card.tsx`: variants: `white` `ink` `glass` `guide`; padding: `default` `featured` `compact` `flush`; props: `hoverable`
- **StatCard** `StatCard.tsx`: variants: `ink` `white`; props: `label` `value` `subtext` `badge`
- **MatchCard** `MatchCard.tsx`: props: `id` `name` `role` `matchScore` `tags` `explanation` `onConnect` `onDismiss` `actionLabel`
- **ProgressBar** `ProgressBar.tsx`: props: `value` (0-100) `label` `className`
- **EmptyState** `EmptyState.tsx`: props: `title` `description` `action`
- **Dialog** `Dialog.tsx`: props: `open` `onOpenChange` `title` `description` `children`
- **Drawer** `Drawer.tsx`: props: `open` `onOpenChange` `title` `subtitle` `side` (`right`|`left`)
- **Tabs** `Tabs.tsx`: props: `items` (`{id, label, count}[]`) `activeId` `onChange`
- **Spinner** `Spinner.tsx`: variants: `default` `white`; sizes: `small` `medium` `large`
- **ConsentBox** `ConsentBox.tsx`: props: `checked` `onChange` `label` `error` `disabled`
- **DossierStrip** `DossierStrip.tsx`: props: `label` `context` `noticeLabel` `noticeText` `initials` `className`; shared context strip for workspace headers
- **SlideSubmit** `SlideSubmit.tsx`: pointer-drag slide-to-submit pill for `/login` and `/register` with 44px arrow handle, 90% submit threshold, keyboard Enter/Space support, and plain-click hint
- **FormMessage** `FormMessage.tsx`: variants `success` `error` `info`; 2px left-ruled plain text status/alert banner
- **PasswordStrength** `PasswordStrength.tsx`: three-level (`Weak`, `Good`, `Strong`) segment and label indicator used on `/register`, `/reset-password`, and `AccountSettings`
- **ProfileCompletionCard** `ProfileCompletionCard.tsx`: shared role dashboard card using `ProgressBar` and `Button` with loading, empty, and error states, linked to each role's profile/settings page
- **MatchRequestFeed** `MatchRequestFeed.tsx`: props: `variant` `matches` `fetchError` `actionError` `successMessage` `actionLoadingId` `onRequest` `onAccept` `onDecline` `onBlock`; shared requests feed with report/block modals and contact protection notices
- **ProfileVerificationCard** `ProfileVerificationCard.tsx`: props: `title` `verification` `verificationError` `onVerificationChange` `className`; SECP and accreditation verification card with status badges and appeal flow
- **ActionPlanCard** `ActionPlanCard.tsx`: renders `"Action plan"` (session-filtered on `/founder/feedback`) and `"My action plan"` (grouped by session on `/founder/dashboard`) with checkboxes, dates, progress count, `"Completion is self-reported."` caption, and client-side `.txt` download
- **VerificationStatusBanner** `VerificationStatusBanner.tsx`: fetches `/users/me/verification-status`; renders inline pending/rejected+appeal banners above empty states on `/investor/founders`, `/investor/requests`, and `/mentor/requests`
- **Tour** `Tour.tsx` + `Tour.module.css`: accessible spotlight guided tour (`role="dialog"`, `box-shadow` cut-out, Escape/Tab focus trap, `prefers-reduced-motion`, 44px controls, mobile `MenuOverlay` integration)
- **Logo** `Logo.tsx`: props: `size` `inverted` `showWordmark` `href`
- **Icons** `icons/index.tsx`: ArrowRight, ArrowLeft, ArrowUpRight, Check, Close, ChevronDown, ChevronUp, ChevronRight, Clock, User, LogOut, Menu, Search, Filter, AlertCircle, Info, Lock, Eye, EyeOff, LinkedIn, Google, GitHub, Document

---

## Layout Components (`src/components/layout/`)

- **PublicNav** `PublicNav.tsx`: top bar for public routes; logo + anchor links + CTA
- **PublicFooter** `PublicFooter.tsx`: variants: `default` (full ink band) `compact` (used on auth screens); logo, copyright, Privacy / Terms / Contact links
- **LegalPageNav** `LegalPageNav.tsx`: back link + section anchor list for `/privacy` and `/terms`
- **AuthLayout** `src/app/(auth)/layout.tsx`: splits viewport: hero panel left, form card right
- **AuthHeroPanel** `src/components/auth/AuthHeroPanel.tsx`: gradient artwork panel rendered inside AuthLayout
- **PageHeader / FormattedHeading** `PageHeader.tsx`: props: `text` `italicWordsCount` `onGradient`
- **TopNav** `TopNav.tsx`: dashboard top bar; props: `user` `onLogout`; renders ROLE_NAVIGATION items + mobile menu trigger + Karachi time. Nav pills hidden below `xl` (1280 px), mobile hamburger shown below `xl`. Each nav pill and the date pill carry `whitespace-nowrap` to prevent wrapping at any supported viewport.
- **MenuOverlay** `MenuOverlay.tsx`: full-screen mobile menu; props: `isOpen` `onClose` `items` `user` `onLogout`
- **DashboardLayout** `DashboardLayout.tsx`: wraps all role routes; reads `useAuth`, guards unauthenticated users to `/login`, hard-gates unverified users (except `admin`) to `/verify-email` with no dashboard content rendered, guards cross-role routes, renders TopNav + PublicFooter compact variant
- **Sidebar** `Sidebar.tsx`: present but unused in current routing; kept for reference
- **Footer** `Footer.tsx`: reuses PublicFooter compact variant with inverted logo, text-white/70, 48px touch targets and focus-visible rings across all dashboard screens

---

## Landing Components (`src/components/landing/`)

- **ProductPreview** `ProductPreview.tsx`: Section 6 Product preview with five role switcher tabs (Founders, Talent, Mentors, Investors, Admin; default Founders). Accessible `role="tablist"` / `role="tab"` / `role="tabpanel"` markup, roving `tabIndex`, arrow key and Home/End keyboard navigation, 44px mobile touch targets, 2px focus ring, and `Screens show sample data.` disclosure caption under the glass frame.
- **LandingSections** `LandingSections.tsx`: Server component exporting `ReadinessRubricExplainer`, `SampleMatchSection` (reusing `MatchCard` with `badgeLabel="Sample"`), `VerificationTimeline` (5-step `<ol>`), and `WhatThisIsNotStrip` for `/`.

---

## Auth, Nav and Fixtures

- **`src/lib/api.ts`**: type-safe `apiFetch` wrapper injecting Bearer token, handling FastAPI error details (400, 401, 403, 409, 422, 429), and dispatching session expiry events on 401
- **`src/lib/auth.ts`**: `loginApi` (POST `/auth/login` + GET `/users/me`), `registerApi` (POST `/auth/register/{role}` + `loginApi`), `logoutApi` (POST `/auth/logout`), `authStorage` (supporting `localStorage` when Remember me is checked and `sessionStorage` when unchecked). Mock mode, mock banners, and artificial delays completely removed; role is resolved strictly from `/users/me`
- **`src/lib/profileCompletion.ts`**: `computeProfileCompletion` returning `{ percent, missing }` per role without `any`
- **`src/lib/readiness.ts`**: `sortReadinessChronologically` and `computeReadinessAverage` for chronological readiness history rendering
- **`src/lib/validation.ts`**: `validatePersonName` rejecting digits and enforcing Unicode letters, spaces, hyphen, apostrophe, and dot (2 to 100 chars)
- **`src/lib/resumePrefill.ts`**: `fetchTalentResumeHistory`, `prefillProfileFromResume`, `mergeSkillsText` (case-insensitive deduplicated merge), and `formatResumeFreshnessMessage`
- **`src/lib/navigation.ts`**: `ROLE_NAVIGATION: Record<UserRole, {label, items}>` keyed by `founder` `talent` `mentor` `investor` `admin`; `NavItem: {label, href, icon?}`; `getNavTourKey(href)`
- **`src/lib/tours.ts`**: `TourStep` and `ROLE_TOURS` per-role guided tour steps
- **`src/context/AuthContext.tsx`**: `AuthProvider`, `AuthContext`, `useAuth`. Performs session verification against `/users/me` on initial load (clears session on explicit 401, retains session across transient network errors), and synchronizes route guards during verification
- **`/founder/dashboard`**: Wired directly to FastAPI backend (`/founders/me/startups`, `/startups/{id}/readiness`, `/matching/startups/{id}`, `/pitch/history`, `/verification-request`). Section failure isolation, client-side dynamic next actions with `localStorage` completion persistence (`fc_done_actions_{id}`), real composite readiness score, and honesty captions. `src/fixtures/founder-dashboard.ts` deleted.
- **`/talent/dashboard`**: Wired directly to FastAPI backend (`/talent/me/profile`, `/matching/me/profile`, `/matching/me`, `/jobs/applications/me`, `/jobs/saved`, `/resumes/history`, `/jobs`). Section failure isolation, client-side dynamic next actions with `localStorage` completion persistence (`fc_talent_done_actions_{id}`), real operational counts, real resume analysis, and honesty captions. `src/fixtures/talent-dashboard.ts` deleted.
- **`src/fixtures/admin-dashboard.ts`**: `INITIAL_ADMIN_DASHBOARD_DATA` for `/admin/dashboard` (Maryam Siddiqui profile, Karachi, operational counts derived from fixtures: escalated profiles, active appeals, decided today; Munshi Books / Bilal Ahmed and Chenab Pay / Daniyal Shah escalation cards; Nida Farooq talent appeal card; recent determinations audit list; zero contact details).

---

## Public Landing Page (`/`)

**File:** `frontend/src/app/page.tsx`

**Static Assets (`frontend/public/previews/`):**
Desktop dashboard captures (1440px wide) used by `ProductPreview.tsx`:
- `founder_dashboard_1440.png` (loaded with priority)
- `talent_dashboard_1440.png` (lazy loaded)
- `mentor_dashboard_1440.png` (lazy loaded)
- `investor_dashboard_1440.png` (lazy loaded)
- `admin_dashboard_1440.png` (lazy loaded)

**Sections in order:**
1. Glass pill nav (`#top`): logo, anchor links, Karachi time, Sign in, Create account. Mobile menu trigger.
2. Hero (`#hero`): headline with Instrument Serif italic, subline, CTA buttons, floating glass note cards.
3. What it is (`#what-it-is`): core problem, platform role, exclusions statement.
4. How it works (`#how-it-works`): four numbered hairline rows with arrow badge hover.
5. Roles (`#roles`): four role capability rows (Founders, Talent, Mentors, Investors).
6. Product preview (`#preview`): five-tab role switcher (Founders, Talent, Mentors, Investors, Admin) inside a single glass frame over soft glow, with sample data notice.
7. Principles (`#principles`): ink panel with four core commitments.
8. FAQ (`#faq`): five expandable hairline rows.
9. Contact (`#contact`): two-column section with white message form card.
10. Closing and footer: closing headline, Create account action, and full PublicFooter ink band.

---

## Founder Dashboard (`/founder/dashboard`)

**File:** `frontend/src/app/(dashboard)/founder/dashboard/page.tsx`

**Key changes (2026-11-17 fix pass):**
- Breadcrumb: single white/95 glass pill "Founder / Dashboard"; both labels use `text-text` (ink); contrast 17.72:1.
- Verification badge: `text-accent-deep` on white/95 background; shows "Verified profile" only; contrast 5.51:1. "Visible to vetted investors" subline removed.
- "Cohort target" and "SME bookings" block removed (invented content; not in DESIGN.md).
- Decorative gradient divs (absolute glow blobs) removed; both violated DESIGN.md Rule 4.
- Readiness slider fill: `bg-accent` (flat); was `bg-gradient-to-r from-accent via-[...] to-[...]`.
- Scale ruler labels: `hidden sm:inline` on text labels so only numbers show below `sm`.
- Next actions footnote: no numeric delta; plain prose only.
- "investor underwriting" replaced with "strengthen your profile for investors".
- `{pendingActionsCount} pending` pill: `whitespace-nowrap`.
- Matches section heading: "Investor and mentor *matches*" (italic serif on last word); caption: "Contact details stay hidden until both sides accept."
- Match cards: `{match.similarityScore}% similarity` with `profile similarity` sub-label on all cards (no `% match` text).
- Rubric dialog title: `7 core evaluation dimensions` (sentence case).
- Rubric dialog: `Written by a language model simulation` notice added below h3.

**Overflow (confirmed 2026-11-17):** `scrollWidth === innerWidth` at 390, 768, 1024, 1280, and 1440 px.

---

## Talent Dashboard (`/talent/dashboard`)

**File:** `frontend/src/app/(dashboard)/talent/dashboard/page.tsx`
**Reference:** `frontend/design_reference/talent_dashboard_hamza_iqbal/`
**Legacy CSS Module:** `frontend/src/app/(dashboard)/talent/dashboard/TalentDashboard.module.css` (retained on disk, unimported)

**Key architecture and features (2026-11-19):**
- Breadcrumb: single white/95 glass pill "Talent / Dashboard" with `text-text` and `text-ink` labels.
- View mode switcher: `Active dashboard` vs `First-time onboarding` (persists state locally without backend dependency).
- Hero section: "Welcome back, *Hamza*" with Instrument Serif italic on `Hamza` in `text-carnet-yellow` (`#F5C842`). Subtitle: "Backend developer, Lahore. Track your applications, interviews, and roles that match your profile across Pakistan."
- Profile completeness: interactive bar and GitHub link modal triggering instant update to 100%.
- Ink Monolith Card: "Operational summary", counts ledger with 4 metrics (applications submitted, introductions accepted, startup matches, saved roles) with per-metric loading and error isolation.
- Recommended roles: "Latest open *roles*", live from `GET /jobs?limit=5` (no similarity score claim; "profile similarity" reserved strictly for real match scores from `/matching/me`).
- Role Details: reusable `Dialog` component displaying role summary, stack alignment, PKR range, and similarity.
- Founding team matches: "Founding team *matches*", Pakistani startups looking for technical co-builders with introduction request actions.
- Tracked applications: "Tracked *applications*", 3 real applications with statuses: `Applied`, `In review`, `Introduction accepted`.
- Resume analysis: structured competencies, refinement bullets, and mandatory attribution notice: *"Written by a language model simulation"*.
- Privacy disclosure: "Contact details stay hidden until both sides accept." on all role cards and match sections. Zero contact details exposed.
- State handling: Empty, loading, and error states supported.

---

## Mentor Dashboard (`/mentor/dashboard`)

**File:** `frontend/src/app/(dashboard)/mentor/dashboard/page.tsx`
**API:** `GET /api/v1/matching/me/profile`, `GET /api/v1/matching/me`
**Fixture deleted:** `frontend/src/fixtures/mentor-dashboard.ts`

**Key architecture and features (2026-11-29 — wired to live API):**
- Auth gating: `const { isLoading: authLoading } = useAuth()`. `Promise.allSettled` over both endpoints; one failure never blanks the other section.
- **Onboarding state:** profile 404 → shows "Mentor onboarding *guide*" with 4-step checklist and CTA to `/mentor/profile`.
- **Active state:**
  - Availability toggle ("Open to new mentees") — local state only (no PUT on toggle).
  - View switcher: Active dashboard / First-time onboarding.
  - **Operational summary (ink card):** Inbound requests (`[data-testid="pending-count"]` — pending incoming: `founder_accepted && !candidate_accepted`), Connected (`[data-testid="connected-count"]` — `mutual_acceptance`), Advisory matches (`[data-testid="matches-count"]` — total). Advisory focus tag panel from real `skills` field.
  - **Latest requests section:** latest 3 from `/matching/me`, each with `NN% Profile similarity` badge, lock/check contact privacy, status badge.
  - **Pending requests card:** count from real data; CTA to `/mentor/requests`.
  - **Profile completeness bar:** derived from filled fields (sector, skills, stages, summary, location). Max 100%.
  - **Recommended next actions:** 4 items persisted in `localStorage` keyed `fc_mentor_done_actions_{userId}`.
- Readable 429/502/503 messages shown per section. Matches error shows alert in both ink card and latest-requests section.
- Privacy disclosure: "Contact details stay hidden until both sides accept." Contact email only shown after `mutual_acceptance`.
- **Tests:** `frontend/tests/ft-mentor-dashboard-live.spec.ts` — 4 cases.

---

## Mentor Profile (`/mentor/profile`)

**File:** `frontend/src/app/(dashboard)/mentor/profile/page.tsx`
**API:** `GET` / `PUT /api/v1/matching/me/profile`, `GET` / `POST /api/v1/verification/me`, `POST /api/v1/verification/me/appeals`

- Wires live ecosystem profile endpoint and profile verification via `Promise.allSettled`.
- **Fields saved:** `location` (1–255), `sector` (select, 1–100), `stages` pill checkboxes (`"idea"` / `"mvp"` / `"growth"` / `"scaling"`; 1–4 items), `skills` comma-separated (max 50), `availability` select (`"open"` / `"limited"` / `"closed"`), `is_open` toggle (hidden when `availability === "closed"`), `summary` textarea (up to 3000 chars). `consent_accepted` required.
- No ticket fields (mentor role).
- **404 on GET** → empty form (not-created state). **429 / 502** → readable error alert. **422** → `formatValidationMessage` per-field. **Success** → `[role="status"]` alert.
- **Sidebar SECP verification card:** Wires `ProfileVerificationCard` displaying live verification status Badge (Not submitted, Pending review, Verified, Rejected, Appeal pending). Supports submitting verification (`portfolio_url`, `secp_entity_name`, `secp_registration_number`, consent) and appeal submission if rejected.
- **Shared CSS:** imports `../../founder/profile/FounderProfile.module.css`.
- Auth gating: `const { isLoading: authLoading } = useAuth()`.
- **Tests:** `frontend/tests/ft-mentor-profile.spec.ts`, `frontend/tests/ft-mentor-verification.spec.ts` (6 cases).

---

## Investor Profile (`/investor/profile`)

**File:** `frontend/src/app/(dashboard)/investor/profile/page.tsx`
**API:** `GET` / `PUT /api/v1/matching/me/profile`, `GET` / `POST /api/v1/verification/me`, `POST /api/v1/verification/me/appeals`

- Wires live ecosystem profile endpoint and profile verification via `Promise.allSettled`. Same structure as mentor profile plus PKR ticket fields.
- **Fields saved:** all mentor fields + `ticket_min` / `ticket_max` (PKR floats; `ticket_max >= ticket_min` enforced client-side — PUT not sent if invalid).
- Ticket amounts displayed with `toLocaleString('en-PK')` for readability; parsed back to float on save.
- **Sidebar Accreditation card:** Wires `ProfileVerificationCard` displaying live verification status Badge and submission/appeal forms.
- **Sidebar Portfolio track record:** Kept with honest "Not saved to your profile yet" note (schema has no backend fields for historical deals/exits).
- **Tests:** `frontend/tests/ft-investor-profile.spec.ts`, `frontend/tests/ft-investor-verification.spec.ts` (6 cases).

---

## Mentor Requests (`/mentor/requests`)

**File:** `frontend/src/app/(dashboard)/mentor/requests/page.tsx`
**API:** `GET /api/v1/matching/me`; `POST /matching/{id}/request`, `/accept`, `/decline`, `POST /verification/profiles/{id}/reports`, `POST /verification/profiles/{id}/block`

- Replaced `PlaceholderPage` (2026-11-29). Loads full `/matching/me` feed (all statuses).
- **Card states:** recommended → "Request match" button; incoming pending (`founder_accepted && !candidate_accepted`) → Accept + Decline buttons; outgoing pending → "Requested" (disabled); connected / `mutual_acceptance` → contact email revealed + "Connected" (disabled); declined → "Declined" (disabled) + "Contact details hidden".
- **Honesty:** "Contact details stay hidden until both sides accept." — contact email only shown after `mutual_acceptance`.
- Similarity score labelled "% Profile similarity" on every card.
- Readable 429/502/503/409/422 messages; action errors shown above card list.
- Uses shared `MatchRequestFeed` component (variant `"mentor"`). Supports Report and Block actions.
- **Tests:** `frontend/tests/ft-mentor-requests.spec.ts`, `frontend/tests/ft-match-report-block.spec.ts`.

---

## Investor Requests (`/investor/requests`)

**File:** `frontend/src/app/(dashboard)/investor/requests/page.tsx`
**API:** `GET /api/v1/matching/me`; `POST /matching/{id}/request`, `/accept`, `/decline`, `POST /verification/profiles/{id}/reports`, `POST /verification/profiles/{id}/block`

- Replaced `PlaceholderPage` (2026-11-29). Identical structure and card-state logic to mentor/requests.
- Uses shared `MatchRequestFeed` component (variant `"investor"`). Supports Report and Block actions.
- **Tests:** `frontend/tests/ft-investor-requests.spec.ts`, `frontend/tests/ft-match-report-block.spec.ts`.

---

## Investor Founders (`/investor/founders`)

**File:** `frontend/src/app/(dashboard)/investor/founders/page.tsx`
**API:** `GET /api/v1/matching/me` (no dedicated startup-browse endpoint exists)

- Replaced `PlaceholderPage` (2026-11-29). Filters `/matching/me` client-side to startup/founder counterparties (`startup_name` present OR `candidate_role === 'founder'`; non-founder entries silently excluded).
- **Filters:** Sector dropdown (derived from visible cards); Stage dropdown (derived from `stage_*` factor keys on each card). Both applied client-side; no additional network requests.
- **Action:** "Request introduction" → `POST /matching/{id}/request`. No Accept/Decline (investors initiate introductions here; incoming responses handled on `/investor/requests`).
- **Honesty:** "Contact details stay hidden until both sides accept." on every card.
- Readable 429/502/503/409/422 messages.
- **Tests:** `frontend/tests/ft-investor-founders.spec.ts` — 4 cases.

---

## Shared Component: MatchRequestFeed

**File:** `frontend/src/components/ui/MatchRequestFeed.tsx`

- Shared between `mentor/requests` and `investor/requests` (variant prop: `"mentor"` | `"investor"`).
- Props: `variant`, `matches`, `fetchError`, `actionError`, `successMessage`, `actionLoadingId`, `onRequest`, `onAccept`, `onDecline`, `onBlock`.
- CSS: imports `@/app/(dashboard)/founder/matches/MatchFeed.module.css` (tokens only, no raw hex).
- Actions:
  - **Request / Accept / Decline:** matching lifecycle management.
  - **Report:** opens dialog requiring reason (min 10 chars), calls `POST /api/v1/verification/profiles/{id}/reports`.
  - **Block:** confirmation dialog, calls `POST /api/v1/verification/profiles/{id}/block`, immediately removes card from view.
- Empty state copy varies by variant; profile link directs to the correct role's profile page.

---

## Investor Dashboard (`/investor/dashboard`)

**File:** `frontend/src/app/(dashboard)/investor/dashboard/page.tsx`
**API:** `GET /api/v1/matching/me/profile`, `GET /api/v1/matching/me`
**Fixture deleted:** `frontend/src/fixtures/investor-dashboard.ts`
**Legacy CSS Module:** `frontend/src/app/(dashboard)/investor/dashboard/InvestorDashboard.module.css` (retained on disk, unimported)

**Key architecture and features (2026-11-29 — wired to live API):**
- Auth gating: `const { isLoading: authLoading } = useAuth()`. `Promise.allSettled` over both endpoints; one failure never blanks the other section.
- **Onboarding state:** profile 404 → shows "Investor onboarding guide" with 4-step checklist and CTA to `/investor/profile`.
- **Active state:**
  - View switcher: Active dashboard / First-time onboarding.
  - **Operational summary (ink card):** Inbound requests (`[data-testid="pending-intro-count"]` — pending incoming where `founder_accepted && !candidate_accepted`), Active introductions (`[data-testid="connected-count"]` — `mutual_acceptance`), Recommended founders (`[data-testid="matches-count"]` — total). Investment thesis panel from real `sector`, `stages`, ticket range (`[data-testid="ticket-range"]` — rendered as `PKR {ticket_min.toLocaleString('en-PK')} – PKR {ticket_max.toLocaleString('en-PK')}`).
  - **Recommended founders section:** latest 3 from `/matching/me`, each with `NN% Profile similarity` badge, lock/check contact privacy, status badge. Links to `/investor/founders` and `/investor/requests`.
  - **Pending requests card:** count from real data; CTA to `/investor/requests`.
  - **Profile completeness bar:** derived from filled fields (sector, skills, stages, summary, location, ticket fields). Max 100%.
  - **Recommended next actions:** 4 items persisted in `localStorage` keyed `fc_investor_done_actions_{userId}`.
- Readable 429/502/503 messages shown per section. Matches error shows alert while profile completeness and ticket range remain visible.
- Privacy disclosure: "Contact details stay hidden until both sides accept." Contact email only shown after `mutual_acceptance`.
- **Tests:** `frontend/tests/ft-investor-dashboard-live.spec.ts` — 5 cases.

---

## Stage 3 Consistency Audit (2026-12-04)

- **Shared `FormMessage` (`frontend/src/components/ui/FormMessage.tsx`):** Extended with optional `onRetry` ("Try again" 44px button) and used across all five role dashboards, list/match feeds (`MatchRequestFeed`, `founder/matches`, `investor/founders`, `talent/jobs`, `talent/matches`), and profile/resume forms (`founder/profile`, `talent/profile`, `talent/resume`, `mentor/profile`, `investor/profile`).
- **Admin Dashboard (`frontend/src/app/(dashboard)/admin/dashboard/page.tsx`):** Added live `GET /admin/appeals` queue with `POST /admin/appeals/{id}/decision` (Approve/Reject with required reject reason and 409 handling) and live `GET /admin/stats` with isolated `Try again` error handling on 404/502.
- **Settings & Verification:** All five `<role>/settings/page.tsx` routes render `AccountSettings` (`PasswordStrength` + `FormMessage`). `DashboardLayout.tsx` shows the verification banner only when `!user.emailVerified`.
- **Tests:** Added `frontend/tests/ft-admin-appeals.spec.ts` and `frontend/tests/ft-roles-states.spec.ts`.

---

## Stage 4 Landing Page (2026-12-05)

- **Metadata (`frontend/src/app/layout.tsx`):** Updated description to sentence case with no banned phrases.
- **Navigation (`frontend/src/components/layout/PublicNav.tsx`):** Mobile menu now uses `role="dialog"` (`aria-modal="true"`), traps Tab focus, closes on Escape/link click, and restores focus to the trigger button.
- **Landing Page (`frontend/src/app/page.tsx`, `LandingSections.tsx`, `ProductPreview.tsx`):** Added skip-to-content link and `<main id="main-content">`, `aria-labelledby` on all sections, `#who-it-is-for` 4-role block (no Admin), weight-700 accent last word on section H2s, `max-w-[65ch]` prose measure, and `FormMessage` for contact form 429/error/success states.
- **Tests:** Added `frontend/tests/ft-landing-stage4.spec.ts`.

---

## Admin Dashboard (`/admin/dashboard`)

**File:** `frontend/src/app/(dashboard)/admin/dashboard/page.tsx`
**API:** `GET /api/v1/admin/startups/verification-queue`, `POST /api/v1/admin/startups/{id}/decision`, `GET /api/v1/admin/verification/review-queue`, `POST /api/v1/admin/verification/{id}/decision`, `GET /api/v1/admin/verification/decisions`
**Fixture deleted:** `frontend/src/fixtures/admin-dashboard.ts`
**Legacy CSS Modules:** `frontend/src/app/(dashboard)/admin/dashboard/AdminQueue.module.css`, `frontend/src/components/layout/Dashboard.module.css` (retained on disk, unimported)

**Key architecture and features (2026-11-29 — wired to live API):**
- Auth gating: `const { isLoading: authLoading } = useAuth()`. `Promise.allSettled` over the 3 endpoints; one failure never blanks other sections.
- Derived loading: no synchronous `setState` in effect bodies.
- **Operational summary (ink card):** plain counts derived strictly from live response lengths:
  - Pending startup verifications (`[data-testid="startup-queue-count"]`)
  - Pending profile reviews (`[data-testid="profile-queue-count"]`)
  - Recent determinations (`[data-testid="decisions-count"]`)
- **Startup verification queue:**
  - Lists pending startup verification requests from `GET /admin/startups/verification-queue`.
  - Displays Startup ID, submission note, submission date, status badge.
  - Reason textarea with client-side validation: reject requires a non-blank reason.
  - Approve triggers `POST /admin/startups/{id}/decision` with `{ decision: "approve", reason }` (defaults non-blank reason if omitted on approve).
  - Optimistic update: decided item removed from pending queue.
  - Buttons disabled while in flight. Readable 409, 429, 502, 503 error alerts in `role="alert"`.
- **Profile verification review queue:**
  - Lists flagged profiles from `GET /admin/verification/review-queue`.
  - Displays user ID, role, band, signals (`signal_details`), readiness score (`Readiness ${(score * 5).toFixed(1)} / 5`) with caption *"A rubric guide, not a funding probability"*.
  - Reason textarea and inspect details dialog modal.
  - Approve / Reject triggers `POST /admin/verification/{id}/decision`.
- **Appeals adjudication view:** View mode switcher (`Active queue` vs `Appeals review`). When `viewMode === 'appeals'`, displays heading and `EmptyState` *"Not available yet"* (no backend appeals list endpoint exists).
- **Recent determinations:** audit log of decisions from `GET /admin/verification/decisions`.
- **Platform statistics:** displays heading and `EmptyState` *"Not available yet"* (no stats endpoint exists).
- Attributions & disclosures: *"Written by a language model simulation"*, *"Contact details stay hidden until both sides accept."*, *"Rejection is final. The user cannot appeal."* Zero raw contact details exposed.
- **Tests:** `frontend/tests/ft-admin-dashboard.spec.ts` (updated to wait on `h1` and stubs admin endpoints), `frontend/tests/ft-admin-dashboard-live.spec.ts` (5 integration test cases).

---

## Design Tokens (defined in `globals.css` and `tailwind.config.ts`)

Colors: `ink` `cream` `amber` `fire` `rust` `dark-end` `surface-*` `state-*` `--surface-footer` `--surface-message-*` `--surface-toast`
Gradients: `--gradient-artwork` (single shared page gradient token)
Typography: `font-sans` (Hanken Grotesk) `font-mono` (JetBrains Mono)
Spacing / radius / shadow: `radius-pill` `shadow-card` `shadow-glass`
Backdrop: `backdrop-blur-glass`

---

## Decisions

- **Signed-in Landing Guard and Session Safety (2026-12-06)**:
  - `PublicNav.tsx` and `src/app/page.tsx`: Show `"Dashboard"` and `"Sign out"` when signed in; show role-switch confirmation `Dialog` on `"Join as ..."` when signed in as a different role; `/register` reads `?role=` query param.
  - `hooks/useInactivityTimeout.ts` and `DashboardLayout.tsx`: 30-minute inactivity timeout with 60-second warning dialog and cross-tab `storage` sync; `/login` uses `"Keep me signed in on this device"` (default unchecked).
- **Batches 6 and 7 (2026-12-06)**:
  - `founder/feedback`: Added topic session scoring (`Clarity`, `Specificity`, `Evidence`), `"Practice coverage"` block for unscored advisor/Q&A sessions, and non-overlapping `Progress across sessions` / `Past sessions` rows.
  - `founder/readiness`: Expanded `"How to improve it"` card with 5 numbered steps and 7-dimension guidance.
- **Bug Round 1 Batch 5 (2026-12-06)**:
  - Fixed `founder/pitch` `chatHeader` nesting so header sits at top and starter prompts/composer span 100% width.
  - `founder/feedback`: Collapsible `Session questions` and `Transcript` toggles, `"Session type:"` header for non-investor sessions, `AdvisorSummary` rendering, and `"Past sessions"` selector via `?session=<id>`.
  - `lib/readiness.ts`: Canonical `READINESS_LEVELS` and `getReadinessLevel` shared across `founder/readiness`, `founder/dashboard`, and landing `Example readiness score` card.
  - Added `ProfileHeroCard` (dark single-avatar header, no upload control) and `ProfileSidebarGuides` across all 4 profile pages; added `Sign-in method` and `Privacy and data` cards in `AccountSettings`.
  - Added `mounted` gate in `verify-email`, `forgot-password`, and `reset-password` to eliminate SSR hydration mismatches.
- **Profile Photo, Profile Cleanup, Dashboard Guide, and Landing Batch 4 (2026-12-06)**:
  - Added `UserAvatar` (in-memory blob fetch with initials fallback), `ProfilePhotoControl` (JPG/PNG/WebP up to 2 MB, wired in `AccountSettings` and all 4 role profile pages), and `PlatformGuideCard` (static matching/privacy guide and role tips across all 4 role dashboards).
  - `founder/profile`: Full-width profile summary above the 2-column grid, removed `"Chief Executive"` and unverified `"Verified Account"` chips, real status chips (`Not submitted`, `Under review`, `Approved`), high-contrast status surfaces.
  - Landing (`LandingSections.tsx`): Dark glass `"1 to 5 rubric scale"` card and equal-height sample match grid.
- **Pitch Practice, Feedback, and Readiness Batch 3 (2026-12-06)**:
  - `founder/pitch`: Top row (`Rubric guidance` + `Session status`) above full-width `Practice chat`, 12 session type cards with descriptions, static `Tips for a strong answer`, `Key terms`, `Common mistakes` blocks, collapsible `Session questions` list (`Q1`, `Q2`, `Q3`), and unified `Question N of M` counter.
  - `founder/feedback`: Two-column layout with `"What went well"`, `"What to improve"`, `"Suggested next steps"`, and `"Practice again"` on the right; advisor sessions hide rubric scores and omit `"Investor persona"`.
  - `founder/readiness`: Structured rubric explanation (7 dimensions, 1 to 5 levels, stage expectations, score bands, improvement steps).
- **Global Design and Chrome Batch (2026-12-06)**:
  - Added `src/lib/roles.ts` (`getRoleDisplayLabel`), `src/lib/sectors.ts` (14 sectors for profile selects and match filters), and `ToastProvider` / `ToastRegion` (`src/context/ToastContext.tsx`, `src/components/ui/Toast.tsx`) mounted in `DashboardLayout` and `(auth)/layout.tsx`.
  - Centered `PublicFooter` (`max-w-[720px]`, `.glass-footer`); removed date/time chip from `PublicNav` and `TopNav`; removed role chip from `TopNav`; kept `Sign out` inside nav pill with mobile `MenuOverlay` below `xl` (`1280px`).
  - Removed `DossierStrip` and `"//"` labels across workspace screens; restyled `ProfileCompletionCard` to dark glass; updated `FormMessage` to high-contrast solid surfaces; replaced inline post-action success banners with `showToast`; removed emoji entities from match cards and restricted `ticket_fit` tags to investor counterparties; raised mono micro-labels to `13px` minimum.
- **Polish Pass (2026-12-08)**:
  - `src/app/page.tsx` and `src/components/auth/AuthHeroPanel.tsx`: updated `PLATFORM_NOTES` carousel copy to plain language.
  - `src/app/(auth)/register/page.tsx` and `src/lib/oauth.ts`: 409 `account_exists` with `role` displays `"An account with this email already exists as [Role]. Sign in instead, or register here with a different email."` using `getRoleDisplayLabel`.
  - `src/app/(dashboard)/founder/readiness/page.tsx`: `"Readiness score history"` collapsed by default behind `"View score history"` (`aria-expanded`).
  - `src/app/(dashboard)/founder/dashboard/page.tsx` and `src/app/(dashboard)/founder/feedback/page.tsx`: added `"Finished some actions? Update your profile, then recalculate your readiness score."` caption with `/founder/profile` link under `ActionPlanCard`.
- **Design Batch 3 (Talent Screens & Clean-up)**:
  - Eliminated all remaining cross-page CSS module imports in `src/app`: created isolated `TalentProfile.module.css`, `TalentResume.module.css`, `TalentMatches.module.css`, and upgraded `JobBoard.module.css` with DESIGN.md tokens.
  - Applied shared `DossierStrip` across all 4 talent screens with label "Talent Workspace" and real candidate initials/context.
  - Cleaned up ungrounded marketing claims ("Zero OCR Truncation • Instant Hash Seal") from `talent/resume` while preserving honest simulation notices and contact privacy guarantees.
  - Exposed unswallowed `profileError` in `talent/dashboard` with readable 429/502/503 alert presentation.
  - Cleaned up intro headline formatting in `founder/dashboard` to avoid double dots when location/stage/sector are omitted.
- **Design Batch 2 (Mentor & Investor Screens)**:
  - Extracted shared `DossierStrip` (`src/components/ui/DossierStrip.tsx`) applied across all 10 workspace screens (founder, mentor, investor). Security clearances/level badges removed; shows location context and initials badge only.
  - Eliminated hardcoded founder fallbacks ('Bilal Ahmed', 'Munshi Books', 'Karachi', 'Fintech', 'MVP') in `founder/dashboard` and `founder/profile`.
  - Extracted standalone CSS module `MatchRequestFeed.module.css` for `MatchRequestFeed`, eliminating cross-page CSS module imports.
  - Extracted standalone CSS module `ProfileVerificationCard.module.css` for `ProfileVerificationCard`.
  - Created isolated CSS modules for mentor and investor pages: `MentorProfile.module.css`, `MentorRequests.module.css`, `InvestorProfile.module.css`, `InvestorFounders.module.css`, `InvestorRequests.module.css`.
  - Added CSS variables `--color-navy-dark` (`#0F172A`) and `--color-white` (`#FFFFFF`) to `globals.css`.
- **Real backend authentication**: login and registration connect directly to FastAPI backend (`/api/v1/auth/login`, `/api/v1/auth/register/{role}`, `/api/v1/auth/logout`, `/api/v1/users/me`). Mock mode completely removed
- **Session storage and Remember me**: Remember me checked stores token in `localStorage`; unchecked stores token in `sessionStorage`. Session validated on initial load against `/users/me`
- **Registration Full name**: required input field added to Register form, sending `full_name` directly to backend schema
- **Gradient token**: single `--gradient-artwork` radial gradient in `globals.css`; all screens inherit via `.bg-page-gradient`; no second gradient definition allowed
- **No social login**: LinkedIn / Google / GitHub buttons rendered as disabled with `(Not available yet)` captions
- **Shared PublicNav and PublicFooter**: used across all public routes including `/login` and `/register`
- **Founder Dashboard**: rebuilt from `founder_dashboard_bilal_ahmed` prototype; features interactive rubric evaluation dialog, active vs onboarding toggle, and plain language model marks without AI badges or sparkles

---

## Known Gaps (see `docs/api_gaps.md`)

- Real auth endpoints are fully integrated (`/api/v1/auth/*`, `/api/v1/users/me`). E2E suite covers 43 passing tests (including FT-13 through FT-17)
- Match data is static placeholder; `/*/matches` pages use seeded mock objects
- Readiness and pitch scoring endpoints not built; `PlaceholderPage` stands in
- File upload for resume wired to real API; `talent/resume` supports 5 MB PDF uploads, line-level suggestions, history and deletion
- Admin analytics endpoint absent; `/admin/analytics` renders empty state
