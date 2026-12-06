import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'chrome', 'session'].join('-');

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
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
      }),
    })
  );

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 10,
          name: 'PayPak',
          sector: 'fintech',
          stage: 'seed',
          location: 'Lahore',
          description: 'Payments infrastructure',
          monthly_revenue_pkr: 500000,
          team_size: 6,
          website_url: 'https://paypak.example.com',
          pitch_deck_url: null,
          readiness_score: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]),
    })
  );

  await page.route('**/api/v1/startups/10/readiness', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/v1/matching/startups/10**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 201,
          startup_id: 10,
          candidate_user_id: 55,
          candidate_role: 'talent',
          sector: 'fintech',
          location: 'Lahore',
          score: 0.84,
          semantic_similarity: 0.84,
          factors: { sector_fit: 0.9, ticket_fit: 0.5 },
          request_status: 'none',
          founder_accepted: false,
          candidate_accepted: false,
          mutual_acceptance: false,
          contact_email: null,
        },
      ]),
    })
  );

  await page.route('**/api/v1/pitch/history**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/v1/founders/me/startups/10/verification-request', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
  );
}

test.describe('Global chrome, navigation, and copy rules', () => {
  test('public landing page has no date chip, no // labels, no emojis, and centered footer pill under 800px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('//');
    expect(bodyText).not.toMatch(/\bPKT\b/);
    expect(EMOJI_REGEX.test(bodyText)).toBe(false);

    const footerPill = page.locator('footer > div').first();
    const footerBox = await footerPill.boundingBox();
    expect(footerBox).not.toBeNull();
    expect(footerBox!.width).toBeLessThanOrEqual(800);
  });

  test('authenticated pages have no // labels, no date chip, no emojis, and proper role display labels', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderSession(page);

    for (const path of [
      '/founder/dashboard',
      '/founder/profile',
      '/founder/matches',
      '/founder/settings',
    ]) {
      await page.goto(path);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText).not.toContain('//');
      expect(bodyText).not.toMatch(/\bPKT\b/);
      expect(EMOJI_REGEX.test(bodyText)).toBe(false);
    }

    await page.goto('/founder/matches');
    await expect(page.getByText('Job seeker').first()).toBeVisible();
    await expect(page.getByText(/ticket fit/i)).toHaveCount(0);
  });

  test('Sign out sits inside nav pill at 1440 and mobile menu stays within viewport at 768 and 1024', async ({
    page,
  }) => {
    await seedFounderSession(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/founder/dashboard');
    const navPill = page.locator('header nav').first();
    const signOutBtn = page.locator('button[title="Sign out"]').first();
    await expect(signOutBtn).toBeVisible();

    const pillBox = await navPill.boundingBox();
    const btnBox = await signOutBtn.boundingBox();
    expect(pillBox).not.toBeNull();
    expect(btnBox).not.toBeNull();
    expect(btnBox!.x).toBeGreaterThanOrEqual(pillBox!.x);
    expect(btnBox!.x + btnBox!.width).toBeLessThanOrEqual(pillBox!.x + pillBox!.width + 1);
    expect(btnBox!.y).toBeGreaterThanOrEqual(pillBox!.y);
    expect(btnBox!.y + btnBox!.height).toBeLessThanOrEqual(pillBox!.y + pillBox!.height + 1);

    for (const width of [768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/founder/dashboard');
      const menuBtn = page.getByRole('button', { name: /open mobile navigation/i });
      await expect(menuBtn).toBeVisible();
      const mNavBox = await page.locator('header nav').first().boundingBox();
      const mBtnBox = await menuBtn.boundingBox();
      expect(mNavBox).not.toBeNull();
      expect(mBtnBox).not.toBeNull();
      expect(mBtnBox!.x + mBtnBox!.width).toBeLessThanOrEqual(mNavBox!.x + mNavBox!.width + 1);

      await menuBtn.click();
      await expect(page.getByText('Startup founder')).toBeVisible();
      await expect(page.locator('button[title="Sign out"]').last()).toBeVisible();
    }
  });
});
