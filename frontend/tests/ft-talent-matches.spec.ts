/**
 * FT-talent-matches: Talent matches feed integration tests.
 * Tests empty state with profile link, matches loading with contact privacy,
 * requesting a match, accepting an incoming match to reveal contact info,
 * declining an incoming match, and handling 429 rate limit errors.
 * FR-6, FR-23, NFR-6.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'talent'].join('-');
const SESSION_USER = JSON.stringify({
  id: 2,
  email: 'hamza@example.com',
  role: 'talent',
  fullName: 'Hamza Iqbal',
});

const MATCH_RECOMMENDED_STUB = {
  id: 1,
  startup_id: 10,
  startup_name: 'Munshi Books',
  candidate_user_id: 2,
  candidate_role: 'talent',
  sector: 'fintech',
  location: 'Karachi',
  semantic_similarity: 0.88,
  score: 0.88,
  factors: { sector_fit: 0.9, stage_fit: 0.85 },
  founder_accepted: false,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'recommended',
  contact_email: null,
};

const MATCH_PENDING_INCOMING_STUB = {
  id: 2,
  startup_id: 11,
  startup_name: 'Chenab Pay',
  candidate_user_id: 2,
  candidate_role: 'talent',
  sector: 'fintech',
  location: 'Lahore',
  semantic_similarity: 0.92,
  score: 0.92,
  factors: { sector_fit: 0.95 },
  founder_accepted: true,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'pending',
  contact_email: null,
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
      }),
    })
  );
}

test.describe('Talent matches feed page', () => {

  // -------------------------------------------------------------------------
  // 1. Empty state with link to /talent/profile
  // -------------------------------------------------------------------------
  test('empty state renders when no matches exist and links to /talent/profile', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    await page.goto('/talent/matches');

    const emptyState = page.locator('[data-testid="empty-matches-state"]');
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText('No ecosystem matches yet');

    const profileLink = emptyState.locator('a[href="/talent/profile"]');
    await expect(profileLink).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 2. Matches load with contact details hidden
  // -------------------------------------------------------------------------
  test('matches load with contact details hidden and similarity score caption', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_RECOMMENDED_STUB]),
      })
    );

    await page.goto('/talent/matches');

    const card = page.locator('[data-testid="match-card-1"]');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Munshi Books');
    await expect(card).toContainText('88% Profile similarity');
    await expect(card).toContainText('Contact details stay hidden until both sides accept');

    // Confirm no emails or raw contacts are exposed
    const cardText = await card.innerText();
    expect(cardText).not.toContain('@');
  });

  // -------------------------------------------------------------------------
  // 3. Request triggers POST
  // -------------------------------------------------------------------------
  test('request triggers POST /matching/{id}/request and updates card', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_RECOMMENDED_STUB]),
      })
    );

    let requestCaptured = false;
    await page.route('**/api/v1/matching/1/request', (route) => {
      if (route.request().method() === 'POST') {
        requestCaptured = true;
        return route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            ...MATCH_RECOMMENDED_STUB,
            request_status: 'pending',
            candidate_accepted: true,
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/talent/matches');

    const card = page.locator('[data-testid="match-card-1"]');
    const requestBtn = card.getByRole('button', { name: /request match/i });
    await expect(requestBtn).toBeVisible();

    await requestBtn.click();
    await expect.poll(() => requestCaptured).toBe(true);

    // Button updates to Requested (disabled)
    await expect(card.getByRole('button', { name: /^requested$/i })).toBeVisible();
    await expect(card.getByRole('button', { name: /^requested$/i })).toBeDisabled();
  });

  // -------------------------------------------------------------------------
  // 4. Accept triggers POST and reveals contact info
  // -------------------------------------------------------------------------
  test('accept triggers POST /matching/{id}/accept and reveals contact info upon mutual acceptance', async ({
    page,
  }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_PENDING_INCOMING_STUB]),
      })
    );

    let acceptCaptured = false;
    await page.route('**/api/v1/matching/2/accept', (route) => {
      if (route.request().method() === 'POST') {
        acceptCaptured = true;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...MATCH_PENDING_INCOMING_STUB,
            candidate_accepted: true,
            mutual_acceptance: true,
            request_status: 'accepted',
            contact_email: 'founder@chenabpay.pk',
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/talent/matches');

    const card = page.locator('[data-testid="match-card-2"]');
    const acceptBtn = card.getByRole('button', { name: /^accept$/i });
    await expect(acceptBtn).toBeVisible();

    await acceptBtn.click();
    await expect.poll(() => acceptCaptured).toBe(true);

    // Mutual acceptance: Connected button and revealed email
    await expect(card.getByRole('button', { name: /^connected$/i })).toBeVisible();
    await expect(card).toContainText('founder@chenabpay.pk');
  });

  // -------------------------------------------------------------------------
  // 5. Decline triggers POST and updates card
  // -------------------------------------------------------------------------
  test('decline triggers POST /matching/{id}/decline and marks card as declined', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_PENDING_INCOMING_STUB]),
      })
    );

    let declineCaptured = false;
    await page.route('**/api/v1/matching/2/decline', (route) => {
      if (route.request().method() === 'POST') {
        declineCaptured = true;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...MATCH_PENDING_INCOMING_STUB,
            request_status: 'declined',
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/talent/matches');

    const card = page.locator('[data-testid="match-card-2"]');
    const declineBtn = card.getByRole('button', { name: /^decline$/i });
    await expect(declineBtn).toBeVisible();

    await declineBtn.click();
    await expect.poll(() => declineCaptured).toBe(true);

    // Updates to Declined button and hidden contact note
    await expect(card.getByRole('button', { name: /^declined$/i })).toBeVisible();
    await expect(card).toContainText('Contact details hidden');
  });

  // -------------------------------------------------------------------------
  // 6. 429 shows a readable message
  // -------------------------------------------------------------------------
  test('429 rate limit response shows a readable message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Rate limit exceeded' }),
      })
    );

    await page.goto('/talent/matches');

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/too many requests/i);
  });
});
