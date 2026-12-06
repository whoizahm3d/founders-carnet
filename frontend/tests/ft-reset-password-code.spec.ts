import { test, expect } from 'playwright/test';

test.describe('Reset password by 6-digit code', () => {
  test('resets password with 6-digit code and shows sign-in link', async ({ page }) => {
    let capturedPayload: { email?: string; code?: string; new_password?: string } | null = null;
    await page.route('**/api/v1/auth/reset-password/code', async (route) => {
      capturedPayload = route.request().postDataJSON() as {
        email?: string;
        code?: string;
        new_password?: string;
      };
      await route.fulfill({ status: 204 });
    });

    await page.goto('/reset-password?email=founder%40example.com');

    const codeInput = page.getByLabel('6-digit reset code');
    await expect(codeInput).toHaveAttribute('inputmode', 'numeric');
    await expect(codeInput).toHaveAttribute('autocomplete', 'one-time-code');

    await codeInput.fill('314159');
    await page.locator('#reset-new-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').press('Enter');

    await expect.poll(() => capturedPayload).toEqual({
      email: 'founder@example.com',
      code: '314159',
      new_password: 'NewPassword123!',
    });

    await expect(
      page.getByRole('status').filter({ hasText: 'Your password has been changed. Sign in with your new password.' })
    ).toBeVisible();
  });

  test('wrong or expired code shows 400 error alert and resend starts cooldown', async ({ page }) => {
    await page.route('**/api/v1/auth/reset-password/code', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Reset code is invalid or expired.' }),
      });
    });

    let resendCalls = 0;
    await page.route('**/api/v1/auth/forgot-password', async (route) => {
      resendCalls += 1;
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'If an account exists, reset instructions will be sent.' }),
      });
    });

    await page.goto('/reset-password?email=founder%40example.com');
    await page.getByLabel('6-digit reset code').fill('000000');
    await page.locator('#reset-new-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').fill('NewPassword123!');
    await page.locator('#reset-confirm-password').press('Enter');

    await expect(
      page.getByRole('alert').filter({ hasText: 'Reset code is invalid or expired.' })
    ).toBeVisible();

    await page.getByRole('button', { name: 'Resend code' }).click();
    await expect.poll(() => resendCalls).toBe(1);
    await expect(page.getByRole('button', { name: /Resend code \(\d+s\)/ })).toBeDisabled();
  });
});
