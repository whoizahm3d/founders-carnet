/**
 * FT-investor-profile: Investor profile page API integration tests.
 * Tests load, populate, save, and error cases for /matching/me/profile.
 * Session pattern: const TOKEN = ['stub','investor'].join('-')
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'investor'].join('-');
const SESSION_USER = JSON.stringify({
  id: 20,
  email: 'tariq@example.com',
  role: 'investor',
  fullName: 'Tariq Farouk',
});

const ECOSYSTEM_PROFILE_STUB = {
  id: 20,
  sector: 'fintech',
  stages: ['mvp', 'growth'],
  skills: ['B2B SaaS', 'Mobile payments', 'Climate tech'],
  availability: 'open',
  ticket_min: 5000000,
  ticket_max: 50000000,
  location: 'Karachi',
  summary: 'Early-stage investor focused on Pakistani fintech and climate tech. Ticket PKR 5M–50M.',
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
        id: 20,
        email: 'tariq@example.com',
        role: 'investor',
        full_name: 'Tariq Farouk',
        email_verified: true,
      }),
    })
  );
  await page.route('**/api/v1/verification/me', (route) => {
    if (route.request().method() === 'GET') {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Not found' }),
      });
      return;
    }
    route.fallback();
  });
}

// ---------------------------------------------------------------------------
// Test cases
// ---------------------------------------------------------------------------

test.describe('Investor profile page', () => {
  // -------------------------------------------------------------------------
  // 1. Empty form on 404 (no profile yet)
  // -------------------------------------------------------------------------
  test('shows empty form when profile returns 404', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
      } else {
        route.continue();
      }
    });

    await page.goto('/investor/profile');

    // Page loads without crash
    await expect(page.locator('h1, [data-testid="page-header"]').first()).toBeVisible();

    // Form is empty
    await expect(page.locator('#location')).toHaveValue('');
    await expect(page.locator('#summary')).toHaveValue('');
    await expect(page.locator('#ticket-min')).toHaveValue('');
    await expect(page.locator('#ticket-max')).toHaveValue('');
  });

  // -------------------------------------------------------------------------
  // 2. Loads and populates fields from GET response
  // -------------------------------------------------------------------------
  test('loads and populates fields from API', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(ECOSYSTEM_PROFILE_STUB),
        });
      } else {
        route.continue();
      }
    });

    await page.goto('/investor/profile');

    await expect(page.locator('#location')).toHaveValue('Karachi');
    await expect(page.locator('#summary')).toHaveValue(ECOSYSTEM_PROFILE_STUB.summary);
    await expect(page.locator('#skills')).toHaveValue('B2B SaaS, Mobile payments, Climate tech');
    await expect(page.locator('#sector')).toHaveValue('fintech');
    await expect(page.locator('#availability')).toHaveValue('open');
    // Ticket amounts should be populated
    const ticketMinVal = await page.locator('#ticket-min').inputValue();
    expect(ticketMinVal.replace(/,/g, '')).toBe('5000000');
    const ticketMaxVal = await page.locator('#ticket-max').inputValue();
    expect(ticketMaxVal.replace(/,/g, '')).toBe('50000000');
  });

  // -------------------------------------------------------------------------
  // 3. Save sends expected PUT payload
  // -------------------------------------------------------------------------
  test('save sends expected PUT payload to /matching/me/profile', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    // Start with no profile
    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...ECOSYSTEM_PROFILE_STUB,
          location: 'Lahore',
          summary: 'Investor thesis text.',
          ticket_min: 1000000,
          ticket_max: 10000000,
        }),
      });
    });

    await page.goto('/investor/profile');

    // Fill form
    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Lahore');
    await page.locator('#summary').fill('Investor thesis text.');
    await page.locator('#skills').fill('Fintech, Payments');
    await page.locator('#ticket-min').fill('1000000');
    await page.locator('#ticket-max').fill('10000000');

    // Check a stage
    await page.locator('[role="checkbox"]').filter({ hasText: 'MVP' }).click();

    // Accept consent
    await page.locator('#investor-profile-consent').click();

    // Capture PUT body
    let capturedBody: Record<string, unknown> | null = null;
    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'PUT') {
        capturedBody = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>;
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...ECOSYSTEM_PROFILE_STUB,
            location: 'Lahore',
            summary: 'Investor thesis text.',
            ticket_min: 1000000,
            ticket_max: 10000000,
          }),
        });
      } else {
        route.continue();
      }
    });

    await page.getByRole('button', { name: 'Save profile' }).click();

    // Success message
    await expect(page.locator('[role="status"]').filter({ hasText: /saved/i }).first()).toBeVisible();

    // Assert payload shape
    expect(capturedBody).not.toBeNull();
    const body = capturedBody as unknown as Record<string, unknown>;
    expect(body.consent_accepted).toBe(true);
    expect(body.location).toBe('Lahore');
    expect(body.summary).toBe('Investor thesis text.');
    expect(Array.isArray(body.stages)).toBe(true);
    expect(Array.isArray(body.skills)).toBe(true);
    // Ticket fields must be present for investor
    expect(typeof body.ticket_min === 'number' || body.ticket_min === null).toBe(true);
    expect(typeof body.ticket_max === 'number' || body.ticket_max === null).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 4. ticket_max below ticket_min is rejected client-side
  // -------------------------------------------------------------------------
  test('rejects ticket_max below ticket_min client-side without sending a request', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    let putCalled = false;
    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      putCalled = true;
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
    });

    await page.goto('/investor/profile');

    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Karachi');
    await page.locator('#summary').fill('Investor thesis text.');
    // Invalid: max < min
    await page.locator('#ticket-min').fill('50000000');
    await page.locator('#ticket-max').fill('1000000');
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();
    await page.locator('#investor-profile-consent').click();

    await page.getByRole('button', { name: 'Save profile' }).click();

    // Client-side error visible
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/maximum ticket|at least the minimum/i);

    // PUT was not sent
    expect(putCalled).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 5. 422 shows a readable message
  // -------------------------------------------------------------------------
  test('shows readable error message on 422', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          detail: [
            {
              loc: ['body', 'summary'],
              msg: 'String should have at least 1 character',
              type: 'too_short',
            },
          ],
        }),
      });
    });

    await page.goto('/investor/profile');

    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Karachi');
    await page.locator('#summary').fill('x');
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();
    await page.locator('#investor-profile-consent').click();

    await page.getByRole('button', { name: 'Save profile' }).click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 6. 429 shows a readable rate-limit message
  // -------------------------------------------------------------------------
  test('shows readable message on 429', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Rate limit exceeded' }),
      });
    });

    await page.goto('/investor/profile');

    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Karachi');
    await page.locator('#summary').fill('Investor thesis text.');
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();
    await page.locator('#investor-profile-consent').click();

    await page.getByRole('button', { name: 'Save profile' }).click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/too many requests|wait a moment/i);
  });
});
