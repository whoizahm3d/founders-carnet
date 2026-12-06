import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'landing', 'session'].join('-');

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
    hasPhoto: false,
  });

  await page.addInitScript(
    ([cred, user]) => {
      if (!window.sessionStorage.getItem('carnet_signed_out_test')) {
        window.sessionStorage.setItem('carnet_token', cred as string);
        window.sessionStorage.setItem('carnet_user', user as string);
      }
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
        email_verified: true,
        has_photo: false,
      }),
    })
  );

  await page.route('**/api/v1/auth/logout', (route) =>
    route.fulfill({ status: 204, body: '' })
  );

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
}

test.describe('Landing and register behavior for signed-in users', () => {
  test('signed-in founder sees Dashboard/Sign out in nav and role-switch dialog when clicking Join as Job seeker', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderSession(page);

    await page.goto('/');

    // Nav shows Dashboard and Sign out instead of Sign in / Create account
    await expect(page.locator('header nav').getByRole('button', { name: 'Dashboard' })).toBeVisible();
    await expect(page.locator('header nav').getByRole('button', { name: 'Sign out' })).toBeVisible();

    // Clicking Join as Job seeker opens confirmation dialog
    await page.getByRole('button', { name: /Join as Job seeker/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "You're signed in as Bilal Ahmed (Startup founder). To join as Job seeker, sign out first."
    );
    await expect(dialog.getByRole('button', { name: 'Go to my dashboard' })).toBeVisible();

    // Mark flag so initScript does not re-seed after sign out navigation
    await page.evaluate(() => window.sessionStorage.setItem('carnet_signed_out_test', '1'));
    await dialog.getByRole('button', { name: 'Sign out and continue' }).click();

    await expect(page).toHaveURL(/\/register\?role=talent$/);
    await expect(page.getByLabel('Select your role')).toHaveValue('talent');
  });

  test('signed-out visitor clicking Join as Job seeker goes straight to /register with talent preselected', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await page.getByRole('button', { name: /Join as Job seeker/i }).click();
    await expect(page).toHaveURL(/\/register\?role=talent$/);
    await expect(page.getByLabel('Select your role')).toHaveValue('talent');
  });
});
