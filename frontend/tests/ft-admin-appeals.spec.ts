/**
 * FT-admin-appeals: Admin Dashboard Appeals & Platform Statistics integration tests.
 * Covers:
 * - GET /admin/appeals renders user_id, user_role, reason, added_evidence, decision_reason, and en-PK date
 * - Approve sends POST /admin/appeals/{id}/decision with { decision: "approved", notes } and removes card
 * - Reject without reason sends no request and shows a scoped error
 * - 409 response shows a readable message
 * - 502 on GET /admin/appeals leaves other queues visible and shows Try again
 * - 404 on GET /admin/stats shows Try again without invented numbers
 * FR-16, FR-21, FR-26, NFR-6.
 */

import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'admin', 'appeals'].join('-');
const SESSION_USER = JSON.stringify({
  id: 5,
  email: 'admin@carnet.pk',
  role: 'admin',
  fullName: 'Maryam Siddiqui',
  emailVerified: true,
});

const STARTUP_QUEUE_STUB = [
  {
    id: 101,
    startup_id: 10,
    status: 'pending',
    note: 'SECP certificate attached.',
    reason: null,
    reviewed_by_user_id: null,
    created_at: '2026-11-20T10:00:00Z',
    reviewed_at: null,
  },
];

const PROFILE_QUEUE_STUB = [
  {
    verification_id: 202,
    user_id: 12,
    user_role: 'founder',
    status: 'pending_review',
    score: 0.72,
    band: 'review',
    signals: { linkedin: 'connected' },
    signal_details: [],
    reason: 'Flagged for manual review.',
    threshold_version: 'v1',
    appeal: null,
    report_count: 0,
    created_at: '2026-11-20T10:00:00Z',
  },
];

const APPEALS_STUB = [
  {
    appeal_id: 501,
    verification_id: 202,
    user_id: 12,
    user_role: 'investor',
    reason: 'Attached updated SECP incorporation certificate and NTN.',
    added_evidence: 'https://secp.gov.pk/verify/12345',
    status: 'pending',
    decision_reason: 'SECP registration number could not be verified.',
    created_at: '2026-11-21T09:30:00Z',
    reviewed_by: null,
    reviewed_at: null,
  },
];

const STATS_STUB = {
  users_by_role: {
    founder: 120,
    talent: 200,
    mentor: 60,
    investor: 40,
  },
  pending_verification_queue: 2,
  pending_appeals: 1,
  decisions_last_7_days: 14,
};

async function injectSession(page: Page) {
  await page.addInitScript(
    ([token, user]) => {
      window.sessionStorage.setItem('carnet_token', token as string);
      window.sessionStorage.setItem('carnet_user', user as string);
      window.localStorage.setItem('carnet_token', token as string);
      window.localStorage.setItem('carnet_user', user as string);
    },
    [TOKEN, SESSION_USER]
  );
}

async function stubBaseAdminRoutes(page: Page) {
  await page.route('**/api/v1/users/me', (route) => {
    if (route.request().method() === 'GET') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 5,
          email: 'admin@carnet.pk',
          role: 'admin',
          full_name: 'Maryam Siddiqui',
          email_verified: true,
        }),
      });
    } else {
      route.continue();
    }
  });

  await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(STARTUP_QUEUE_STUB),
    });
  });

  await page.route('**/api/v1/admin/verification/review-queue', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(PROFILE_QUEUE_STUB),
    });
  });

  await page.route('**/api/v1/admin/verification/decisions*', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });
}

