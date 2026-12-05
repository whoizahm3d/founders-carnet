import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'verify', 'code'].join('-');
const UNVERIFIED_USER = JSON.stringify({
  id: 1,
  email: 'ali@example.com',
  role: 'founder',
  fullName: 'Ali Ahmad',
  emailVerified: false,
});

async function injectUnverifiedSession(page: Page) {
  await page.addInitScript(
    ([token, user]) => {
      window.sessionStorage.setItem('carnet_token', token as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [TOKEN, UNVERIFIED_USER]
  );

  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'ali@example.com',
        role: 'founder',
        full_name: 'Ali Ahmad',
        email_verified: false,
      }),
    })
  );
}

test.describe('6-digit email verification code flow', () => {
  test('verifies 6-digit code successfully', async ({ page }) => {
    await injectUnverifiedSession(page);

    let capturedCode = '';
    await page.route('**/api/v1/auth/verify-email/code', async (route) => {
      const body = route.request().postDataJSON() as { code?: string };
      capturedCode = body.code ?? '';
      await route.fulfill({ status: 204 });
    });

    await page.goto('/verify-email');

    const input = page.getByLabel('6-digit verification code');
    await expect(input).toHaveAttribute('inputmode', 'numeric');
    await expect(input).toHaveAttribute('autocomplete', 'one-time-code');

    await input.fill('482910');
    await page.getByRole('button', { name: 'Verify email' }).click();

    await expect.poll(() => capturedCode).toBe('482910');
    await expect(page.getByRole('status').filter({ hasText: 'Your email address has been verified.' })).toBeVisible();
  });

  test('wrong code shows error alert', async ({ page }) => {
    await injectUnverifiedSession(page);

    await page.route('**/api/v1/auth/verify-email/code', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Verification code is invalid or expired.' }),
      });
    });

    await page.goto('/verify-email');
    await page.getByLabel('6-digit verification code').fill('111111');
    await page.getByRole('button', { name: 'Verify email' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Verification code is invalid or expired.' })).toBeVisible();
  });

  test('expired code shows error alert', async ({ page }) => {
    await injectUnverifiedSession(page);

    await page.route('**/api/v1/auth/verify-email/code', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Verification code is invalid or expired.' }),
      });
    });

    await page.goto('/verify-email');
    await page.getByLabel('6-digit verification code').fill('654321');
    await page.getByRole('button', { name: 'Verify email' }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Verification code is invalid or expired.' })).toBeVisible();
  });

  test('resend starts visible 60s cooldown timer', async ({ page }) => {
    await injectUnverifiedSession(page);

    let resendCalls = 0;
    await page.route('**/api/v1/auth/verify-email/code/resend', async (route) => {
      resendCalls += 1;
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Verification email sent.' }),
      });
    });

    await page.goto('/verify-email');
    const resendBtn = page.getByRole('button', { name: 'Resend code' });
    await resendBtn.click();

    await expect.poll(() => resendCalls).toBe(1);
    const cooldownBtn = page.getByRole('button', { name: /Resend code \(\d+s\)/ });
    await expect(cooldownBtn).toBeDisabled();
  });
});
