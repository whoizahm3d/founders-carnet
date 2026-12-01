/**
 * FT-forgot-password: Forgot password flow tests.
 * Covers: login link navigation to /forgot-password, forgot success generic message & payload,
 * 503 service unavailable alert, and 429 rate limit alert.
 */

import { test, expect } from 'playwright/test';

test.describe('Forgot password flow', () => {
  test('login page link navigates to /forgot-password', async ({ page }) => {
    await page.goto('/login');
    const forgotLink = page.getByRole('link', { name: 'Forgot password?', exact: true });
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  });

  test('submitting a valid email sends { email } and displays the generic 202 message', async ({ page }) => {
    let captured = false;
    let capturedEmail: unknown = null;

    await page.route('**/api/v1/auth/forgot-password', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { email?: unknown };
        capturedEmail = body?.email;
        captured = true;
        await route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'If an account exists for that email, a password reset link has been sent.',
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/forgot-password');
    await page.getByLabel('Email address').fill('founder@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();

    await expect.poll(() => captured).toBe(true);
    expect(capturedEmail).toBe('founder@example.com');

    await expect(page.locator('[role="status"]').filter({ hasText: /\S/ }).first()).toContainText(
      'If an account exists for that email, a password reset link has been sent.'
    );
    await expect(page.getByRole('link', { name: 'Back to sign in', exact: true })).toBeVisible();
  });

  test('shows unavailable alert when backend returns 503', async ({ page }) => {
    let captured = false;

    await page.route('**/api/v1/auth/forgot-password', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Password reset email is not configured' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/forgot-password');
    await page.getByLabel('Email address').fill('founder@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Password reset by email is not available right now. Please try again later.'
    );
  });

  test('shows rate limit alert when backend returns 429', async ({ page }) => {
    let captured = false;

    await page.route('**/api/v1/auth/forgot-password', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Rate limit exceeded' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/forgot-password');
    await page.getByLabel('Email address').fill('founder@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Too many requests. Please wait a moment and try again.'
    );
  });
});
