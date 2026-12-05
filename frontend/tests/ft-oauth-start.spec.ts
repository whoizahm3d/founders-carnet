/**
 * FT-oauth-start: OAuth initiation tests on /register.
 * Covers: provider buttons disabled until role and consent are set, and clicking Google
 * with a stubbed state response writes carnet_oauth_pending and navigates to accounts.google.com.
 */

import { test, expect } from 'playwright/test';

test.describe('OAuth sign-in initiation', () => {
  test('register provider buttons are disabled until role and consent are set', async ({ page }) => {
    await page.goto('/register');

    const linkedinBtn = page.getByRole('button', { name: 'Continue with LinkedIn', exact: true });
    const googleBtn = page.getByRole('button', { name: 'Google', exact: true });
    const githubBtn = page.getByRole('button', { name: 'GitHub', exact: true });

    await expect(linkedinBtn).toBeDisabled();
    await expect(googleBtn).toBeDisabled();
    await expect(githubBtn).toBeDisabled();

    await page.locator('#consent-checkbox').click();

    await expect(linkedinBtn).toBeEnabled();
    await expect(googleBtn).toBeEnabled();
    await expect(githubBtn).toBeEnabled();
  });

  test('clicking Google writes carnet_oauth_pending and navigates to accounts.google.com', async ({
    page,
  }) => {
    test.skip(
      !process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,
      'NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID is unset'
    );

    let stateCaptured = false;
    await page.route('**/api/v1/auth/google/state', async (route) => {
      if (route.request().method() === 'GET') {
        stateCaptured = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            state: 'stubbed-google-state-xyz',
            expires_at: '2026-12-01T08:00:00Z',
          }),
        });
        return;
      }
      await route.fallback();
    });

    let googleNavCaptured = false;
    let googleUrl = '';
    await page.route('https://accounts.google.com/**', async (route) => {
      googleNavCaptured = true;
      googleUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html><body>Stubbed Google Auth</body></html>',
      });
    });

    await page.goto('/register');
    await page.locator('#consent-checkbox').click();
    await page.getByRole('button', { name: 'Google', exact: true }).click();

    await expect.poll(() => stateCaptured).toBe(true);
    await expect.poll(() => googleNavCaptured).toBe(true);

    expect(googleUrl).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(googleUrl).toContain('state=stubbed-google-state-xyz');
    expect(googleUrl).toContain('prompt=select_account');

    const storedPending = await page.evaluate(() =>
      window.sessionStorage.getItem('carnet_oauth_pending')
    );
    expect(storedPending).toBeTruthy();
    expect(JSON.parse(storedPending as string)).toEqual({
      provider: 'google',
      role: 'founder',
      state: 'stubbed-google-state-xyz',
    });
  });
});
