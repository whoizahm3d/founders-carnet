/**
 * FT-investor-verification: Investor profile accreditation verification tests.
 * Covers: not-submitted state, submit sends expected payload, pending and approved badges,
 * rejected shows reason and appeal form, 409 readable message, 502 leaves profile form usable.
 * FR-12, FR-15, FR-16, FR-20, FR-21, FR-23.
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
  id: 20,
  sector: 'fintech',
  stages: ['pre-seed', 'seed'],
  skills: ['Fintech', 'Angel Investing'],
  availability: 'open',
  ticket_min: 2500000,
  ticket_max: 10000000,
  location: 'Karachi',
  summary: 'Angel investor focused on Pakistani fintech startups.',
  is_open: true,
  consent_version: 'ecosystem-profile-v1',
  consented_at: '2026-01-01T00:00:00Z',
};

const VERIF_PENDING = {
  id: 2,
  user_id: 20,
  portfolio_url: 'https://example.com/sana-investments',
  secp_entity_name: 'Sana Capital Pvt Ltd',
  secp_registration_number: '7654321',
  status: 'pending_review',
  score: 0.82,
  band: 'high',
  signals: { secp: 'pending' },
  reason: 'Accreditation awaiting human reviewer assessment.',
  threshold_version: 'v1',
  appeal_used: false,
  rescore_locked: false,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: null,
};

const VERIF_APPROVED = {
  ...VERIF_PENDING,
  status: 'verified',
  reason: 'SECP accredited investor entity verified.',
};

const VERIF_REJECTED = {
  ...VERIF_PENDING,
  status: 'rejected',
  reason: 'Entity documentation did not match SECP record.',
  appeal_used: false,
};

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
          id: 20,
          email: 'sana@example.com',
          role: 'investor',
          full_name: 'Sana Rauf',
        }),
      });
      return;
    }
    route.fallback();
  });
}

test.describe('Investor profile verification specs', () => {
  test('displays not-submitted state with submission form when verification is 404', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Accreditation status').first()).toBeVisible();
    await expect(page.getByText('Not submitted').first()).toBeVisible();
    await expect(page.locator('#verif-portfolio-url')).toBeVisible();
  });

  test('submitting verification sends expected payload and displays pending state', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    let captured = false;
    let capturedBody = null as Record<string, unknown> | null;

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      if (route.request().method() === 'POST') {
        captured = true;
        capturedBody = JSON.parse(route.request().postData() || '{}');
        route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(VERIF_PENDING) });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await page.locator('#verif-portfolio-url').fill('https://example.com/sana-investments');
    await page.locator('#verif-secp-entity').fill('Sana Capital Pvt Ltd');
    await page.locator('#verif-secp-reg').fill('7654321');
    await page.locator('#verif-consent').click();
    await page.locator('button:has-text("Submit for verification")').click();

    await expect.poll(() => captured).toBe(true);
    expect(capturedBody?.portfolio_url).toBe('https://example.com/sana-investments');
    expect(capturedBody?.secp_entity_name).toBe('Sana Capital Pvt Ltd');
    expect(capturedBody?.secp_registration_number).toBe('7654321');
    expect(capturedBody?.processing_consent_accepted).toBe(true);

    await expect(page.getByText('Pending review').first()).toBeVisible();
  });

  test('displays approved badge when investor is verified', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(VERIF_APPROVED) });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Verified').first()).toBeVisible();
    await expect(page.getByText('Sana Capital Pvt Ltd').first()).toBeVisible();
  });

  test('rejected state shows reviewer reason and appeal form', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(VERIF_REJECTED) });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Rejected').first()).toBeVisible();
    const reasonEl = page.locator('[data-testid="verification-rejection-reason"]');
    await expect(reasonEl).toContainText('Entity documentation did not match SECP record');
    await expect(page.locator('#appeal-reason')).toBeVisible();
  });

  test('409 on submit shows readable error message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found' }) });
        return;
      }
      if (route.request().method() === 'POST') {
        route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'A verification request already exists' }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await page.locator('#verif-portfolio-url').fill('https://example.com/sana-investments');
    await page.locator('#verif-secp-entity').fill('Sana Capital Pvt Ltd');
    await page.locator('#verif-secp-reg').fill('7654321');
    await page.locator('#verif-consent').click();
    await page.locator('button:has-text("Submit for verification")').click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/already exists/i);
  });

  test('verification 502 leaves the profile form usable', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ detail: 'Bad Gateway' }) });
        return;
      }
      route.fallback();
    });

    await page.goto('/investor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    // Profile form remains usable with ticket amounts
    await expect(page.locator('#ticket-min')).toHaveValue('2,500,000');
    await expect(page.locator('button[type="submit"]:has-text("Save profile")')).toBeEnabled();

    // Alert rendered for verification error
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/unavailable/i);
  });
});
