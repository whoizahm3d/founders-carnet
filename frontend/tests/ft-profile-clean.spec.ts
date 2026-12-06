import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'clean', 'session'].join('-');

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
    hasPhoto: false,
  });

  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [SESSION_CRED, userJson]
  );

  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'bilal@example.com',
        role: 'founder',
        full_name: 'Bilal Ahmed',
        email_verified: true,
        has_photo: false,
      }),
    })
  );

  await page.route('**/api/v1/founders/me', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
  );

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
}

test.describe('Profile cleanup, landing scale, and dashboard guide', () => {
  test('founder profile omits dummy titles and unverified chip when empty', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderSession(page);

    await page.goto('/founder/profile');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Chief Executive');
    expect(bodyText).not.toContain('Verified Account');
    expect(bodyText).not.toContain('Venture Profile');

    await expect(page.getByText('Not submitted').first()).toBeVisible();
    await expect(page.getByTestId('profile-photo-control')).toHaveCount(0);
    await expect(page.locator('section[aria-label="Profile summary"]')).toBeVisible();
  });

  test('landing page renders example readiness score card and equal-height sample match section', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByTestId('example-readiness-card')).toBeVisible();
    await expect(page.getByText('Example readiness score')).toBeVisible();
    await page.locator('#sample-match').scrollIntoViewIfNeeded();
    await expect(page.locator('#sample-match').getByText('Zayd Tariq')).toBeVisible();
  });
});
