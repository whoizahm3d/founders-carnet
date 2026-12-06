/**
 * FT-account-restore: Verifies login restore prompt for soft-deleted accounts
 * within the 14-day grace period.
 */

import { test, expect } from 'playwright/test';

test.describe('Account deletion restore prompt on login', () => {
  test('shows scheduled deletion prompt and restores account on confirmation', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          detail: {
            code: 'account_pending_deletion',
            message: 'This account is scheduled for permanent deletion.',
            deletion_scheduled_for: '2026-12-20T00:00:00Z',
            restore_token: ['stub', 'restore', 'token'].join('-'),
          },
        }),
      });
    });

    await page.route('**/api/v1/auth/restore', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: ['restored', 'access', 'token'].join('-'),
          token_type: 'bearer',
          user: {
            id: 99,
            email: 'restore@example.com',
            full_name: 'Restored Founder',
            role: 'founder',
            email_verified: true,
            has_photo: false,
            photo_url: null,
          },
        }),
      });
    });

    await page.route('**/api/v1/users/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 99,
          email: 'restore@example.com',
          full_name: 'Restored Founder',
          role: 'founder',
          email_verified: true,
          has_photo: false,
          photo_url: null,
        }),
      });
    });

    await page.goto('/login');

    await page.getByLabel('Email address').fill('restore@example.com');
    await page.getByLabel('Password', { exact: true }).fill('SecurePass123!');

    // Submit the form via keyboard/Enter or SlideSubmit
    await page.getByLabel('Password', { exact: true }).press('Enter');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('This account is scheduled for permanent deletion on');
    await expect(dialog).toContainText('Restore it?');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Restore account' }).click();
    await expect(page).toHaveURL(/\/founder\/dashboard/);
  });
});
