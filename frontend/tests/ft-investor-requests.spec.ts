/**
 * FT-investor-requests: Investor requests feed integration tests.
 * Tests empty state, list with contact privacy, accept reveals contact,
 * decline marks card, and 429 readable message.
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

const MATCH_RECOMMENDED_STUB = {
  id: 201,
  startup_id: 30,
  startup_name: 'Indus Logistics',
  candidate_user_id: 20,
  candidate_role: 'investor',
  sector: 'logistics',
  location: 'Karachi',
  semantic_similarity: 0.78,
  score: 0.78,
  factors: { sector_fit: 0.85, ticket_fit: 0.7 },
  founder_accepted: false,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'recommended',
  contact_email: null,
};

const MATCH_PENDING_INCOMING_STUB = {
  id: 202,
  startup_id: 31,
  startup_name: 'Ravi Health',
  candidate_user_id: 20,
  candidate_role: 'investor',
  sector: 'healthtech',
  location: 'Lahore',
  semantic_similarity: 0.89,
  score: 0.89,
  factors: { sector_fit: 0.92 },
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
        id: 20,
        email: 'sana@example.com',
        role: 'investor',
        full_name: 'Sana Rauf',
      }),
    })
  );
}

test.describe('Investor requests feed page', () => {

  // -------------------------------------------------------------------------
  // 1. Empty state
  // -------------------------------------------------------------------------
  test('empty state renders when no requests exist', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    await page.goto('/investor/requests');

    const emptyState = page.locator('[data-testid="empty-matches-state"]');
    await expect(emptyState).toBeVisible();
    await expect(emptyState).toContainText('No requests yet');
  });

  // -------------------------------------------------------------------------
  // 2. List loads with contact details hidden
  // -------------------------------------------------------------------------
  test('requests load with contact details hidden and similarity score caption', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_RECOMMENDED_STUB]),
      })
    );

    await page.goto('/investor/requests');

    const card = page.locator('[data-testid="match-card-201"]');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Indus Logistics');
    await expect(card).toContainText('78% Profile similarity');
    await expect(card).toContainText('Contact details stay hidden until both sides accept');

    const cardText = await card.innerText();
    expect(cardText).not.toContain('@');
  });

  // -------------------------------------------------------------------------
  // 3. Accept triggers POST and reveals contact info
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
    await page.route('**/api/v1/matching/202/accept', (route) => {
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
            contact_email: 'founder@ravihealth.pk',
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/investor/requests');

    const card = page.locator('[data-testid="match-card-202"]');
    const acceptBtn = card.getByRole('button', { name: /^accept$/i });
    await expect(acceptBtn).toBeVisible();

    await acceptBtn.click();
    await expect.poll(() => acceptCaptured).toBe(true);

    await expect(card.getByRole('button', { name: /^connected$/i })).toBeVisible();
    await expect(card).toContainText('founder@ravihealth.pk');
  });

  // -------------------------------------------------------------------------
  // 4. Decline triggers POST and marks card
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
    await page.route('**/api/v1/matching/202/decline', (route) => {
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

    await page.goto('/investor/requests');

    const card = page.locator('[data-testid="match-card-202"]');
    const declineBtn = card.getByRole('button', { name: /^decline$/i });
    await expect(declineBtn).toBeVisible();

    await declineBtn.click();
    await expect.poll(() => declineCaptured).toBe(true);

    await expect(card.getByRole('button', { name: /^declined$/i })).toBeVisible();
    await expect(card).toContainText('Contact details hidden');
  });

  // -------------------------------------------------------------------------
  // 5. 429 shows a readable message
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

    await page.goto('/investor/requests');

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/too many requests/i);
  });
});
