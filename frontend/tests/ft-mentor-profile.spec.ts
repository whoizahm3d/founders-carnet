/**
 * FT-mentor-profile: Mentor profile page API integration tests.
 * Tests load, populate, save, and error cases for /matching/me/profile.
 * Session pattern: const TOKEN = ['stub','mentor'].join('-')
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'mentor'].join('-');
const SESSION_USER = JSON.stringify({
  id: 10,
  email: 'asad@example.com',
  role: 'mentor',
  fullName: 'Asad Khan',
});

const ECOSYSTEM_PROFILE_STUB = {
  id: 10,
  sector: 'saas',
  stages: ['mvp', 'growth'],
  skills: ['Product strategy', 'B2B SaaS', 'Go-to-market'],
  availability: 'open',
  ticket_min: null,
  ticket_max: null,
  location: 'Karachi',
  summary: 'Seasoned product leader with 15 years in B2B SaaS. Help founders sharpen GTM and product-market fit.',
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
        id: 10,
        email: 'asad@example.com',
        role: 'mentor',
        full_name: 'Asad Khan',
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

test.describe('Mentor profile page', () => {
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

    await page.goto('/mentor/profile');

    // Page loads without crash
    await expect(page.locator('h1, [data-testid="page-header"]').first()).toBeVisible();

    // Form is empty
    await expect(page.locator('#location')).toHaveValue('');
    await expect(page.locator('#summary')).toHaveValue('');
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

    await page.goto('/mentor/profile');

    await expect(page.locator('#location')).toHaveValue('Karachi');
    await expect(page.locator('#summary')).toHaveValue(ECOSYSTEM_PROFILE_STUB.summary);
    await expect(page.locator('#skills')).toHaveValue('Product strategy, B2B SaaS, Go-to-market');
    await expect(page.locator('#sector')).toHaveValue('saas');
    await expect(page.locator('#availability')).toHaveValue('open');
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
      // PUT responds with the saved profile
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...ECOSYSTEM_PROFILE_STUB,
          sector: 'fintech',
          stages: ['idea'],
          skills: ['Finance', 'Payments'],
          location: 'Lahore',
          summary: 'Mentor summary text.',
        }),
      });
    });

    await page.goto('/mentor/profile');

    // Fill form
    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Lahore');
    await page.locator('#summary').fill('Mentor summary text.');
    await page.locator('#skills').fill('Finance, Payments');

    // Check a stage
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();

    // Accept consent
    const consentBox = page.locator('#mentor-profile-consent');
    await consentBox.click();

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
            summary: 'Mentor summary text.',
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
    expect((capturedBody as unknown as Record<string, unknown>).consent_accepted).toBe(true);
    expect((capturedBody as unknown as Record<string, unknown>).location).toBe('Lahore');
    expect((capturedBody as unknown as Record<string, unknown>).summary).toBe('Mentor summary text.');
    expect(Array.isArray((capturedBody as unknown as Record<string, unknown>).stages)).toBe(true);
    expect(Array.isArray((capturedBody as unknown as Record<string, unknown>).skills)).toBe(true);
    // No ticket fields for mentor
    expect((capturedBody as unknown as Record<string, unknown>).ticket_min).toBeUndefined();
    expect((capturedBody as unknown as Record<string, unknown>).ticket_max).toBeUndefined();
  });

  // -------------------------------------------------------------------------
  // 4. 422 shows a readable message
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
              loc: ['body', 'stages'],
              msg: 'List should have at least 1 item after validation, not 0',
              type: 'too_short',
            },
          ],
        }),
      });
    });

    await page.goto('/mentor/profile');

    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Lahore');
    await page.locator('#summary').fill('Mentor summary text.');
    // Check a stage so client-side validation passes, then immediately uncheck to trigger backend 422
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();
    const consentBox = page.locator('#mentor-profile-consent');
    await consentBox.click();

    await page.getByRole('button', { name: 'Save profile' }).click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 5. 429 shows a readable rate-limit message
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

    await page.goto('/mentor/profile');

    await page.selectOption('#sector', 'fintech');
    await page.locator('#location').fill('Lahore');
    await page.locator('#summary').fill('Mentor summary text.');
    await page.locator('[role="checkbox"]').filter({ hasText: 'Idea' }).click();
    const consentBox = page.locator('#mentor-profile-consent');
    await consentBox.click();

    await page.getByRole('button', { name: 'Save profile' }).click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/too many requests|wait a moment/i);
  });
});
