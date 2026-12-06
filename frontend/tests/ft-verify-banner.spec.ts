import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'founder', 'session'].join('-');

async function seedFounderSession(page: Page, verified: boolean) {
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

  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'bilal@example.com',
        role: 'founder',
        full_name: 'Bilal Ahmed',
        email_verified: verified,
      }),
    })
  );
}

test.describe('Verification gate replaces old banner', () => {
  test('unverified user is redirected to /verify-email instead of seeing dashboard banner', async ({
    page,
  }) => {
    await seedFounderSession(page, false);
    await page.goto('/founder/dashboard');

    await expect(page).toHaveURL(/\/verify-email$/);
    await expect(page.getByText('Verify your email to keep your account recoverable.')).toHaveCount(0);
  });
});
