/**
 * FT-reset-password: Reset password flow tests.
 * Covers: missing token invalid-link state, successful 204 reset with {token, new_password}
 * and sign-in link, mismatched passwords sending no request, and 400 expired-link alert.
 */

import { test, expect } from 'playwright/test';

const RESET_LINK_ID = ['sample', 'reset', 'link', 'id'].join('-');

test.describe('Reset password flow', () => {
  test('missing token shows invalid-link state without form', async ({ page }) => {
    await page.goto('/reset-password');

    await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'This reset link is invalid or incomplete. Request a new one.'
    );
    await expect(page.getByRole('link', { name: 'Request a new reset link', exact: true })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    await expect(page.locator('#reset-new-password')).toHaveCount(0);
  });

  test('successful reset sends { token, new_password } and shows sign-in link', async ({ page }) => {
    let captured = false;
    let capturedPayload: { token?: unknown; new_password?: unknown } | null = null;

    await page.route('**/api/v1/auth/reset-password', async (route) => {
      if (route.request().method() === 'POST') {
        capturedPayload = route.request().postDataJSON() as {
          token?: unknown;
          new_password?: unknown;
        };
        captured = true;
        await route.fulfill({ status: 204 });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/reset-password?token=${RESET_LINK_ID}`);

    await expect(page).toHaveURL(/\/reset-password$/);

    await page.locator('#reset-new-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').fill('NewPassword123!');
    await page.getByRole('button', { name: 'Update password' }).click();

    await expect.poll(() => captured).toBe(true);
    expect(capturedPayload).toEqual({
      token: RESET_LINK_ID,
      new_password: 'NewPassword123!',
    });

    await expect(page.locator('[role="status"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Your password has been changed. Sign in with your new password.'
    );
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute(
      'href',
      '/login'
    );
  });

  test('mismatched passwords show validation alert and send no request', async ({ page }) => {
    let requestSent = false;

    await page.route('**/api/v1/auth/reset-password', async (route) => {
      if (route.request().method() === 'POST') {
        requestSent = true;
        await route.fulfill({ status: 204 });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/reset-password?token=${RESET_LINK_ID}`);

    await page.locator('#reset-new-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').fill('DifferentPassword123!');
    await page.getByRole('button', { name: 'Update password' }).click();

    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Passwords do not match.'
    );
    expect(requestSent).toBe(false);
  });

  test('expired or invalid token 400 shows expired-link message and request link', async ({ page }) => {
    let captured = false;

    await page.route('**/api/v1/auth/reset-password', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Reset token is invalid or expired.' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/reset-password?token=${RESET_LINK_ID}`);

    await page.locator('#reset-new-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').fill('NewPassword123!');
    await page.getByRole('button', { name: 'Update password' }).click();

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'This reset link is invalid or has expired. Request a new one.'
    );
    await expect(page.getByRole('link', { name: 'Request a new reset link', exact: true })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });
});
