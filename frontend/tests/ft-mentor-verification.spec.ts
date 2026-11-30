/**
 * FT-mentor-verification: Mentor profile verification tests.
 * Covers: not-submitted state, submit sends expected payload, pending and approved badges,
 * rejected shows reason and appeal form, 409 readable message, 502 leaves profile form usable.
 * FR-12, FR-15, FR-16, FR-20, FR-21, FR-23.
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
  summary: 'Seasoned product leader with 15 years in B2B SaaS.',
  is_open: true,
  consent_version: 'ecosystem-profile-v1',
  consented_at: '2026-01-01T00:00:00Z',
};

const VERIF_PENDING = {
  id: 1,
  user_id: 10,
  portfolio_url: 'https://example.com/portfolio',
  secp_entity_name: 'Asad Advisory Ltd',
  secp_registration_number: '1234567',
  status: 'pending_review',
  score: 0.75,
  band: 'review',
  signals: { secp: 'pending' },
  reason: 'Verification awaiting human reviewer assessment.',
  threshold_version: 'v1',
  appeal_used: false,
  rescore_locked: false,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: null,
};

const VERIF_APPROVED = {
  ...VERIF_PENDING,
  status: 'verified',
  reason: 'Entity verified against SECP public registry.',
};

const VERIF_REJECTED = {
  ...VERIF_PENDING,
  status: 'rejected',
  reason: 'SECP registration number could not be validated.',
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

test.describe('Mentor profile verification specs', () => {
  // 1. Not submitted state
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

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Not submitted').first()).toBeVisible();
    await expect(page.locator('#verif-portfolio-url')).toBeVisible();
    await expect(page.locator('#verif-secp-entity')).toBeVisible();
    await expect(page.locator('#verif-secp-reg')).toBeVisible();
  });

  // 2. Submit sends expected payload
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

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await page.locator('#verif-portfolio-url').fill('https://example.com/portfolio');
    await page.locator('#verif-secp-entity').fill('Asad Advisory Ltd');
    await page.locator('#verif-secp-reg').fill('1234567');
    await page.locator('#verif-consent').click();

    await page.locator('button:has-text("Submit for verification")').click();

    await expect.poll(() => captured).toBe(true);
    expect(capturedBody?.portfolio_url).toBe('https://example.com/portfolio');
    expect(capturedBody?.secp_entity_name).toBe('Asad Advisory Ltd');
    expect(capturedBody?.secp_registration_number).toBe('1234567');
    expect(capturedBody?.processing_consent_accepted).toBe(true);
    expect(capturedBody?.trust_notice_accepted).toBe(true);

    await expect(page.getByText('Pending review').first()).toBeVisible();
  });

  // 3. Pending and approved badges
  test('displays approved badge and verification details when verified', async ({ page }) => {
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

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Verified').first()).toBeVisible();
    await expect(page.getByText('Asad Advisory Ltd').first()).toBeVisible();
  });

  // 4. Rejected shows reason and appeal form
  test('rejected state shows reason and appeal form sends expected appeal', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/matching/me/profile', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ECOSYSTEM_PROFILE_STUB) });
        return;
      }
      route.fallback();
    });

    let appealCaptured = false;
    let appealBody = null as Record<string, unknown> | null;

    await page.route('**/api/v1/verification/me', (route) => {
      if (route.request().method() === 'GET') {
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(VERIF_REJECTED) });
        return;
      }
      route.fallback();
    });

    await page.route('**/api/v1/verification/me/appeals', (route) => {
      if (route.request().method() === 'POST') {
        appealCaptured = true;
        appealBody = JSON.parse(route.request().postData() || '{}');
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            ...VERIF_REJECTED,
            status: 'appeal_pending',
            reason: 'Your appeal is waiting for a reviewer.',
            appeal_used: true,
          }),
        });
        return;
      }
      route.fallback();
    });

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await expect(page.getByText('Rejected').first()).toBeVisible();
    const reasonEl = page.locator('[data-testid="verification-rejection-reason"]');
    await expect(reasonEl).toContainText('SECP registration number could not be validated');

    // Fill appeal
    await page.locator('#appeal-reason').fill('Attached updated incorporation letter from SECP.');
    await page.locator('#appeal-evidence').fill('https://example.com/secp_certified_letter.pdf');
    await page.locator('button:has-text("Submit appeal")').click();

    await expect.poll(() => appealCaptured).toBe(true);
    expect(appealBody?.reason).toContain('Attached updated incorporation');

    await expect(page.getByText('Appeal pending').first()).toBeVisible();
  });

  // 5. 409 shows readable message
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

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    await page.locator('#verif-portfolio-url').fill('https://example.com/portfolio');
    await page.locator('#verif-secp-entity').fill('Asad Advisory Ltd');
    await page.locator('#verif-secp-reg').fill('1234567');
    await page.locator('#verif-consent').click();
    await page.locator('button:has-text("Submit for verification")').click();

    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/already exists/i);
  });

  // 6. Verification endpoint 502 leaves profile form usable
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

    await page.goto('/mentor/profile');
    await expect(page.locator('h1').first()).toBeVisible();

    // Profile fields populated and editable
    await expect(page.locator('#location')).toHaveValue('Karachi');
    await expect(page.locator('button[type="submit"]:has-text("Save profile")')).toBeEnabled();

    // Alert rendered for verification failure
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/unavailable/i);
  });
});
