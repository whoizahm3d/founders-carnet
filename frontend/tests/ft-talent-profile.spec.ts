/**
 * FT-talent-profile: Talent profile page API integration tests.
 * Tests load, populate, save (with new fields), experience add/remove,
 * and 422 on invalid LinkedIn URL.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'talent'].join('-');
const SESSION_USER = JSON.stringify({
  id: 2,
  email: 'hamza@example.com',
  role: 'talent',
  fullName: 'Hamza Iqbal',
});

const TALENT_PROFILE_STUB = {
  id: 1,
  user_id: 2,
  github_url: 'https://github.com/hamzaiqbal',
  headline: 'Senior Backend Engineer — Distributed Systems',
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

async function injectSession(page: import('playwright/test').Page) {
  await page.addInitScript(([token, user]) => {
    window.sessionStorage.setItem('carnet_token', token as string);
    window.sessionStorage.setItem('carnet_user', user as string);
  }, [TOKEN, SESSION_USER]);
}

async function stubUsersMe(page: import('playwright/test').Page) {
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 2,
        email: 'hamza@example.com',
        role: 'talent',
        full_name: 'Hamza Iqbal',
        email_verified: true,
      }),
    })
  );
}

test.describe('Talent profile page', () => {

  // -------------------------------------------------------------------------
  // Load tests
  // -------------------------------------------------------------------------

  test('shows empty form when both endpoints return 404', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );

    await page.goto('/talent/profile');

    await expect(page.locator('#summary')).toBeVisible();
    await expect(page.locator('#github-url')).toHaveValue('');
    await expect(page.locator('#headline')).toHaveValue('');
    await expect(page.locator('#linkedin-url')).toHaveValue('');
    await expect(page.locator('#portfolio-url')).toHaveValue('');
    await expect(page.locator('#location')).toHaveValue('');
    await expect(page.locator('#summary')).toHaveValue('');
    // No experience or education rows rendered
    await expect(page.locator('[data-testid^="exp-row-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="edu-row-"]')).toHaveCount(0);
  });

  test('populates all fields from API responses including experience and education', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TALENT_PROFILE_STUB),
      })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ECOSYSTEM_PROFILE_STUB),
      })
    );

    await page.goto('/talent/profile');

    // Basic talent fields
    await expect(page.locator('#github-url')).toHaveValue('https://github.com/hamzaiqbal');
    await expect(page.locator('#headline')).toHaveValue('Senior Backend Engineer — Distributed Systems');
    await expect(page.locator('#linkedin-url')).toHaveValue('https://linkedin.com/in/hamzaiqbal');
    await expect(page.locator('#portfolio-url')).toHaveValue('https://hamza.dev');

    // Ecosystem fields
    await expect(page.locator('#location')).toHaveValue('Lahore');
    await expect(page.locator('#summary')).toHaveValue('Backend engineer specializing in distributed systems.');
    await expect(page.locator('[role="checkbox"][aria-checked="true"]').filter({ hasText: 'MVP' })).toBeVisible();
    await expect(page.locator('[role="checkbox"][aria-checked="true"]').filter({ hasText: 'Early growth' })).toBeVisible();

    // Experience row
    await expect(page.locator('[data-testid="exp-row-0"]')).toBeVisible();
    await expect(page.locator('#exp-company-0')).toHaveValue('Sindhu Pay');
    await expect(page.locator('#exp-role-0')).toHaveValue('Lead Engineer');

    // Education row
    await expect(page.locator('[data-testid="edu-row-0"]')).toBeVisible();
    await expect(page.locator('#edu-inst-0')).toHaveValue('LUMS');
    await expect(page.locator('#edu-degree-0')).toHaveValue('BSc');
  });

  // -------------------------------------------------------------------------
  // Save test: asserts new fields sent in PUT payload
  // -------------------------------------------------------------------------

  test('Save sends headline, linkedin_url, portfolio_url, experience, education in talent PUT', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    // Both GETs return 404
    await page.route('**/api/v1/talent/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TALENT_PROFILE_STUB) });
      }
    });
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
      }
    });

    const putBodies: { url: string; body: unknown }[] = [];
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes('/api/v1/')) {
        try { putBodies.push({ url: req.url(), body: JSON.parse(req.postData() ?? '{}') }); } catch { /* ignore */ }
      }
    });

    await page.goto('/talent/profile');

    // Fill required fields
    await page.selectOption('#sector', 'fintech');
    await page.fill('#location', 'Karachi');
    await page.fill('#summary', 'Senior backend engineer with Golang expertise.');
    await page.locator('button[role="checkbox"]').filter({ hasText: 'MVP' }).click();

    // Fill new talent fields
    await page.fill('#headline', 'Staff Engineer — Payments');
    await page.fill('#linkedin-url', 'https://linkedin.com/in/testuser');
    await page.fill('#portfolio-url', 'https://portfolio.test.com');

    // Add one experience row
    await page.locator('[aria-label="Add experience"]').click();
    await expect(page.locator('[data-testid="exp-row-0"]')).toBeVisible();
    await page.fill('#exp-company-0', 'Test Corp');
    await page.fill('#exp-role-0', 'Engineer');

    // Add one education row
    await page.locator('[aria-label="Add education"]').click();
    await expect(page.locator('[data-testid="edu-row-0"]')).toBeVisible();
    await page.fill('#edu-inst-0', 'FAST NUCES');
    await page.fill('#edu-degree-0', 'BSc');

    // Consent
    await page.locator('#talent-consent').click();

    // Submit
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('[role="status"]')).toContainText('saved');

    // Assert both PUTs fired
    const matchingPut = putBodies.find((r) => r.url.includes('/matching/me/profile'));
    const talentPut = putBodies.find((r) => r.url.includes('/talent/me/profile'));

    expect(matchingPut).toBeDefined();
    expect(talentPut).toBeDefined();

    // Matching payload
    const mp = matchingPut!.body as Record<string, unknown>;
    expect(mp.consent_accepted).toBe(true);
    expect(mp.location).toBe('Karachi');
    expect(mp.summary).toBe('Senior backend engineer with Golang expertise.');

    // Talent payload: new fields
    const tp = talentPut!.body as Record<string, unknown>;
    expect(tp.consent_accepted).toBe(true);
    expect(tp.headline).toBe('Staff Engineer — Payments');
    expect(tp.linkedin_url).toBe('https://linkedin.com/in/testuser');
    expect(tp.portfolio_url).toBe('https://portfolio.test.com');
    expect(Array.isArray(tp.experience)).toBe(true);
    expect((tp.experience as unknown[]).length).toBeGreaterThan(0);
    const exp0 = (tp.experience as Record<string, unknown>[])[0];
    expect(exp0.company).toBe('Test Corp');
    expect(exp0.role).toBe('Engineer');
    expect(Array.isArray(tp.education)).toBe(true);
    const edu0 = (tp.education as Record<string, unknown>[])[0];
    expect(edu0.institution).toBe('FAST NUCES');
  });

  // -------------------------------------------------------------------------
  // Add and remove experience row
  // -------------------------------------------------------------------------

  test('adding an experience row renders inputs and removing it removes the row', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );

    await page.goto('/talent/profile');

    // No rows initially
    await expect(page.locator('[data-testid^="exp-row-"]')).toHaveCount(0);

    // Add first row
    await page.locator('[aria-label="Add experience"]').click();
    await expect(page.locator('[data-testid="exp-row-0"]')).toBeVisible();
    await expect(page.locator('#exp-company-0')).toBeVisible();

    // Add a second row
    await page.locator('[aria-label="Add experience"]').click();
    await expect(page.locator('[data-testid^="exp-row-"]')).toHaveCount(2);

    // Remove the first row
    await page.locator('[aria-label="Remove experience 1"]').click();
    await expect(page.locator('[data-testid^="exp-row-"]')).toHaveCount(1);
  });

  // -------------------------------------------------------------------------
  // 422 on invalid LinkedIn URL
  // -------------------------------------------------------------------------

  test('displays readable error on 422 invalid LinkedIn URL', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            detail: [{ loc: ['body', 'linkedin_url'], msg: 'LinkedIn URL must use linkedin.com' }],
          }),
        });
      }
    });
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
      }
    });

    await page.goto('/talent/profile');

    await page.selectOption('#sector', 'fintech');
    await page.fill('#location', 'Lahore');
    await page.fill('#summary', 'Backend engineer.');
    await page.fill('#linkedin-url', 'https://notlinkedin.com/in/user');
    await page.locator('button[role="checkbox"]').filter({ hasText: 'MVP' }).click();
    await page.locator('#talent-consent').click();
    await page.locator('button[type="submit"]').click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    const alertText = await alert.textContent();
    expect(alertText?.toLowerCase()).toMatch(/linkedin/i);
  });

  // -------------------------------------------------------------------------
  // 422 on invalid GitHub URL (kept from original suite)
  // -------------------------------------------------------------------------

  test('displays readable error on 422 invalid GitHub URL', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            detail: [{ loc: ['body', 'github_url'], msg: 'GitHub URL must use github.com' }],
          }),
        });
      }
    });
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
      }
    });

    await page.goto('/talent/profile');

    await page.selectOption('#sector', 'fintech');
    await page.fill('#location', 'Karachi');
    await page.fill('#summary', 'Backend engineer.');
    await page.fill('#github-url', 'http://notgithub.com/user');
    await page.locator('button[role="checkbox"]').filter({ hasText: 'MVP' }).click();
    await page.locator('#talent-consent').click();
    await page.locator('button[type="submit"]').click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    const alertText = await alert.textContent();
    expect(alertText?.toLowerCase()).toMatch(/github/i);
  });

  // -------------------------------------------------------------------------
  // 429 rate limit (kept from original suite)
  // -------------------------------------------------------------------------

  test('displays readable error on 429 rate limit response', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) })
    );
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Rate limit exceeded' }),
        });
      }
    });

    await page.goto('/talent/profile');

    await page.selectOption('#sector', 'fintech');
    await page.fill('#location', 'Lahore');
    await page.fill('#summary', 'Backend engineer.');
    await page.locator('button[role="checkbox"]').filter({ hasText: 'MVP' }).click();
    await page.locator('#talent-consent').click();
    await page.locator('button[type="submit"]').click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    const alertText = await alert.textContent();
    expect(alertText?.toLowerCase()).toMatch(/too many requests|wait|rate/i);
  });

  test('loads, validates, and saves expected salary, work mode, and employment type', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    let talentPutBody: Record<string, unknown> | null = null;
    await page.route('**/api/v1/talent/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TALENT_PROFILE_STUB) });
      } else {
        talentPutBody = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TALENT_PROFILE_STUB) });
      }
    });
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
      }
    });

    await page.goto('/talent/profile');
    const salMin = page.getByLabel('Expected salary, minimum (PKR per month)');
    const salMax = page.getByLabel('Expected salary, maximum (PKR per month)');
    const workMode = page.getByLabel('Preferred work mode');
    const empType = page.getByLabel('Employment type');

    await expect(salMin).toHaveValue('200000');
    await expect(salMax).toHaveValue('400000');
    await expect(workMode).toHaveValue('hybrid');
    await expect(empType).toHaveValue('full_time');

    // Invalid salary range blocks PUT
    await salMin.fill('500000');
    await salMax.fill('200000');
    await page.locator('button[type="submit"]').click();
    await expect(salMax).toHaveAttribute('aria-invalid', 'true');
    await expect(salMax).toHaveAttribute('aria-describedby', 'expected-salary-max-error');
    expect(talentPutBody).toBeNull();

    // Valid edit sends numbers and select strings
    await salMin.fill('150000');
    await salMax.fill('300000');
    await workMode.selectOption('remote');
    await empType.selectOption('part_time');
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('[role="status"]')).toContainText('Profile saved successfully');
    expect(talentPutBody!['expected_salary_min']).toBe(150000);
    expect(talentPutBody!['expected_salary_max']).toBe(300000);
    expect(talentPutBody!['preferred_work_mode']).toBe('remote');
    expect(talentPutBody!['employment_type']).toBe('part_time');
  });
});
