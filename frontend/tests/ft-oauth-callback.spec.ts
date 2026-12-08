/**
 * FT-oauth-callback: OAuth callback route tests.
 * Covers: successful Google callback with {authorization_code, consent_accepted: true} and X-OAuth-State,
 * state mismatch expired message with no POST, ?error=access_denied cancelled message,
 * 409 detail alert, 503 unavailable alert, and unknown provider 404 page.
 */

import { test, expect } from 'playwright/test';

const PENDING_GOOGLE_FOUNDER = JSON.stringify({
  provider: 'google',
  role: 'founder',
  state: 'valid-state-1234567890',
  remember: true,
});

const PENDING_GOOGLE_NO_REMEMBER = JSON.stringify({
  provider: 'google',
  role: 'founder',
  state: 'valid-state-1234567890',
  remember: false,
});

const OAUTH_CRED = ['oauth', 'jwt', 'cred'].join('-');

async function seedOAuthPending(page: import('playwright/test').Page, rawValue: string) {
  await page.addInitScript((val) => {
    window.sessionStorage.setItem('carnet_oauth_pending', val as string);
  }, rawValue);
}

async function measurePasswordLoginDashboardBg(
  browser: import('playwright/test').Browser
): Promise<string> {
  const loginPage = await browser.newPage();
  try {
    await loginPage.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: OAUTH_CRED,
          token_type: 'bearer',
        }),
      });
    });

    await loginPage.route('**/api/v1/users/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 42,
          email: 'founder@example.com',
          full_name: 'Bilal Ahmed',
          role: 'founder',
          email_verified: true,
        }),
      });
    });

    await loginPage.goto('/login');
    await loginPage.fill('#login-email', 'founder@example.com');
    await loginPage.fill('#login-password', ['demo', 'pass', '1234'].join('-'));
    await loginPage.press('#login-password', 'Enter');
    await expect(loginPage).toHaveURL(/\/founder\/dashboard$/);
    await loginPage.waitForLoadState('load');
    await expect(loginPage.locator('header nav.glass-nav').first()).toBeVisible();

    return await loginPage.evaluate(() => getComputedStyle(document.body).backgroundColor);
  } finally {
    await loginPage.close();
  }
}

test.describe('OAuth callback flow', () => {
  test('successful google callback posts code and X-OAuth-State and redirects to role dashboard', async ({
    page,
    browser,
  }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_FOUNDER);

    let captured = false;
    let capturedBody: { authorization_code?: unknown; consent_accepted?: unknown } | null = null;
    let capturedStateHeader: string | undefined;

    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON() as {
          authorization_code?: unknown;
          consent_accepted?: unknown;
        };
        capturedStateHeader = route.request().headers()['x-oauth-state'];
        captured = true;
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            access_token: OAUTH_CRED,
            token_type: 'bearer',
            user: {
              id: 42,
              email: 'founder@example.com',
              full_name: 'Bilal Ahmed',
              role: 'founder',
              email_verified: true,
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/users/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 42,
            email: 'founder@example.com',
            full_name: 'Bilal Ahmed',
            role: 'founder',
            email_verified: true,
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=valid-state-1234567890');

    await expect.poll(() => captured).toBe(true);
    expect(capturedBody).toEqual({
      authorization_code: 'auth-code-999',
      consent_accepted: true,
    });
    expect(capturedStateHeader).toBe('valid-state-1234567890');
    await expect(page).toHaveURL(/\/founder\/dashboard$/);
    await page.waitForLoadState('load');
    await expect(page.locator('header nav.glass-nav').first()).toBeVisible();

    const oauthBodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const oauthHtmlBgImage = await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundImage
    );
    const passwordBodyBg = await measurePasswordLoginDashboardBg(browser);
    expect(oauthBodyBg).toBe(passwordBodyBg);
    expect(oauthHtmlBgImage).not.toBe('none');
  });

  test('google callback with remember false stores session in sessionStorage only', async ({
    page,
  }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_NO_REMEMBER);

    let captured = false;
    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            access_token: OAUTH_CRED,
            token_type: 'bearer',
            user: {
              id: 42,
              email: 'founder@example.com',
              full_name: 'Bilal Ahmed',
              role: 'founder',
              email_verified: true,
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/users/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 42,
            email: 'founder@example.com',
            full_name: 'Bilal Ahmed',
            role: 'founder',
            email_verified: true,
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=valid-state-1234567890');

    await expect.poll(() => captured).toBe(true);
    await expect(page).toHaveURL(/\/founder\/dashboard$/);

    const storageState = await page.evaluate(() => ({
      sessionCred: window.sessionStorage.getItem('carnet_token'),
      sessionUser: window.sessionStorage.getItem('carnet_user'),
      localCred: window.localStorage.getItem('carnet_token'),
      localUser: window.localStorage.getItem('carnet_user'),
      localRemember: window.localStorage.getItem('carnet_remember'),
    }));

    expect(storageState.sessionCred).toBe(OAUTH_CRED);
    expect(storageState.sessionUser).toBeTruthy();
    expect(storageState.localCred).toBeNull();
    expect(storageState.localUser).toBeNull();
    expect(storageState.localRemember).toBeNull();
  });

  test('state mismatch shows expired message and sends no POST', async ({ page }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_FOUNDER);

    let postSent = false;
    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        postSent = true;
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=wrong-state-000');

    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Sign-in session expired. Please try again.'
    );
    expect(postSent).toBe(false);
  });

  test('error=access_denied shows cancelled message with link to /login', async ({ page }) => {
    await page.goto('/auth/callback/google?error=access_denied');

    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Sign-in was cancelled.'
    );
    await expect(page.getByRole('link', { name: 'Back to sign in', exact: true })).toHaveAttribute(
      'href',
      '/login'
    );
  });

  test('409 response displays backend detail in alert', async ({ page }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_FOUNDER);

    let captured = false;
    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'OAuth email belongs to another role' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=valid-state-1234567890');

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'OAuth email belongs to another role'
    );
  });

  test('409 account_exists response displays role-aware message in alert', async ({ page }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_FOUNDER);

    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            detail: {
              code: 'account_exists',
              role: 'mentor',
              message: 'OAuth email belongs to another role',
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=valid-state-1234567890');

    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'An account with this email already exists as Mentor. Sign in instead, or register here with a different email.'
    );
  });

  test('503 response displays provider unavailable message', async ({ page }) => {
    await seedOAuthPending(page, PENDING_GOOGLE_FOUNDER);

    let captured = false;
    await page.route('**/api/v1/auth/google/founder', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'OAuth provider is temporarily unavailable' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/auth/callback/google?code=auth-code-999&state=valid-state-1234567890');

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Google sign-in is not available right now.'
    );
  });

  test('unknown provider returns a 404 page', async ({ page }) => {
    await page.goto('/auth/callback/unknown-provider');
    await expect(page.getByText(/could not be found|404|not found/i).first()).toBeVisible();
  });
});
