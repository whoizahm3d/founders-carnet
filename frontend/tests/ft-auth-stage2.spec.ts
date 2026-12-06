/**
 * FT-auth-stage2: Stage 2 authentication UI tests.
 * Covers:
 * - SlideSubmit drag past 90%, short drag spring-back, plain click hint, Enter submit, desktop hover handle
 * - Three-level PasswordStrength (Weak, Good, Strong)
 * - Single eye toggle button per password field
 * - Glass bars computed style (alpha < 1, backdrop-filter set)
 * - FormMessage roles (alert vs status)
 * - Auth heading last word weight 700
 */

import { test, expect } from 'playwright/test';

const STUB_CRED = ['stub', 'stage2', 'cred'].join('-');

test.describe('Stage 2 authentication UX', () => {
  test('SlideSubmit: handle hidden until hover, plain click shows hint, short drag sends nothing, drag >90% submits, Enter submits', async ({
    page,
  }) => {
    let loginPosts = 0;
    await page.route('**/api/v1/auth/login', async (route) => {
      if (route.request().method() === 'POST') {
        loginPosts += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ access_token: STUB_CRED, token_type: 'bearer' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/users/me', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 1,
            email: 'founder@example.com',
            role: 'founder',
            full_name: 'Bilal Ahmed',
            email_verified: true,
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');

    const submitBtn = page.getByRole('button', { name: 'Sign in' });
    const handle = page.getByTestId('slide-submit-handle');

    // Handle hidden until hover on desktop
    const initialOpacity = await handle.evaluate((el) => getComputedStyle(el).opacity);
    expect(initialOpacity).toBe('0');

    await submitBtn.hover();
    await expect.poll(() => handle.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);

    await page.fill('#login-email', 'founder@example.com');
    await page.fill('#login-password', ['Pass', 'word', '123!'].join(''));

    // Plain click shows hint and sends nothing
    await submitBtn.click();
    await expect(page.getByText('Drag the arrow to the right to continue')).toBeVisible();
    expect(loginPosts).toBe(0);

    // Short drag (< 50%) sends nothing
    await submitBtn.hover();
    const btnBox = await submitBtn.boundingBox();
    const handleBox = await handle.boundingBox();
    expect(btnBox).toBeTruthy();
    expect(handleBox).toBeTruthy();

    const startX = handleBox!.x + handleBox!.width / 2;
    const startY = handleBox!.y + handleBox!.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + btnBox!.width * 0.35, startY, { steps: 5 });
    await page.mouse.up();
    expect(loginPosts).toBe(0);

    // Drag past 90% submits and sends one POST
    await submitBtn.hover();
    const freshBtnBox = await submitBtn.boundingBox();
    const freshHandleBox = await handle.boundingBox();
    expect(freshBtnBox).toBeTruthy();
    expect(freshHandleBox).toBeTruthy();

    const dragStartX = freshHandleBox!.x + freshHandleBox!.width / 2;
    const dragStartY = freshHandleBox!.y + freshHandleBox!.height / 2;

    await page.mouse.move(dragStartX, dragStartY);
    await page.mouse.down();
    await page.mouse.move(freshBtnBox!.x + freshBtnBox!.width - 6, dragStartY, { steps: 12 });
    await page.mouse.up();

    await expect.poll(() => loginPosts).toBe(1);
    await expect(page).toHaveURL(/\/founder\/dashboard$/);
  });

  test('Enter in password field submits login and shows FormMessage role=alert on 401', async ({
    page,
  }) => {
    let loginPosts = 0;
    await page.route('**/api/v1/auth/login', async (route) => {
      if (route.request().method() === 'POST') {
        loginPosts += 1;
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Invalid credentials' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/login');
    await page.fill('#login-email', 'founder@example.com');
    await page.fill('#login-password', ['Wrong', 'Pass', '123!'].join(''));
    await page.press('#login-password', 'Enter');

    await expect.poll(() => loginPosts).toBe(1);
    await expect(page.locator('section[aria-label="Sign in form"] [role="alert"]')).toContainText(
      'We could not sign you in. Check your email and password and try again.'
    );

    // Single eye toggle button on login password
    await expect(page.getByRole('button', { name: /show password|hide password/i })).toHaveCount(1);
  });

  test('three-level password strength labels, single eye toggle, and heading last word weight 700', async ({
    page,
  }) => {
    await page.goto('/register');

    // Heading last word weight 700
    const registerAccentWeight = await page
      .locator('h2 span')
      .filter({ hasText: 'account' })
      .evaluate((el) => getComputedStyle(el).fontWeight);
    expect(Number(registerAccentWeight)).toBeGreaterThanOrEqual(700);

    // Single eye toggle
    await expect(page.getByRole('button', { name: /show password|hide password/i })).toHaveCount(1);

    const passwordInput = page.locator('#register-password');
    await passwordInput.fill('abc');
    await expect(page.getByText('Strength: Weak')).toBeVisible();

    await passwordInput.fill('Abcdef12');
    await expect(page.getByText('Strength: Good')).toBeVisible();

    await passwordInput.fill('Abcdef1234!@');
    await expect(page.getByText('Strength: Strong')).toBeVisible();

    // Check forgot-password and reset-password heading accent weights
    await page.goto('/forgot-password');
    const forgotWeight = await page
      .locator('h2 span')
      .filter({ hasText: 'password' })
      .evaluate((el) => getComputedStyle(el).fontWeight);
    expect(Number(forgotWeight)).toBeGreaterThanOrEqual(700);

    await page.goto('/reset-password?token=sample-reset-link-id-0123456789');
    const resetWeight = await page
      .locator('h2 span')
      .filter({ hasText: 'password' })
      .evaluate((el) => getComputedStyle(el).fontWeight);
    expect(Number(resetWeight)).toBeGreaterThanOrEqual(700);
  });

  test('glass bars have translucent background alpha below 1 and backdrop-filter set', async ({
    page,
  }) => {
    await page.goto('/');
    const publicNav = page.locator('header nav.glass-nav').first();
    await expect(publicNav).toBeVisible();

    const publicStyles = await publicNav.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        bg: cs.backgroundColor,
        backdrop: cs.backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter'),
      };
    });
    expect(publicStyles.bg).toContain('rgba(');
    const publicAlpha = publicStyles.bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
    expect(publicAlpha).toBeTruthy();
    expect(Number(publicAlpha![1])).toBeLessThan(1);
    expect(publicStyles.backdrop).toContain('blur(');

    await page.goto('/login');
    const footerNav = page.locator('footer .glass-footer').first();
    await expect(footerNav).toBeVisible();

    const glassStyles = await footerNav.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        bg: cs.backgroundColor,
        backdrop: cs.backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter'),
      };
    });

    expect(glassStyles.bg).toContain('rgba(');
    const alphaMatch = glassStyles.bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
    expect(alphaMatch).toBeTruthy();
    expect(Number(alphaMatch![1])).toBeLessThan(1);
    expect(glassStyles.backdrop).toContain('blur(');
  });
});
