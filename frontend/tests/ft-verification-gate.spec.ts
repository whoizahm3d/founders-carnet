import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'gate', 'session'].join('-');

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

test.describe('Dashboard email verification hard gate', () => {
  test('unverified user is redirected to /verify-email and sees no dashboard content', async ({
    page,
  }) => {
    await seedFounderSession(page, false);

    await page.goto('/founder/dashboard');

    await expect(page).toHaveURL(/\/verify-email$/);
    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    await expect(page.getByText('Next actions')).toHaveCount(0);
    await expect(page.getByText('Operational summary')).toHaveCount(0);
  });

  test('verified user can access dashboard without verification gate', async ({ page }) => {
    await seedFounderSession(page, true);
    await page.route('**/api/v1/founders/me/startups', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/founder/dashboard');

    await expect(page).toHaveURL(/\/founder\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
