import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'verify', 'code'].join('-');
const UNVERIFIED_USER = JSON.stringify({
  id: 1,
  email: 'ali@example.com',
  role: 'founder',
  fullName: 'Ali Ahmad',
  emailVerified: false,
});

async function injectUnverifiedSession(page: Page, authMethod: 'password' | 'oauth' = 'password') {
  await page.addInitScript(
    ([token, user, method]) => {
      window.sessionStorage.setItem('carnet_token', token as string);
      window.sessionStorage.setItem('carnet_user', user as string);
      window.sessionStorage.setItem('carnet_auth_method', method as string);
    },
    [TOKEN, UNVERIFIED_USER, authMethod]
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
  test('email/password user clears session and redirects to /login with info banner on success', async ({
    page,
  }) => {
    await injectUnverifiedSession(page, 'password');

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
    await input.press('Enter');

    await expect.poll(() => capturedCode).toBe('482910');
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole('status').filter({ hasText: 'Email verified. Sign in to continue.' })
    ).toBeVisible();
  });

  test('OAuth user goes straight to role dashboard after code verification', async ({ page }) => {
    await injectUnverifiedSession(page, 'oauth');

    await page.route('**/api/v1/auth/verify-email/code', async (route) => {
      await route.fulfill({ status: 204 });
    });
    await page.route('**/api/v1/founders/me/startups', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/verify-email');
    const input = page.getByLabel('6-digit verification code');
    await input.fill('482910');
    await input.press('Enter');

    await expect(page).toHaveURL(/\/founder\/dashboard$/);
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
    const input = page.getByLabel('6-digit verification code');
    await input.fill('111111');
    await input.press('Enter');

    await expect(
      page.getByRole('alert').filter({ hasText: 'Verification code is invalid or expired.' })
    ).toBeVisible();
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
    const input = page.getByLabel('6-digit verification code');
    await input.fill('654321');
    await input.press('Enter');

    await expect(
      page.getByRole('alert').filter({ hasText: 'Verification code is invalid or expired.' })
    ).toBeVisible();
  });

  test('resend starts visible 60s cooldown timer and shows 503 error on SMTP failure', async ({
    page,
  }) => {
    await injectUnverifiedSession(page);

    await page.route('**/api/v1/auth/verify-email/code/resend', async (route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'We could not send the email. Try again in a moment.' }),
      });
    });

    await page.goto('/verify-email');
    await page.getByRole('button', { name: 'Resend code' }).click();

    await expect(
      page.getByRole('alert').filter({ hasText: 'We could not send the email. Try again in a moment.' })
    ).toBeVisible();
    await expect(page.getByText('Sent. Check your inbox.')).toHaveCount(0);

    await page.unroute('**/api/v1/auth/verify-email/code/resend');
    await page.route('**/api/v1/auth/verify-email/code/resend', async (route) => {
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Verification email sent.' }),
      });
    });

    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('button', { name: /Resend code \(\d+s\)/ })).toBeDisabled();
  });
});
