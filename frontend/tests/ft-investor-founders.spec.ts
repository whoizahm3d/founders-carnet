/**
 * FT-investor-founders: Investor founders feed integration tests.
 * Tests list loads from /matching/me (filtered to startup/founder counterparties),
 * sector filter narrows cards, request sends POST /matching/{id}/request,
 * and 502 shows a readable message.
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

const MATCH_FINTECH_STUB = {
  id: 301,
  startup_id: 40,
  startup_name: 'Munshi Books',
  candidate_user_id: 20,
  candidate_role: 'investor',
  sector: 'fintech',
  location: 'Karachi',
  semantic_similarity: 0.82,
  score: 0.82,
  factors: { sector_fit: 0.88, stage_idea: 0.7 },
  founder_accepted: false,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'recommended',
  contact_email: null,
};

const MATCH_LOGISTICS_STUB = {
  id: 302,
  startup_id: 41,
  startup_name: 'Indus Logistics',
  candidate_user_id: 20,
  candidate_role: 'investor',
  sector: 'logistics',
  location: 'Lahore',
  semantic_similarity: 0.75,
  score: 0.75,
  factors: { sector_fit: 0.78 },
  founder_accepted: false,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'recommended',
  contact_email: null,
};

// A non-founder match (mentor) — should be filtered out by the page
const MATCH_MENTOR_STUB = {
  id: 303,
  startup_id: 0,
  startup_name: '',
  candidate_user_id: 20,
  candidate_role: 'mentor',
  sector: 'fintech',
  location: 'Karachi',
  semantic_similarity: 0.6,
  score: 0.6,
  factors: {},
  founder_accepted: false,
  candidate_accepted: false,
  mutual_acceptance: false,
  request_status: 'recommended',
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

test.describe('Investor founders feed page', () => {

  // -------------------------------------------------------------------------
  // 1. List loads from /matching/me (startup entries visible, mentor filtered out)
  // -------------------------------------------------------------------------
  test('list loads from /matching/me and shows only startup counterparties', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_FINTECH_STUB, MATCH_LOGISTICS_STUB, MATCH_MENTOR_STUB]),
      })
    );

    await page.goto('/investor/founders');

    // Both startup cards visible
    await expect(page.locator('[data-testid="match-card-301"]')).toBeVisible();
    await expect(page.locator('[data-testid="match-card-302"]')).toBeVisible();

    // Mentor card is filtered out by the page
    await expect(page.locator('[data-testid="match-card-303"]')).not.toBeVisible();

    // Similarity score caption
    await expect(page.locator('[data-testid="match-card-301"]')).toContainText('82% Profile similarity');
  });

  // -------------------------------------------------------------------------
  // 2. Sector filter narrows visible cards
  // -------------------------------------------------------------------------
  test('sector filter narrows visible cards to the selected sector', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_FINTECH_STUB, MATCH_LOGISTICS_STUB]),
      })
    );

    await page.goto('/investor/founders');

    // Both visible initially
    await expect(page.locator('[data-testid="match-card-301"]')).toBeVisible();
    await expect(page.locator('[data-testid="match-card-302"]')).toBeVisible();

    // Apply sector filter
    const sectorFilter = page.locator('[data-testid="sector-filter"]');
    await sectorFilter.selectOption('fintech');

    // Only fintech card visible
    await expect(page.locator('[data-testid="match-card-301"]')).toBeVisible();
    await expect(page.locator('[data-testid="match-card-302"]')).not.toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 3. Request introduction sends POST /matching/{id}/request
  // -------------------------------------------------------------------------
  test('request introduction sends POST /matching/{id}/request and updates card', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MATCH_FINTECH_STUB]),
      })
    );

    let requestCaptured = false;
    await page.route('**/api/v1/matching/301/request', (route) => {
      if (route.request().method() === 'POST') {
        requestCaptured = true;
        return route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            ...MATCH_FINTECH_STUB,
            request_status: 'pending',
            candidate_accepted: true,
          }),
        });
      }
      return route.fallback();
    });

    await page.goto('/investor/founders');

    const card = page.locator('[data-testid="match-card-301"]');
    const requestBtn = card.getByRole('button', { name: /request introduction/i });
    await expect(requestBtn).toBeVisible();

    await requestBtn.click();
    await expect.poll(() => requestCaptured).toBe(true);

    // Card updates to Requested (disabled)
    await expect(card.getByRole('button', { name: /^requested$/i })).toBeVisible();
    await expect(card.getByRole('button', { name: /^requested$/i })).toBeDisabled();
  });

  // -------------------------------------------------------------------------
  // 4. 502 shows a readable message
  // -------------------------------------------------------------------------
  test('502 error response shows a readable message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me*', (route) =>
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Bad gateway' }),
      })
    );

    await page.goto('/investor/founders');

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/matching service is currently unavailable/i);
  });
});
