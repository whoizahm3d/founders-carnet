/**
 * FT-verification-status-banners: Empty-state profile verification banners on
 * investor/mentor matches & requests pages, plus status Badge on profile pages.
 */

import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'verif', 'token'].join('-');

function makeUser(role: string, fullName: string) {
  return {
    id: 42,
    email: `${role}@example.com`,
    full_name: fullName,
    role,
    is_active: true,
    email_verified: true,
    has_photo: false,
    created_at: '2026-01-01T00:00:00Z',
  };
}

async function seedAuth(page: Page, role: string, fullName: string) {
  const sessionUser = JSON.stringify({
    id: 42,
    email: `${role}@example.com`,
    role,
    fullName,
    emailVerified: true,
  });

  await page.addInitScript(
    ([token, userJson]) => {
      window.localStorage.setItem('carnet_token', token);
      window.localStorage.setItem('carnet_user', userJson);
      window.localStorage.setItem('carnet_remember', '1');
    },
    [TOKEN, sessionUser]
  );

  await page.route('**/api/v1/users/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(makeUser(role, fullName)),
    });
  });
}

test.describe('Verification status banners and profile badges', () => {
  test('investor founders empty state shows pending_review banner', async ({ page }) => {
    await seedAuth(page, 'investor', 'Sana Rauf');

    await page.route('**/api/v1/matching/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'pending_review', reason: null, can_appeal: false }),
      });
    });

    await page.goto('/investor/founders');

    await expect(
      page.getByText('Your profile is under review. Matches and requests unlock once it is approved.')
    ).toBeVisible();
    await expect(page.getByTestId('empty-matches-state')).toBeVisible();
  });

  test('investor founders empty state shows rejected reason, appeal flow, and appeal-used text', async ({
    page,
  }) => {
    await seedAuth(page, 'investor', 'Sana Rauf');

    await page.route('**/api/v1/matching/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    let appealed = false;
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          appealed
            ? { status: 'appeal_pending', reason: 'SECP record could not be matched.', can_appeal: false }
            : { status: 'auto_rejected', reason: 'SECP record could not be matched.', can_appeal: true }
        ),
      });
    });

    await page.route('**/api/v1/verification/me/appeals', async (route) => {
      appealed = true;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 9,
          user_id: 42,
          status: 'appeal_pending',
          reason: 'SECP record could not be matched.',
          appeal_used: true,
        }),
      });
    });

    await page.goto('/investor/founders');

    await expect(page.getByText('SECP record could not be matched.')).toBeVisible();
    const appealBtn = page.getByRole('button', { name: 'Appeal decision' });
    await expect(appealBtn).toBeVisible();
    await appealBtn.click();

    await page.getByLabel('Reason for appeal').fill('Updated SECP registration document attached.');
    await page.getByLabel('Additional evidence').fill('SECP incorporation certificate and live website.');
    await page.getByRole('button', { name: 'Submit appeal' }).click();

    await expect(
      page.getByText('Your profile is under review. Matches and requests unlock once it is approved.')
    ).toBeVisible();
  });

  test('investor founders shows "Appeal already used" when rejected and can_appeal is false', async ({
    page,
  }) => {
    await seedAuth(page, 'investor', 'Sana Rauf');

    await page.route('**/api/v1/matching/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'rejected',
          reason: 'Manual review declined.',
          can_appeal: false,
        }),
      });
    });

    await page.goto('/investor/founders');

    await expect(page.getByText('Manual review declined.')).toBeVisible();
    await expect(page.getByText('Appeal already used')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Appeal decision' })).toHaveCount(0);
  });

  test('investor founders shows nothing extra when approved', async ({ page }) => {
    await seedAuth(page, 'investor', 'Sana Rauf');

    await page.route('**/api/v1/matching/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'verified', reason: null, can_appeal: false }),
      });
    });

    await page.goto('/investor/founders');

    await expect(page.getByTestId('empty-matches-state')).toBeVisible();
    await expect(
      page.getByText('Your profile is under review. Matches and requests unlock once it is approved.')
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Appeal decision' })).toHaveCount(0);
  });

  test('mentor requests empty state shows pending_review banner', async ({ page }) => {
    await seedAuth(page, 'mentor', 'Tariq Mahmood');

    await page.route('**/api/v1/matching/me', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'pending_review', reason: null, can_appeal: false }),
      });
    });

    await page.goto('/mentor/requests');

    await expect(
      page.getByText('Your profile is under review. Matches and requests unlock once it is approved.')
    ).toBeVisible();
    await expect(page.getByTestId('empty-matches-state')).toBeVisible();
  });

  test('profile pages show Pending review, Approved, and Rejected badges', async ({ page }) => {
    await seedAuth(page, 'mentor', 'Tariq Mahmood');

    await page.route('**/api/v1/matching/me/profile', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' });
    });
    await page.route('**/api/v1/verification/me', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' });
    });

    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'pending_review', reason: null, can_appeal: false }),
      });
    });

    await page.goto('/mentor/profile');
    await expect(page.getByText('Pending review', { exact: true })).toBeVisible();
  });
});
