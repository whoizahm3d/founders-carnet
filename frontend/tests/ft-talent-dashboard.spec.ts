/**
 * FT-talent-dashboard: Talent Dashboard integration & viewport tests.
 * Covers FT-01 (role guard), FT-09 (viewport responsiveness at 390, 768, 1024, 1440 px),
 * FT-04 & FT-06 (simulation notice and contact privacy guard),
 * onboarding state on 404, active state with real counts,
 * partial failure isolation (saved jobs 502), and next action done persistence across reload.
 * FR-1, FR-6, FR-7, FR-23, NFR-6.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'talent'].join('-');
const SESSION_USER = JSON.stringify({
  id: 2,
  email: 'talent@carnet.pk',
  role: 'talent',
  fullName: 'Hamza Iqbal',
});

const TALENT_PROFILE_STUB = {
  id: 1,
  user_id: 2,
  headline: 'Senior Backend Engineer',
  github_url: 'https://github.com/hamzaiqbal',
  linkedin_url: 'https://linkedin.com/in/hamzaiqbal',
  portfolio_url: 'https://hamza.dev',
  experience: [
    {
      company: 'Sindhu Pay',
      role: 'Lead Engineer',
      start_year: 2022,
      end_year: null,
      description: 'Scaled transaction ledger to 1.8M daily calls.',
    },
  ],
  education: [
    {
      institution: 'LUMS',
      degree: 'BSc',
      field_of_study: 'Computer Science',
      start_year: 2014,
      end_year: 2018,
    },
  ],
  expected_salary_min: 200000,
  expected_salary_max: 400000,
  preferred_work_mode: 'hybrid',
  employment_type: 'full_time',
  consent_version: 'talent-profile-v1',
  consented_at: '2026-01-01T00:00:00Z',
};

const ECOSYSTEM_PROFILE_STUB = {
  id: 1,
  sector: 'fintech',
  stages: ['mvp', 'growth'],
  skills: ['Go', 'PostgreSQL', 'Kafka'],
  availability: 'open',
  ticket_min: null,
  ticket_max: null,
  location: 'Lahore',
  summary: 'Backend engineer specializing in distributed systems.',
  is_open: true,
  consent_version: 'ecosystem-profile-v1',
  consented_at: '2026-01-01T00:00:00Z',
};

const MATCHES_STUB = [
  {
    id: 1,
    startup_id: 10,
    startup_name: 'Munshi Books',
    candidate_user_id: 2,
    candidate_role: 'talent',
    sector: 'fintech',
    location: 'Karachi',
    semantic_similarity: 0.88,
    score: 0.88,
    factors: { sector_fit: 0.9 },
    founder_accepted: true,
    candidate_accepted: true,
    mutual_acceptance: true,
    request_status: 'accepted',
    contact_email: 'founder@munshi.com',
  },
  {
    id: 2,
    startup_id: 11,
    startup_name: 'Ravi Health',
    candidate_user_id: 2,
    candidate_role: 'talent',
    sector: 'healthtech',
    location: 'Lahore',
    semantic_similarity: 0.84,
    score: 0.84,
    factors: { sector_fit: 0.85 },
    founder_accepted: false,
    candidate_accepted: false,
    mutual_acceptance: false,
    request_status: 'recommended',
    contact_email: null,
  },
];

const APPLICATIONS_STUB = [
  {
    id: 101,
    job_id: 1,
    job_title: 'Software Engineering Intern',
    startup_id: 10,
    startup_name: 'Chenab Pay',
    status: 'submitted',
    cover_letter: 'Practical Go experience.',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: null,
  },
  {
    id: 102,
    job_id: 2,
    job_title: 'Backend Engineer',
    startup_id: 11,
    startup_name: 'Ravi Health',
    status: 'reviewing',
    cover_letter: null,
    created_at: '2026-11-22T10:00:00Z',
    updated_at: null,
  },
  {
    id: 103,
    job_id: 3,
    job_title: 'DevOps Lead',
    startup_id: 12,
    startup_name: 'Rozgar Labs',
    status: 'shortlisted',
    cover_letter: null,
    created_at: '2026-11-25T10:00:00Z',
    updated_at: null,
  },
];

const SAVED_JOBS_STUB = [
  {
    id: 1,
    startup_id: 10,
    startup_name: 'Chenab Pay',
    title: 'Software Engineering Intern',
    description: 'Build backend settlement microservices with Go and PostgreSQL.',
    employment_type: 'internship',
    location: 'Lahore',
    is_remote: false,
    status: 'open',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: null,
  },
];

const RESUMES_STUB = [
  {
    id: 201,
    status: 'complete',
    target_role: 'Lead Backend Engineer',
    suggestions: [
      {
        line_number: 14,
        before: 'Managed database migrations across clusters.',
        after: 'Orchestrated zero-downtime PostgreSQL migrations across 12 production clusters.',
        reasoning: 'Quantifies scale and clarifies zero-downtime reliability.',
      },
    ],
    prompt_version: 'resume-optimizer-v1',
    model_name: 'gemini-1.5-flash',
    created_at: '2026-11-20T10:00:00Z',
  },
];

const JOBS_STUB = [
  {
    id: 1,
    startup_id: 10,
    startup_name: 'Chenab Pay',
    title: 'Software Engineering Intern',
    description: 'Build backend settlement microservices with Go and PostgreSQL.',
    employment_type: 'internship',
    location: 'Lahore',
    is_remote: false,
    status: 'open',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: null,
  },
];

async function injectSession(page: import('playwright/test').Page) {
  await page.addInitScript(([token, user]) => {
    window.sessionStorage.setItem('carnet_token', token as string);
    window.sessionStorage.setItem('carnet_user', user as string);
    window.localStorage.setItem('carnet_token', token as string);
    window.localStorage.setItem('carnet_user', user as string);
  }, [TOKEN, SESSION_USER]);
}

async function stubUsersMe(page: import('playwright/test').Page) {
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 2,
        email: 'talent@carnet.pk',
        role: 'talent',
        full_name: 'Hamza Iqbal',
        email_verified: true,
      }),
    })
  );
}

async function stubAllTalentApi(page: import('playwright/test').Page) {
  await page.route('**/api/v1/talent/me/profile', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TALENT_PROFILE_STUB) })
  );
  await page.route('**/api/v1/matching/me/profile', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) })
  );
  await page.route('**/api/v1/matching/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MATCHES_STUB) })
  );
  await page.route('**/api/v1/jobs/applications/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(APPLICATIONS_STUB) })
  );
  await page.route('**/api/v1/jobs/saved', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SAVED_JOBS_STUB) })
  );
  await page.route('**/api/v1/resumes/history*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(RESUMES_STUB) })
  );
  await page.route('**/api/v1/jobs?*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(JOBS_STUB) })
  );
}

