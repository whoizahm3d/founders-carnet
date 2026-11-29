/**
 * FT-match-report-block: Match request feed Report and Block action tests.
 * Covers: report requires a reason with no request when empty,
 * report posts expected payload, block asks for confirmation and removes the card.
 * FR-6, FR-19, FR-20, FR-23, NFR-6.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'mentor'].join('-');
const SESSION_USER = JSON.stringify({
  id: 10,
  email: 'asad@example.com',
  role: 'mentor',
  fullName: 'Asad Khan',
});

const MATCH_STUB = [
  {
    id: 101,
    startup_id: 20,
    startup_name: 'Munshi Books',
    candidate_user_id: 10,
    candidate_role: 'mentor',
    sector: 'fintech',
    location: 'Karachi',
    semantic_similarity: 0.85,
    score: 0.85,
    factors: { sector_fit: 0.9 },
    founder_accepted: true,
    candidate_accepted: false,
    mutual_acceptance: false,
    request_status: 'pending',
    contact_email: null,
  },
  {
    id: 102,
    startup_id: 21,
    startup_name: 'Chenab Pay',
    candidate_user_id: 10,
    candidate_role: 'mentor',
    sector: 'fintech',
    location: 'Lahore',
    semantic_similarity: 0.91,
    score: 0.91,
    factors: { sector_fit: 0.95 },
    founder_accepted: false,
    candidate_accepted: false,
    mutual_acceptance: false,
    request_status: 'recommended',
    contact_email: null,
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
          id: 10,
          email: 'asad@example.com',
          role: 'mentor',
          full_name: 'Asad Khan',
        }),
      });
      return;
    }
    route.fallback();
  });
}

test.describe('MatchRequestFeed report and block actions', () => {
  test.beforeEach(async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(MATCH_STUB),
        });
        return;
      }
      route.fallback();
    });
  });

  // 1. Report requires a reason with no request when empty
  test('report requires a reason and does not send network request when empty', async ({ page }) => {
    let reportSent = false;
    await page.route('**/api/v1/verification/profiles/*/reports', (route) => {
      if (route.request().method() === 'POST') {
        reportSent = true;
        route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 1 }) });
        return;
      }
      route.fallback();
    });

    await page.goto('/mentor/requests');
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('[data-testid="match-card-101"]')).toBeVisible();

    // Click Report on the first card
    await page.locator('[data-testid="report-btn-101"]').click();
    await expect(page.getByText('Report profile')).toBeVisible();

    // Submit with empty reason
    await page.locator('button:has-text("Submit report")').click();

    // Error alert is visible
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/reason is required/i);

    // No request was sent
    expect(reportSent).toBe(false);
  });

  // 2. Report posts the expected payload
  test('report posts expected payload on valid submission', async ({ page }) => {
    let reportCaptured = false;
    let reportPayload = null as Record<string, unknown> | null;

    await page.route('**/api/v1/verification/profiles/*/reports', (route) => {
      if (route.request().method() === 'POST') {
        reportCaptured = true;
        reportPayload = JSON.parse(route.request().postData() || '{}');
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 99, status: 'received' }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/mentor/requests');
    await expect(page.locator('h1').first()).toBeVisible();

    await page.locator('[data-testid="report-btn-101"]').click();
    await page.locator('#report-reason').fill('Profile content is inconsistent with verified registration.');
    await page.locator('button:has-text("Submit report")').click();

    await expect.poll(() => reportCaptured).toBe(true);
    expect(reportPayload?.reason).toBe('Profile content is inconsistent with verified registration.');

    // Status message shown
    const statusMsg = page.locator('[role="status"]').first();
    await expect(statusMsg).toBeVisible();
    await expect(statusMsg).toContainText(/report submitted/i);
  });

  // 3. Block asks for confirmation and removes the card
  test('block asks for confirmation and removes the card from list', async ({ page }) => {
    let blockCaptured = false;
    let blockPayload = null as Record<string, unknown> | null;

    await page.route('**/api/v1/verification/profiles/*/block', (route) => {
      if (route.request().method() === 'POST') {
        blockCaptured = true;
        blockPayload = JSON.parse(route.request().postData() || '{}');
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 88, status: 'received' }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/mentor/requests');
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('[data-testid="match-card-101"]')).toBeVisible();

    // Click Block
    await page.locator('[data-testid="block-btn-101"]').click();

    // Dialog asks for confirmation
    await expect(page.getByText('Block profile')).toBeVisible();
    await expect(page.getByText('Are you sure you want to block this counterparty?')).toBeVisible();

    // Confirm block
    await page.locator('button:has-text("Confirm block")').click();

    await expect.poll(() => blockCaptured).toBe(true);
    expect(blockPayload?.reason).toBeTruthy();

    // Card is removed from view
    await expect(page.locator('[data-testid="match-card-101"]')).toHaveCount(0);

    // Other card remains
    await expect(page.locator('[data-testid="match-card-102"]')).toBeVisible();
  });
});
