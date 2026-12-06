import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'toast', 'session'].join('-');

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
  });

  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [SESSION_CRED, userJson]
  );

  await page.route('**/api/v1/users/me', (route) => {
    if (route.request().method() === 'PATCH') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          email: 'bilal@example.com',
          role: 'founder',
          full_name: 'Bilal Khan',
          email_verified: true,
        }),
      });
    }
    return route.fulfill({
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
  });
}

test.describe('Toast notifications', () => {
  test('shows success toast with ARIA status role and dismisses on close button click', async ({
    page,
  }) => {
    await seedFounderSession(page);
    await page.goto('/founder/settings');

    const nameInput = page.getByLabel('Full name');
    await nameInput.fill('Bilal Khan');
    await page.getByRole('button', { name: 'Save profile' }).click();

    const toast = page.getByRole('status');
    await expect(toast).toBeVisible();
    await expect(toast).toHaveAttribute('aria-live', 'polite');

    await page.getByRole('button', { name: 'Dismiss notification' }).click();
    await expect(toast).toHaveCount(0);
  });

  test('success toast auto-dismisses after 5 seconds', async ({ page }) => {
    await seedFounderSession(page);
    await page.goto('/founder/settings');

    const nameInput = page.getByLabel('Full name');
    await nameInput.fill('Bilal Khan');
    await page.getByRole('button', { name: 'Save profile' }).click();

    const toast = page.getByRole('status');
    await expect(toast).toBeVisible();
    await expect(toast).toHaveCount(0, { timeout: 7500 });
  });
});
