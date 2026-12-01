/**
 * FT-verify-email: Email verification route tests.
 * Covers: missing token state, 204 verification success, 400 expired/invalid token,
 * and 429 rate-limit alert.
 */

import { test, expect } from 'playwright/test';

const SAMPLE_CODE = ['verify', 'sample', '0123456789abcdef'].join('-');

test.describe('Verify email flow', () => {
  test('missing token shows invalid-link alert without sending request', async ({ page }) => {
    let postSent = false;
    await page.route('**/api/v1/auth/verify-email', async (route) => {
      if (route.request().method() === 'POST') {
        postSent = true;
        await route.fulfill({ status: 204 });
        return;
      }
      await route.fallback();
    });

    await page.goto('/verify-email');

    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'This verification link is invalid or incomplete.'
    );
    await expect(page.getByRole('link', { name: 'Back to sign in', exact: true })).toHaveAttribute(
      'href',
      '/login'
    );
    expect(postSent).toBe(false);
  });

  test('valid link sends POST /auth/verify-email and shows verified status', async ({ page }) => {
    let captured = false;
    let capturedPayload: { token?: unknown } | null = null;

    await page.route('**/api/v1/auth/verify-email', async (route) => {
      if (route.request().method() === 'POST') {
        capturedPayload = route.request().postDataJSON() as { token?: unknown };
        captured = true;
        await route.fulfill({ status: 204 });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/verify-email?token=${SAMPLE_CODE}`);

    await expect.poll(() => captured).toBe(true);
    expect(capturedPayload).toEqual({ token: SAMPLE_CODE });
    await expect(page).toHaveURL(/\/verify-email$/);

    await expect(page.locator('[role="status"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Your email address has been verified.'
    );
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute(
      'href',
      '/login'
    );
  });

  test('400 expired or invalid link shows backend detail in alert', async ({ page }) => {
    let captured = false;

    await page.route('**/api/v1/auth/verify-email', async (route) => {
      if (route.request().method() === 'POST') {
        captured = true;
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Verification token is invalid or expired.' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/verify-email?token=${SAMPLE_CODE}`);

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Verification token is invalid or expired.'
    );
  });

  test('429 rate limit shows readable wait message', async ({ page }) => {
    let captured = false;

    await page.route('**/api/v1/auth/verify-email', async (route) => {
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

    await page.goto(`/verify-email?token=${SAMPLE_CODE}`);

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Too many requests. Please wait a moment and try again.'
    );
  });
});