test.describe('FT-01 & FT-09 & FT-04 & FT-06: Talent Dashboard Specs', () => {

  // -------------------------------------------------------------------------
  // 1. Role guard test
  // -------------------------------------------------------------------------
  test.describe('FT-01: Talent Authentication and Role Guard (FR-23)', () => {
    test('signing in with talent account lands on /talent/dashboard and typing another role URL redirects away', async ({
      page,
    }) => {
      await page.route('**/api/v1/auth/login', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ access_token: TOKEN, token_type: 'bearer' }),
        });
      });
      await stubUsersMe(page);
      await stubAllTalentApi(page);

      await page.goto('/login');
      await expect(page).toHaveURL('/login');

      await page.fill('#login-email', 'talent@carnet.pk');
      await page.fill('#login-password', 'Founder123');
      await page.press('#login-password', 'Enter');

      await expect(page).toHaveURL('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();

      // Attempt navigation to other roles -> redirects to /talent/dashboard
      await page.goto('/founder/dashboard');
      await expect(page).toHaveURL('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();

      await page.goto('/investor/dashboard');
      await expect(page).toHaveURL('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();

      await page.goto('/mentor/dashboard');
      await expect(page).toHaveURL('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();

      await page.goto('/admin/dashboard');
      await expect(page).toHaveURL('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();
    });
  });

  // -------------------------------------------------------------------------
  // 2. Viewport responsiveness tests (390, 768, 1024, 1440 px)
  // -------------------------------------------------------------------------
  test.describe('FT-09: Talent Dashboard Viewport Overflow (Usability)', () => {
    const viewports = [
      { name: 'mobile (390 px)', width: 390, height: 844 },
      { name: 'tablet (768 px)', width: 768, height: 1024 },
      { name: 'desktop (1024 px)', width: 1024, height: 768 },
      { name: 'large desktop (1440 px)', width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      test(`/talent/dashboard has no horizontal scroll at ${vp.name}`, async ({ page }) => {
        await injectSession(page);
        await stubUsersMe(page);
        await stubAllTalentApi(page);

        await page.setViewportSize({ width: vp.width, height: vp.height });
        const response = await page.goto('/talent/dashboard', { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);

        await expect(page.locator('text=Operational summary').first()).toBeVisible();
        await page.waitForTimeout(500);

        const metrics = await page.evaluate(() => {
          const root = document.documentElement;
          const body = document.body;
          return {
            rootClientWidth: root.clientWidth,
            rootScrollWidth: root.scrollWidth,
            bodyScrollWidth: body.scrollWidth,
          };
        });

        expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth);
        expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(vp.width);

        await page.evaluate(() => window.scrollTo(200, 0));
        const scrollX = await page.evaluate(() => window.scrollX || window.pageXOffset || 0);
        expect(scrollX).toBe(0);
      });
    }
  });

  // -------------------------------------------------------------------------
  // 3. Language model attribution & contact privacy
  // -------------------------------------------------------------------------
  test.describe('FT-04 & FT-06: Language Model Attribution and Privacy Guard (FR-7, NFR-6)', () => {
    test('resume analysis carries simulation notice and contact details stay hidden', async ({ page }) => {
      await injectSession(page);
      await stubUsersMe(page);
      await stubAllTalentApi(page);

      await page.goto('/talent/dashboard');
      await expect(page.locator('text=Operational summary').first()).toBeVisible();

      // Simulation notice verification
      const simulationNotice = page.locator('text=Written by a language model simulation');
      await expect(simulationNotice.first()).toBeVisible();

      // Ensure no prohibited promotional AI badges exist
      const aiPromotional = page.locator('text=/powered by ai|ai powered/i');
      await expect(aiPromotional).toHaveCount(0);

      // Contact details hidden disclosure verification
      const privacyNotes = page.locator('text=Contact details stay hidden until both sides accept.');
      await expect(privacyNotes.first()).toBeVisible();

      // Assert no raw email is exposed on unaccepted matches
      const pageText = await page.innerText('main');
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const foundEmails = pageText.match(emailRegex) || [];
      // Any exposed emails must only be for accepted mutual matches
      for (const email of foundEmails) {
        expect(email).toBe('founder@munshi.com');
      }

      // Assert no raw Pakistani phone or WhatsApp number is exposed
      const phoneRegex = /(?:\+?92|0092|0)?\s?[3]\d{2}[\s.-]?\d{7}/g;
      const foundPhones = pageText.match(phoneRegex) || [];
      expect(foundPhones).toHaveLength(0);
    });
  });

  // -------------------------------------------------------------------------
  // 4. Onboarding state when profile endpoints return 404
  // -------------------------------------------------------------------------
  test('onboarding state displays when profile endpoints return 404 with CTA to /talent/profile', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.goto('/talent/dashboard');

    // Onboarding checklist heading
    await expect(page.locator('text=Job seeker onboarding').first()).toBeVisible();

    // CTA link to complete profile
    const ctaLink = page.locator('main a[href="/talent/profile"]').first();
    await expect(ctaLink).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 5. Active state shows real counts
  // -------------------------------------------------------------------------
  test('active state displays real counts from matching, applications, and saved jobs', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);
    await stubAllTalentApi(page);

    await page.goto('/talent/dashboard');

    const opSummary = page.locator('section[aria-labelledby="operational-summary-heading"]');
    await expect(opSummary).toBeVisible();

    // 3 applications submitted
    await expect(opSummary).toContainText('3');
    await expect(opSummary).toContainText('Applications submitted');

    // 1 introduction accepted (mutual acceptance in stub)
    await expect(opSummary).toContainText('1');
    await expect(opSummary).toContainText('Introductions accepted');

    // 2 startup matches
    await expect(opSummary).toContainText('2');
    await expect(opSummary).toContainText('Startup matches');

    // 1 saved role
    await expect(opSummary).toContainText('1');
    await expect(opSummary).toContainText('Saved roles');
  });

  // -------------------------------------------------------------------------
  // 6. Section failure isolation (saved jobs returns 502)
  // -------------------------------------------------------------------------
  test('one section failing (jobs saved returns 502) leaves the other sections visible', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TALENT_PROFILE_STUB) })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MATCHES_STUB) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(APPLICATIONS_STUB) })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ detail: 'Service unavailable' }) })
    );
    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(RESUMES_STUB) })
    );
    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(JOBS_STUB) })
    );

    await page.goto('/talent/dashboard');

    // Operational summary is visible
    await expect(page.locator('text=Operational summary').first()).toBeVisible();

    // Saved jobs error alert is visible in the operational summary
    const savedAlert = page.locator('section[aria-labelledby="operational-summary-heading"] [role="alert"]').first();
    await expect(savedAlert).toBeVisible();
    await expect(savedAlert).toContainText(/Service unavailable|Failed to load saved jobs/i);

    // Latest open roles and tracked applications are visible
    await expect(page.locator('text=Latest open roles').first()).toBeVisible();
    await expect(page.locator('text=Tracked applications').first()).toBeVisible();
    await expect(page.locator('text=Resume analysis').first()).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 7. Next action done persistence in localStorage
  // -------------------------------------------------------------------------
  test('a next action marked done persists after reload', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);
    await stubAllTalentApi(page);

    await page.goto('/talent/dashboard');
    await expect(page.locator('text=Recommended next actions').first()).toBeVisible();

    const matchesActionCheckbox = page.locator('#action-act-matches');
    await expect(matchesActionCheckbox).toBeVisible();

    // Check action
    await matchesActionCheckbox.check();
    await expect(matchesActionCheckbox).toBeChecked();

    // Reload page
    await page.reload();
    await expect(page.locator('text=Recommended next actions').first()).toBeVisible();

    // Should remain checked from localStorage
    await expect(page.locator('#action-act-matches')).toBeChecked();
  });
});
