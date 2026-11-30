/**
 * FT-admin-dashboard-live: Admin Dashboard live-API integration tests.
 * Covers: lists both queues, approve triggers POST /admin/startups/{id}/decision
 * with expected payload, reject without reason is blocked client-side with no request,
 * 409 shows readable message, one queue returning 502 leaves the other visible.
 * FR-16, FR-21, FR-23, FR-26, NFR-6.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'admin'].join('-');
const SESSION_USER = JSON.stringify({
  id: 5,
  email: 'admin@carnet.pk',
  role: 'admin',
  fullName: 'Maryam Siddiqui',
});

const STARTUP_QUEUE_STUB = [
  {
    id: 101,
    startup_id: 10,
    status: 'pending',
    note: 'SECP incorporation certificate attached.',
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
    signals: { linkedin: 'connected', completeness: '70%' },
    signal_details: [
      {
        signal_name: 'linkedin',
        score: 1.0,
        outcome: 'connected',
        input_snapshot: {},
        reason: 'Profile connected',
      },
    ],
    reason: 'Flagged for manual review.',
    threshold_version: 'v1',
    appeal: null,
    report_count: 0,
    created_at: '2026-11-20T10:00:00Z',
  },
];

const DECISIONS_STUB = [
  {
    id: 303,
    verification_id: 202,
    reviewer_user_id: 5,
    decision: 'verified',
    reason: 'Identity documentation confirmed.',
    score: 0.85,
    band: 'high',
    signals: {},
    threshold_version: 'v1',
    created_at: '2026-11-20T12:00:00Z',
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
  await page.route('**/api/v1/users/me', (route) => {
    if (route.request().method() === 'GET') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 5,
          email: 'admin@carnet.pk',
          full_name: 'Maryam Siddiqui',
          role: 'admin',
        }),
      });
      return;
    }
    route.fallback();
  });
}

test.describe('Admin Dashboard Live API Integration Specs', () => {
  // ---------------------------------------------------------------------------
  // 1. Lists both queues
  // ---------------------------------------------------------------------------
  test('lists both queues from live endpoints', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(STARTUP_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/review-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(PROFILE_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/decisions', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DECISIONS_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/admin/dashboard');
    await expect(page.locator('h1').first()).toBeVisible();

    // Verify operational summary counts
    await expect(page.locator('[data-testid="startup-queue-count"]')).toHaveText('1');
    await expect(page.locator('[data-testid="profile-queue-count"]')).toHaveText('1');
    await expect(page.locator('[data-testid="decisions-count"]')).toHaveText('1');

    // Both queues are listed
    await expect(page.locator('[data-testid="startup-card-101"]')).toBeVisible();
    await expect(page.locator('[data-testid="profile-card-202"]')).toBeVisible();
  });

  // ---------------------------------------------------------------------------
  // 2. Approve triggers POST /admin/startups/{id}/decision with expected payload
  // ---------------------------------------------------------------------------
  test('approve triggers POST /admin/startups/{id}/decision with expected payload', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(STARTUP_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/review-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(PROFILE_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/decisions', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DECISIONS_STUB),
        });
        return;
      }
      route.fallback();
    });

    let captured = false;
    let capturedBody: { decision?: string; reason?: string } = {};

    await page.route('**/api/v1/admin/startups/101/decision', (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        capturedBody = JSON.parse(route.request().postData() || '{}');
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            startup_id: 10,
            status: 'approved',
            note: 'SECP incorporation certificate attached.',
            reason: capturedBody.reason || 'Approved by administrator',
            reviewed_by_user_id: 5,
            created_at: '2026-11-20T10:00:00Z',
            reviewed_at: '2026-11-20T12:00:00Z',
          }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/admin/dashboard');
    await expect(page.locator('[data-testid="startup-card-101"]')).toBeVisible();

    // Click Approve on the startup card
    await page.locator('[data-testid="startup-card-101"] button:has-text("Approve")').click();

    await expect.poll(() => captured).toBe(true);
    expect(capturedBody.decision).toBe('approve');
    expect(capturedBody.reason).toBeTruthy();

    // Optimistic update removes it from the queue
    await expect(page.locator('[data-testid="startup-card-101"]')).toHaveCount(0);
  });

  // ---------------------------------------------------------------------------
  // 3. Reject without a reason is blocked client-side with no request
  // ---------------------------------------------------------------------------
  test('reject without a reason is blocked client-side with no request', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(STARTUP_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/review-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(PROFILE_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/decisions', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DECISIONS_STUB),
        });
        return;
      }
      route.fallback();
    });

    let postCalled = false;
    await page.route('**/api/v1/admin/startups/101/decision', (route) => {
      if (route.request().method() === 'POST') {
        postCalled = true;
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
        return;
      }
      route.fallback();
    });

    await page.goto('/admin/dashboard');
    await expect(page.locator('[data-testid="startup-card-101"]')).toBeVisible();

    // Click Reject without entering any reason
    await page.locator('[data-testid="startup-card-101"] button:has-text("Reject")').click();

    // Assert client-side validation error shown
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/reason is required/i);

    // Assert no network request was sent
    expect(postCalled).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 4. 409 shows a readable message
  // ---------------------------------------------------------------------------
  test('409 shows a readable message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(STARTUP_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/review-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(PROFILE_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/verification/decisions', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DECISIONS_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/admin/startups/101/decision', (route) => {
      if (route.request().method() === 'POST') {
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Verification request is already decided' }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/admin/dashboard');
    await expect(page.locator('[data-testid="startup-card-101"]')).toBeVisible();

    // Enter reason and click Reject
    await page.locator('#reason-startup-101').fill('Documentation incomplete');
    await page.locator('[data-testid="startup-card-101"] button:has-text("Reject")').click();

    // Readable 409 message appears in role="alert"
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/already decided/i);
  });

  // ---------------------------------------------------------------------------
  // 5. One queue returning 502 leaves the other visible
  // ---------------------------------------------------------------------------
  test('one queue returning 502 leaves the other visible', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    // Startup queue fails with 502 Bad Gateway
    await page.route('**/api/v1/admin/startups/verification-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Bad Gateway' }),
        });
        return;
      }
      route.fallback();
    });

    // Profile queue succeeds
    await page.route('**/api/v1/admin/verification/review-queue', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(PROFILE_QUEUE_STUB),
        });
        return;
      }
      route.fallback();
    });

    // Decisions succeeds
    await page.route('**/api/v1/admin/verification/decisions', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DECISIONS_STUB),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/admin/dashboard');
    await expect(page.locator('h1').first()).toBeVisible();

    // Startup queue section displays readable error alert
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/unavailable/i);

    // Profile queue section is still visible and functional
    await expect(page.locator('[data-testid="profile-card-202"]')).toBeVisible();
  });
});
