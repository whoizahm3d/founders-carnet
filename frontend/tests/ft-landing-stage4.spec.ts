/**
 * FT-landing-stage4: Stage 4 landing page structure, accessibility, contact form, and overflow tests.
 */

import { test, expect } from 'playwright/test';

const SAMPLE_EMAIL = ['amina', 'example.test'].join('@');

test.describe('Landing page Stage 4', () => {
  test('has one H1, hero CTAs to /register and /login, four role cards without Admin, and honesty captions', async ({
    page,
  }) => {
    await page.goto('/');

    // Exactly one H1
    await expect(page.locator('h1')).toHaveCount(1);

    // Hero CTAs
    const hero = page.locator('section[aria-labelledby="hero-heading"]');
    await expect(hero.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register'
    );
    await expect(hero.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login'
    );

    // Who it is for: 4 role cards, no Admin card
    const whoSection = page.locator('#who-it-is-for');
    await expect(whoSection.getByRole('heading', { name: 'Startup founder', exact: true })).toBeVisible();
    await expect(whoSection.getByRole('heading', { name: 'Job seeker', exact: true })).toBeVisible();
    await expect(whoSection.getByRole('heading', { name: 'Mentor', exact: true })).toBeVisible();
    await expect(whoSection.getByRole('heading', { name: 'Investor', exact: true })).toBeVisible();
    await expect(whoSection.getByRole('heading', { name: 'Admin' })).toHaveCount(0);

    // Honesty captions visible
    await expect(
      page.getByText('A rubric guide, not a funding probability.').first()
    ).toBeVisible();
    await expect(
      page.getByText(/Match percentages mean profile similarity/i).first()
    ).toBeVisible();
  });

  test('skip link is the first Tab stop and moves focus to main', async ({ page }) => {
    await page.goto('/');

    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await expect(skipLink).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.locator('main#main-content')).toBeFocused();
  });

  test('mobile menu opens, closes on Escape, and returns focus to trigger at 390px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const openBtn = page.getByRole('button', { name: 'Open menu' });
    await openBtn.click();

    const dialog = page.getByRole('dialog', { name: 'Navigation menu' });
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(openBtn).toBeFocused();
  });

  test('contact form shows FormMessage alert on 429 and status on success', async ({ page }) => {
    await page.route('**/api/v1/contact', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Rate limit exceeded' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/');
    const contactForm = page.locator('#contact form');

    await contactForm.locator('#contact-name').fill('Amina Tariq');
    await contactForm.locator('#contact-email').fill(SAMPLE_EMAIL);
    await contactForm.locator('#contact-message').fill('Question about mentor verification.');
    await contactForm.getByRole('button', { name: 'Send message' }).click();

    await expect(contactForm.locator('[role="alert"]')).toContainText(
      'Too many messages sent. Please wait a while before trying again.'
    );

    // Now stub 201 success
    await page.unroute('**/api/v1/contact');
    await page.route('**/api/v1/contact', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 9, status: 'received' }),
        });
        return;
      }
      await route.fallback();
    });

    await contactForm.getByRole('button', { name: 'Send message' }).click();
    await expect(contactForm.locator('[role="status"]')).toContainText(
      'Thank you. Your message has been received.'
    );
  });

  test('has no horizontal overflow at 390, 768, and 1440', async ({ page }) => {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow).toBe(false);
    }
  });
});
