import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'safety', 'session'].join('-');

async function seedFounderDashboard(page: Page) {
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
      if (window.location.pathname !== '/founder/dashboard') return;
      window.__CARNET_INACTIVITY_MS__ = 150;
      window.__CARNET_WARNING_MS__ = 1200;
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

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/v1/auth/logout', (route) =>
    route.fulfill({ status: 204, body: '' })
  );
}

async function stubLoginRoutes(page: Page) {
  await page.route('**/api/v1/auth/login', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: SESSION_CRED,
        token_type: 'bearer',
      }),
    })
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

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
}

test.describe('Session safety: inactivity timeout and Keep me signed in', () => {
  test('inactivity timeout shows warning dialog then signs out to /login with toast', async ({
    page,
  }) => {
    await seedFounderDashboard(page);
    await page.goto('/founder/dashboard');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('You will be signed out soon', { timeout: 5000 });
    await expect(dialog.getByRole('button', { name: 'Stay signed in' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sign out now' })).toBeVisible();

    await expect(page).toHaveURL(/\/login/, { timeout: 6000 });
    await expect(page.getByLabel('Notifications').getByRole('status')).toContainText(
      'You were signed out after a period of inactivity.'
    );
  });

  test('unchecked Keep me signed in stores session only in sessionStorage and clears in a new context', async ({
    browser,
    page,
  }) => {
    await stubLoginRoutes(page);
    await page.goto('/login');

    const rememberCheckbox = page.getByLabel('Keep me signed in on this device');
    await expect(rememberCheckbox).not.toBeChecked();

    await page.getByLabel('Email address').fill('bilal@example.com');
    await page.locator('#login-password').fill('SecurePass123!');
    await page.locator('#login-password').press('Enter');

    await expect(page).toHaveURL(/\/founder\/dashboard$/);

    const storageState = await page.evaluate(() => ({
      sessionToken: window.sessionStorage.getItem('carnet_token'),
      localToken: window.localStorage.getItem('carnet_token'),
    }));
    expect(storageState.sessionToken).toBe(SESSION_CRED);
    expect(storageState.localToken).toBeNull();

    // New browser context simulates closing browser -> session is cleared
    const freshContext = await browser.newContext();
    const freshPage = await freshContext.newPage();
    await freshPage.goto('/founder/dashboard');
    await expect(freshPage).toHaveURL(/\/login$/);
    await freshContext.close();
  });

  test('checked Keep me signed in persists session in localStorage', async ({ page }) => {
    await stubLoginRoutes(page);
    await page.goto('/login');

    await page.getByLabel('Keep me signed in on this device').check();
    await page.getByLabel('Email address').fill('bilal@example.com');
    await page.locator('#login-password').fill('SecurePass123!');
    await page.locator('#login-password').press('Enter');

    await expect(page).toHaveURL(/\/founder\/dashboard$/);

    const storageState = await page.evaluate(() => ({
      localToken: window.localStorage.getItem('carnet_token'),
      rememberFlag: window.localStorage.getItem('carnet_remember'),
    }));
    expect(storageState.localToken).toBe(SESSION_CRED);
    expect(storageState.rememberFlag).toBe('true');
  });
});
