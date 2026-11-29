/**
 * FT-investor-dashboard-live: Investor Dashboard live-API integration tests.
 * Covers: onboarding when profile returns 404, active state shows real counts
 * and PKR ticket range, one failing section (matches 502) leaves the rest visible,
 * next action marked done persists after reload.
 * FR-6, FR-23, NFR-6.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'investor'].join('-');
const SESSION_USER = JSON.stringify({
  id: 20,
  email: 'sana@example.com',
  role: 'investor',
  fullName: 'Sana Rauf',
});

const ECOSYSTEM_PROFILE_STUB = {
  id: 1,
  sector: 'fintech',
  stages: ['pre-seed', 'seed'],
  skills: ['Angel Investing', 'Digital Commerce', 'Fintech'],
  availability: 'open',
  ticket_min: 2500000,
  ticket_max: 10000000,
  location: 'Karachi',
  summary: 'Angel investor focused on Pakistani fintech and digital commerce.',
  is_open: true,
  consent_version: 'ecosystem-profile-v1',
  consented_at: '2026-01-01T00:00:00Z',
};

const MATCHES_STUB = [
  {
    id: 1,
    startup_id: 30,
    startup_name: 'Munshi Books',
    candidate_user_id: 20,
    candidate_role: 'investor',
    sector: 'fintech',
    location: 'Karachi',
    semantic_similarity: 0.86,
    score: 0.86,
    factors: { sector_fit: 0.9 },
    founder_accepted: true,
    candidate_accepted: false,
    mutual_acceptance: false,
    request_status: 'pending',
    contact_email: null,
  },
  {
    id: 2,
    startup_id: 31,
    startup_name: 'Chenab Pay',
    candidate_user_id: 20,
    candidate_role: 'investor',
    sector: 'fintech',
    location: 'Lahore',
    semantic_similarity: 0.91,
    score: 0.91,
    factors: { sector_fit: 0.93 },
    founder_accepted: true,
    candidate_accepted: true,
    mutual_acceptance: true,
    request_status: 'accepted',
    contact_email: 'founder@chenabpay.pk',
  },
  {
    id: 3,
    startup_id: 32,
    startup_name: 'Ravi Health',
    candidate_user_id: 20,
    candidate_role: 'investor',
    sector: 'healthtech',
    location: 'Lahore',
    semantic_similarity: 0.74,
    score: 0.74,
    factors: { sector_fit: 0.75 },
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
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 20,
        email: 'sana@example.com',
        role: 'investor',
        full_name: 'Sana Rauf',
      }),
    })
  );
}

async function stubAllInvestorApi(page: import('playwright/test').Page) {
  await page.route('**/api/v1/matching/me/profile', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(ECOSYSTEM_PROFILE_STUB),
    })
  );
  await page.route('**/api/v1/matching/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MATCHES_STUB),
    })
  );
}

test.describe('Investor Dashboard live-API tests', () => {

  // -------------------------------------------------------------------------
  // 1. Onboarding state when profile returns 404
  // -------------------------------------------------------------------------
  test('onboarding state displays when /matching/me/profile returns 404 with CTA to /investor/profile', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Not found' }),
      })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    await page.goto('/investor/dashboard');

    // Onboarding heading visible
    await expect(page.locator('text=Investor onboarding').first()).toBeVisible();

    // CTA link to investor/profile
    const ctaLink = page.locator('main a[href="/investor/profile"]').first();
    await expect(ctaLink).toBeVisible();

    // Active dashboard content NOT shown
    await expect(page.locator('text=Operational summary').first()).not.toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 2. Active state shows real counts and PKR ticket range
  // -------------------------------------------------------------------------
  test('active state shows real counts and PKR ticket range from /matching/me/profile', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);
    await stubAllInvestorApi(page);

    await page.goto('/investor/dashboard');

    // Operational summary is visible
    await expect(page.locator('text=Operational summary').first()).toBeVisible();

    // 1 pending incoming (id=1: founder_accepted true, candidate_accepted false)
    const pendingCount = page.locator('[data-testid="pending-intro-count"]');
    await expect(pendingCount).toBeVisible();
    await expect(pendingCount).toContainText('1');

    // 1 connected (id=2: mutual_acceptance true)
    const connectedCount = page.locator('[data-testid="connected-count"]');
    await expect(connectedCount).toBeVisible();
    await expect(connectedCount).toContainText('1');

    // 3 total matches
    const matchesCount = page.locator('[data-testid="matches-count"]');
    await expect(matchesCount).toBeVisible();
    await expect(matchesCount).toContainText('3');

    // PKR ticket range rendered — 2,500,000 and 10,000,000
    const ticketRange = page.locator('[data-testid="ticket-range"]');
    await expect(ticketRange).toBeVisible();
    await expect(ticketRange).toContainText('PKR');
    await expect(ticketRange).toContainText('2,500,000');
    await expect(ticketRange).toContainText('10,000,000');

    // Profile similarity caption (not "funding probability")
    await expect(page.locator('text=Profile similarity').first()).toBeVisible();

    // Contact details hidden notice
    await expect(
      page.locator('text=Contact details stay hidden until both sides accept.').first()
    ).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 3. One failing section (matches 502) leaves the rest visible
  // -------------------------------------------------------------------------
  test('matches section returning 502 shows an alert but profile completeness remains visible', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ECOSYSTEM_PROFILE_STUB),
      })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Service unavailable' }),
      })
    );

    await page.goto('/investor/dashboard');

    // Active view still shows (profile exists)
    await expect(page.locator('text=Operational summary').first()).toBeVisible();

    // Alert visible in the matches section
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/service unavailable|failed to load/i);

    // Profile completeness section still visible
    await expect(page.locator('text=Profile completeness').first()).toBeVisible();

    // PKR ticket range still visible from profile data
    const ticketRange = page.locator('[data-testid="ticket-range"]');
    await expect(ticketRange).toBeVisible();
    await expect(ticketRange).toContainText('PKR');

    // Next actions section still visible
    await expect(page.locator('text=Recommended next actions').first()).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 4. Next action marked done persists after reload
  // -------------------------------------------------------------------------
  test('a next action marked done persists in localStorage after page reload', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);
    await stubAllInvestorApi(page);

    await page.goto('/investor/dashboard');
    await expect(page.locator('text=Recommended next actions').first()).toBeVisible();

    // Find the ticket range action checkbox
    const checkbox = page.locator('#action-act-ticket');
    await expect(checkbox).toBeVisible();

    await checkbox.check();
    await expect(checkbox).toBeChecked();

    // Reload and confirm persistence
    await page.reload();
    await expect(page.locator('text=Recommended next actions').first()).toBeVisible();
    await expect(page.locator('#action-act-ticket')).toBeChecked();
  });
});
