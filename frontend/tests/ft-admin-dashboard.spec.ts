import { test, expect } from 'playwright/test';

const STARTUP_QUEUE_STUB = [
  {
    id: 1,
    startup_id: 10,
    status: 'pending',
    note: 'SECP incorporation certificate attached.',
    reason: null,
    reviewed_by_user_id: null,
    created_at: '2026-11-20T10:00:00Z',
    reviewed_at: null,
  },
];

const PROFILE_QUEUE_STUB = [
  {
    verification_id: 1,
    user_id: 10,
    user_role: 'founder',
    status: 'pending_review',
    score: 0.72,
    band: 'review',
    signals: { linkedin: 'connected', completeness: '70%' },
    signal_details: [
      {
        signal_name: 'linkedin',
        score: 1.0,
        outcome: 'connected',
        input_snapshot: {},
        reason: 'Profile connected',
      },
    ],
    reason: 'Flagged for manual review.',
    threshold_version: 'v1',
    appeal: null,
    report_count: 0,
    created_at: '2026-11-20T10:00:00Z',
  },
];

const DECISIONS_STUB = [
  {
    id: 1,
    verification_id: 1,
    reviewer_user_id: 5,
    decision: 'verified',
    reason: 'Identity documentation confirmed.',
    score: 0.85,
    band: 'high',
    signals: {},
    threshold_version: 'v1',
    created_at: '2026-11-20T12:00:00Z',
  },
];

test.describe('FT-01 & FT-09 & FT-04 & FT-06: Admin Dashboard Specs', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ access_token: ['stub', 'test-token-admin'].join('-'), token_type: 'bearer' }),
      });
    });
    await page.route('**/api/v1/users/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 5, email: 'admin@carnet.pk', full_name: 'Maryam Siddiqui', role: 'admin' }),
      });
    });
    await page.route('**/api/v1/admin/startups/verification-queue', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STARTUP_QUEUE_STUB),
      });
    });
    await page.route('**/api/v1/admin/verification/review-queue', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(PROFILE_QUEUE_STUB),
      });
    });
    await page.route('**/api/v1/admin/verification/decisions', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(DECISIONS_STUB),
      });
    });
  });

  test.describe('FT-01: Admin Authentication and Role Guard (FR-23)', () => {
    test('signing in with admin account lands on /admin/dashboard and typing another role URL redirects away', async ({ page }) => {
      // 1. Visit login page
      await page.goto('/login');
      await expect(page).toHaveURL('/login');

      // 2. Submit credentials for admin account
      await page.fill('#login-email', 'admin@carnet.pk');
      await page.fill('#login-password', 'Founder123');
      await page.press('#login-password', 'Enter');

      // 3. Confirm landing on admin dashboard
      await expect(page).toHaveURL('/admin/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();

      // 4. Attempt to navigate directly to founder dashboard URL
      await page.goto('/founder/dashboard');
      await expect(page).not.toHaveURL('/founder/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();

      // 5. Attempt to navigate directly to talent dashboard URL
      await page.goto('/talent/dashboard');
      await expect(page).not.toHaveURL('/talent/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();

      // 6. Attempt to navigate directly to mentor dashboard URL
      await page.goto('/mentor/dashboard');
      await expect(page).not.toHaveURL('/mentor/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();

      // 7. Attempt to navigate directly to investor dashboard URL
      await page.goto('/investor/dashboard');
      await expect(page).not.toHaveURL('/investor/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  test.describe('FT-09: Admin Dashboard Viewport Overflow (Usability)', () => {
    test.beforeEach(async ({ page }) => {
      // Inject mock admin session into localStorage before navigation
      await page.addInitScript(() => {
        window.localStorage.setItem('carnet_token', 'mock-token-admin-test');
        window.localStorage.setItem(
          'carnet_user',
          JSON.stringify({
            id: 5,
            email: 'admin@carnet.pk',
            role: 'admin',
            fullName: 'Maryam Siddiqui',
            isVerified: true,
            createdAt: new Date().toISOString(),
          })
        );
      });
    });

    const viewports = [
      { name: 'mobile (390 px)', width: 390, height: 844 },
      { name: 'tablet (768 px)', width: 768, height: 1024 },
      { name: 'desktop (1024 px)', width: 1024, height: 768 },
      { name: 'large desktop (1440 px)', width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      test(`/admin/dashboard has no horizontal scroll at ${vp.name}`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const response = await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);

        // Wait for key elements to render
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForTimeout(500);

        const metrics = await page.evaluate(() => {
          const root = document.documentElement;
          const body = document.body;
          return {
            rootClientWidth: root.clientWidth,
            rootScrollWidth: root.scrollWidth,
            bodyScrollWidth: body.scrollWidth,
          };
        });

        expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth);
        expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(vp.width);

        // Verify horizontal scroll offset remains 0
        await page.evaluate(() => window.scrollTo(200, 0));
        const scrollX = await page.evaluate(() => window.scrollX || window.pageXOffset || 0);
        expect(scrollX).toBe(0);
      });
    }
  });

  test.describe('FT-04 & FT-06: Language Model Attribution and Privacy Guard (FR-7, NFR-6)', () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem('carnet_token', 'mock-token-admin-test');
        window.localStorage.setItem(
          'carnet_user',
          JSON.stringify({
            id: 5,
            email: 'admin@carnet.pk',
            role: 'admin',
            fullName: 'Maryam Siddiqui',
            isVerified: true,
            createdAt: new Date().toISOString(),
          })
        );
      });
    });

    test('review items carry simulation notice and contact details stay hidden', async ({ page }) => {
      await page.goto('/admin/dashboard');
      await expect(page.locator('h1').first()).toBeVisible();

      // 1. Language model simulation notice verification (FT-06)
      const simulationNotice = page.locator('text=Written by a language model simulation');
      await expect(simulationNotice.first()).toBeVisible();

      // Ensure no prohibited promotional AI badges exist
      const aiPromotional = page.locator('text=/powered by ai|ai powered/i');
      await expect(aiPromotional).toHaveCount(0);

      // 2. Contact details hidden disclosure verification (FT-04, FR-7, NFR-6)
      const privacyNotes = page.locator('text=Contact details stay hidden until both sides accept.');
      await expect(privacyNotes.first()).toBeVisible();

      // Extract all text content from main section
      const pageText = await page.innerText('main');

      // Assert no raw email is exposed
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const foundEmails = pageText.match(emailRegex) || [];
      expect(foundEmails).toHaveLength(0);

      // Assert no raw Pakistani phone or WhatsApp number is exposed
      const phoneRegex = /(?:\+?92|0092|0)?\s?[3]\d{2}[\s.-]?\d{7}/g;
      const foundPhones = pageText.match(phoneRegex) || [];
      expect(foundPhones).toHaveLength(0);
    });
  });
});
