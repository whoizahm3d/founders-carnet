/**
 * FT-verify-banner: Dashboard email verification banner tests.
 * Covers: banner shown when email_verified is false, hidden when true,
 * and Resend button sends POST /auth/resend-verification and displays sent text.
 */

import { test, expect } from 'playwright/test';

const SESSION_CRED = ['stub', 'founder', 'session'].join('-');

async function seedFounderSession(page: import('playwright/test').Page, verified: boolean) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: verified,
  });

  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [SESSION_CRED, userJson]
  );
}

test.describe('Dashboard email verification banner', () => {
  test('banner is shown when email_verified is false and resend sends POST', async ({ page }) => {
    await seedFounderSession(page, false);

    await page.route('**/api/v1/users/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 1,
            email: 'bilal@example.com',
            role: 'founder',
            full_name: 'Bilal Ahmed',
            email_verified: false,
          }),
        });
        return;
      }
      await route.fallback();
    });

    let resendCaptured = false;
    await page.route('**/api/v1/auth/resend-verification', async (route) => {
      if (route.request().method() === 'POST') {
        resendCaptured = true;
        await route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Verification email sent.' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/dashboard');

    const banner = page
      .locator('[role="status"]')
      .filter({ hasText: 'Verify your email to keep your account recoverable.' })
      .first();
    await expect(banner).toBeVisible();

    await banner.getByRole('button', { name: 'Resend', exact: true }).click();
    await expect.poll(() => resendCaptured).toBe(true);
    await expect(banner).toContainText('Sent. Check your inbox.');
  });

  test('banner is hidden when email_verified is true', async ({ page }) => {
    await seedFounderSession(page, true);

    await page.route('**/api/v1/users/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 1,
            email: 'bilal@example.com',
            role: 'founder',
            full_name: 'Bilal Ahmed',
            email_verified: true,
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/dashboard');
    await expect(page.getByText('Verify your email to keep your account recoverable.')).toHaveCount(0);
  });
});
