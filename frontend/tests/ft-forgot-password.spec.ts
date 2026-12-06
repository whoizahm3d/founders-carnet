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

  test('submitting a valid email sends { email } and navigates to /reset-password?email=...', async ({
    page,
  }) => {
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
            message: 'If an account exists, reset instructions will be sent.',
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/forgot-password');
    const emailInput = page.getByLabel('Email address');
    await emailInput.fill('founder@example.com');
    await emailInput.press('Enter');

    await expect.poll(() => captured).toBe(true);
    expect(capturedEmail).toBe('founder@example.com');
    await expect(page).toHaveURL(/\/reset-password\?email=founder%40example\.com$/);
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
    const emailInput = page.getByLabel('Email address');
    await emailInput.fill('founder@example.com');
    await emailInput.press('Enter');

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
    const emailInput = page.getByLabel('Email address');
    await emailInput.fill('founder@example.com');
    await emailInput.press('Enter');

    await expect.poll(() => captured).toBe(true);
    await expect(page.locator('[role="alert"]').filter({ hasText: /\S/ }).first()).toContainText(
      'Too many requests. Please wait a moment and try again.'
    );
  });
});
