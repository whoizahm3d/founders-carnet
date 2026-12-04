/**
 * FT-roles-states: Empty and Error (502 + Try again) state coverage across all five role dashboards.
 * Roles: founder, talent, mentor, investor, admin.
 * All alert assertions are scoped to `main [role="alert"]` to avoid matching `#__next-route-announcer__`.
 */

import { test, expect, type Page } from 'playwright/test';

type RoleKey = 'founder' | 'talent' | 'mentor' | 'investor' | 'admin';

async function setupRoleSession(page: Page, role: RoleKey) {
  const token = ['stub', role, 'states'].join('-');
  const userObj = {
    id: 100,
    email: `${role}@carnet.pk`,
    role,
    fullName: `Test ${role}`,
    emailVerified: true,
  };

  await page.addInitScript(
    ([t, u]) => {
      window.sessionStorage.setItem('carnet_token', t as string);
      window.sessionStorage.setItem('carnet_user', u as string);
      window.localStorage.setItem('carnet_token', t as string);
      window.localStorage.setItem('carnet_user', u as string);
    },
    [token, JSON.stringify(userObj)]
  );

  await page.route('**/api/v1/users/me', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 100,
        email: `${role}@carnet.pk`,
        role,
        full_name: `Test ${role}`,
        email_verified: true,
      }),
    });
  });
}

test.describe('All five role dashboards empty and 502 error states', () => {
  test('founder dashboard shows onboarding empty state and 502 error with Try again', async ({
    page,
  }) => {
    await setupRoleSession(page, 'founder');

    await page.route('**/api/v1/founders/me/startups', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.goto('/founder/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);

    // Now stub 502 on main endpoint
    await page.unroute('**/api/v1/founders/me/startups');
    await page.route('**/api/v1/founders/me/startups', (route) => {
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Upstream failure' }),
      });
    });

    await page.reload();
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  });

  test('talent dashboard shows empty states and 502 error with Try again', async ({ page }) => {
    await setupRoleSession(page, 'talent');

    await page.route('**/api/v1/talent/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
    );
    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/talent/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);

    // Stub 502 on matching & jobs
    await page.unroute('**/api/v1/matching/me');
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"detail":"Bad gateway"}' })
    );
    await page.unroute('**/api/v1/jobs?*');
    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"detail":"Bad gateway"}' })
    );

    await page.reload();
    await page.getByRole('button', { name: 'Active dashboard', exact: true }).click();
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  });

  test('mentor dashboard shows empty state and 502 error with Try again', async ({ page }) => {
    await setupRoleSession(page, 'mentor');

    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/mentor/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);

    await page.unroute('**/api/v1/matching/me');
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"detail":"Bad gateway"}' })
    );

    await page.reload();
    await page.getByRole('button', { name: 'Active dashboard', exact: true }).click();
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  });

  test('investor dashboard shows empty state and 502 error with Try again', async ({ page }) => {
    await setupRoleSession(page, 'investor');

    await page.route('**/api/v1/matching/me/profile', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
    );
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );

    await page.goto('/investor/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);

    await page.unroute('**/api/v1/matching/me');
    await page.route('**/api/v1/matching/me', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"detail":"Bad gateway"}' })
    );

    await page.reload();
    await page.getByRole('button', { name: 'Active dashboard', exact: true }).click();
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  });

  test('admin dashboard shows empty states and 502 error with Try again', async ({ page }) => {
    await setupRoleSession(page, 'admin');

    await page.route('**/api/v1/admin/startups/verification-queue', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/admin/verification/review-queue', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/admin/appeals', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/admin/verification/decisions*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.route('**/api/v1/admin/stats', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          users_by_role: { founder: 0, talent: 0, mentor: 0, investor: 0, admin: 0 },
          pending_verification_queue: 0,
          pending_appeals: 0,
          decisions_last_7_days: 0,
        }),
      })
    );

    await page.goto('/admin/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main [role="alert"]')).toHaveCount(0);

    await page.unroute('**/api/v1/admin/startups/verification-queue');
    await page.route('**/api/v1/admin/startups/verification-queue', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: '{"detail":"Bad gateway"}' })
    );

    await page.reload();
    await expect(page.locator('main [role="alert"]').first()).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: 'Try again' }).first()).toBeVisible();
  });
});