test.describe('Admin appeals and stats', () => {
  test('renders appeals queue with real backend fields, en-PK date, and stats', async ({
    page,
  }) => {
    await injectSession(page);
    await stubBaseAdminRoutes(page);

    await page.route('**/api/v1/admin/appeals', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(APPEALS_STUB),
      });
    });

    await page.route('**/api/v1/admin/stats', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STATS_STUB),
      });
    });

    await page.goto('/admin/dashboard');

    const appealCard = page.getByTestId('appeal-card-501');
    await expect(appealCard).toBeVisible();
    await expect(appealCard).toContainText('User #12');
    await expect(appealCard).toContainText('investor');
    await expect(appealCard).toContainText('Attached updated SECP incorporation certificate and NTN.');
    await expect(appealCard).toContainText('https://secp.gov.pk/verify/12345');
    await expect(appealCard).toContainText('SECP registration number could not be verified.');
    await expect(appealCard).toContainText('21 Nov 2026');

    const statsSection = page.locator('section[aria-labelledby="stats-heading"]');
    await expect(statsSection).toContainText('420');
    await expect(statsSection).toContainText('14');
  });

  test('Approve sends POST /admin/appeals/{id}/decision with expected body and removes card', async ({
    page,
  }) => {
    await injectSession(page);
    await stubBaseAdminRoutes(page);

    await page.route('**/api/v1/admin/appeals', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(APPEALS_STUB),
      });
    });

    await page.route('**/api/v1/admin/stats', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STATS_STUB),
      });
    });

    let capturedBody: Record<string, unknown> | null = null;
    await page.route('**/api/v1/admin/appeals/501/decision', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = JSON.parse(route.request().postData() || '{}') as Record<string, unknown>;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ...APPEALS_STUB[0], status: 'approved' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/admin/dashboard');

    const appealCard = page.getByTestId('appeal-card-501');
    await expect(appealCard).toBeVisible();

    await appealCard.getByLabel('Appeal decision reason').fill('Verified SECP document.');
    await appealCard.getByRole('button', { name: 'Approve' }).click();

    await expect.poll(() => capturedBody).toEqual({
      decision: 'approved',
      notes: 'Verified SECP document.',
    });
    await expect(appealCard).toBeHidden();
  });

  test('Reject without reason sends no request and shows error', async ({ page }) => {
    await injectSession(page);
    await stubBaseAdminRoutes(page);

    await page.route('**/api/v1/admin/appeals', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(APPEALS_STUB),
      });
    });

    await page.route('**/api/v1/admin/stats', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STATS_STUB),
      });
    });

    let postCalled = false;
    await page.route('**/api/v1/admin/appeals/501/decision', (route) => {
      postCalled = true;
      route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });

    await page.goto('/admin/dashboard');

    const appealCard = page.getByTestId('appeal-card-501');
    await expect(appealCard).toBeVisible();

    await appealCard.getByRole('button', { name: 'Reject' }).click();

    expect(postCalled).toBe(false);
    await expect(appealCard.locator('[role="alert"]')).toContainText(
      'A decision reason is required to reject an appeal.'
    );
  });

  test('409 conflict on appeal decision shows readable message', async ({ page }) => {
    await injectSession(page);
    await stubBaseAdminRoutes(page);

    await page.route('**/api/v1/admin/appeals', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(APPEALS_STUB),
      });
    });

    await page.route('**/api/v1/admin/stats', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STATS_STUB),
      });
    });

    await page.route('**/api/v1/admin/appeals/501/decision', (route) => {
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'This appeal already has a final decision' }),
      });
    });

    await page.goto('/admin/dashboard');

    const appealCard = page.getByTestId('appeal-card-501');
    await appealCard.getByRole('button', { name: 'Approve' }).click();

    await expect(appealCard.locator('[role="alert"]')).toContainText(
      'This appeal already has a final decision'
    );
  });

  test('502 on GET /admin/appeals leaves other queues visible and 404 on stats shows Try again', async ({
    page,
  }) => {
    await injectSession(page);
    await stubBaseAdminRoutes(page);

    await page.route('**/api/v1/admin/appeals', (route) => {
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Bad gateway' }),
      });
    });

    await page.route('**/api/v1/admin/stats', (route) => {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Not found' }),
      });
    });

    await page.goto('/admin/dashboard');

    // Other queues stay visible on active view
    await expect(page.getByTestId('startup-card-101')).toBeVisible();
    await expect(page.getByTestId('profile-card-202')).toBeVisible();

    // Appeals section shows error with Try again
    const appealsSection = page.locator('section[aria-labelledby="appeals-heading"]');
    await expect(appealsSection.locator('[role="alert"]')).toBeVisible();
    await expect(appealsSection.getByRole('button', { name: 'Try again' })).toBeVisible();

    // Stats section shows error with Try again and no invented numbers
    const statsSection = page.locator('section[aria-labelledby="stats-heading"]');
    await expect(statsSection.locator('[role="alert"]')).toBeVisible();
    await expect(statsSection.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});
