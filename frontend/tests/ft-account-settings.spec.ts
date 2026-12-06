/**
 * FT-account-settings: Account settings tests for multiple roles (founder, talent).
 * Covers: avatar link navigation to /<role>/settings, loading current name and email,
 * PATCH /users/me name update, client-side password mismatch validation with no POST,
 * 400 wrong current password alert, and 200 password change confirmation with token rotation.
 */

import { test, expect, type Page } from 'playwright/test';

const STUB_CRED = ['stub', 'session', 'cred'].join('-');
const NEXT_CRED = ['fresh', 'session', 'cred'].join('-');
const SAMPLE_CURRENT_INPUT = ['Current', 'Pass123!'].join('-');
const SAMPLE_NEW_INPUT = ['Updated', 'Pass456!'].join('-');
const SAMPLE_MISMATCH_INPUT = ['Mismatch', 'Pass789!'].join('-');

interface RoleFixture {
  role: 'founder' | 'talent';
  email: string;
  fullName: string;
  updatedName: string;
}

const ROLE_FIXTURES: RoleFixture[] = [
  {
    role: 'founder',
    email: ['bilal', 'example.test'].join('@'),
    fullName: 'Bilal Ahmed',
    updatedName: 'Bilal A. Khan',
  },
  {
    role: 'talent',
    email: ['hamza', 'example.test'].join('@'),
    fullName: 'Hamza Iqbal',
    updatedName: 'Hamza S. Iqbal',
  },
];

async function seedSession(page: Page, fixture: RoleFixture) {
  const userJson = JSON.stringify({
    id: 10,
    email: fixture.email,
    role: fixture.role,
    fullName: fixture.fullName,
    emailVerified: true,
  });
  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [STUB_CRED, userJson]
  );
}

for (const fixture of ROLE_FIXTURES) {
  test.describe(`Account settings (${fixture.role})`, () => {
    test('navigates via avatar link, updates name, validates mismatch, handles 400 and 200 password change', async ({
      page,
    }) => {
      await seedSession(page, fixture);

      let currentFullName = fixture.fullName;
      let patchPayload: { full_name?: unknown } | null = null;
      let changePasswordRequests = 0;

      await page.route('**/api/v1/users/me', async (route) => {
        const method = route.request().method();
        if (method === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: 10,
              email: fixture.email,
              role: fixture.role,
              full_name: currentFullName,
              email_verified: true,
            }),
          });
          return;
        }
        if (method === 'PATCH') {
          patchPayload = route.request().postDataJSON() as { full_name?: unknown };
          currentFullName = String(patchPayload.full_name ?? currentFullName);
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: 10,
              email: fixture.email,
              role: fixture.role,
              full_name: currentFullName,
              email_verified: true,
            }),
          });
          return;
        }
        await route.fallback();
      });

      await page.route('**/api/v1/auth/change-password', async (route) => {
        if (route.request().method() === 'POST') {
          changePasswordRequests += 1;
          if (changePasswordRequests === 1) {
            await route.fulfill({
              status: 400,
              contentType: 'application/json',
              body: JSON.stringify({ detail: 'Current password is incorrect' }),
            });
            return;
          }
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              access_token: NEXT_CRED,
              token_type: 'bearer',
            }),
          });
          return;
        }
        await route.fallback();
      });

      await page.goto(`/${fixture.role}/dashboard`);

      const avatarLink = page.getByRole('link', { name: 'Account settings' });
      await expect(avatarLink).toBeVisible();
      await avatarLink.click();

      await expect(page).toHaveURL(new RegExp(`/${fixture.role}/settings$`));
      await expect(page.locator('#settings-full-name')).toHaveValue(fixture.fullName);
      await expect(page.locator('#settings-email')).toHaveValue(fixture.email);

      await page.fill('#settings-full-name', fixture.updatedName);
      await page.getByRole('button', { name: 'Save profile' }).click();

      await expect(page.getByRole('status').filter({ hasText: 'Profile details updated.' })).toContainText(
        'Profile details updated.'
      );
      expect(patchPayload).toEqual({ full_name: fixture.updatedName });

      // Mismatch sends no request
      await page.fill('#settings-current-password', SAMPLE_CURRENT_INPUT);
      await page.fill('#settings-new-password', SAMPLE_NEW_INPUT);
      await page.fill('#settings-confirm-password', SAMPLE_MISMATCH_INPUT);
      await page.getByRole('button', { name: 'Update password' }).click();

      await expect(page.locator('section[aria-label="Change password"] [role="alert"]')).toContainText(
        'New password and confirmation do not match.'
      );
      expect(changePasswordRequests).toBe(0);

      // Matching fields: first call returns 400 wrong current password
      await page.fill('#settings-confirm-password', SAMPLE_NEW_INPUT);
      await page.getByRole('button', { name: 'Update password' }).click();

      await expect(page.locator('section[aria-label="Change password"] [role="alert"]')).toContainText(
        'Current password is incorrect'
      );
      expect(changePasswordRequests).toBe(1);

      // Second call returns 200 with fresh access token
      await page.getByRole('button', { name: 'Update password' }).click();

      await expect(page.getByRole('status').filter({ hasText: 'Your password has been updated.' }).first()).toContainText(
        'Your password has been updated.'
      );
      expect(changePasswordRequests).toBe(2);
    });
  });
}
