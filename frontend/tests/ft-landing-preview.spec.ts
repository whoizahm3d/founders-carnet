/**
 * FT-landing-preview: Landing page "A look inside the workspace" sticky scroll-linked preview tests.
 * Covers: mouse wheel scrolling up and down freely without sticking, no overflow: hidden on html/body,
 * tab selection, Skip preview scrolling past the section, and reduced-motion static tabbed preview.
 */

import { test, expect } from 'playwright/test';

test.describe('Landing workspace preview (sticky scroll-linked)', () => {
  test('mouse wheel scrolls freely down and up through preview without locking overflow', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const previewSection = page.locator('#preview');
    await previewSection.scrollIntoViewIfNeeded();

    const startY = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 600);
    await expect
      .poll(async () => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(startY);

    const midY = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, -400);
    await expect
      .poll(async () => page.evaluate(() => window.scrollY))
      .toBeLessThan(midY);

    const overflows = await page.evaluate(() => ({
      html: getComputedStyle(document.documentElement).overflow,
      body: getComputedStyle(document.body).overflow,
    }));
    expect(overflows.html).not.toBe('hidden');
    expect(overflows.body).not.toBe('hidden');
  });

  test('clicking a tab selects it and Skip preview scrolls past the section', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const previewSection = page.locator('#preview');
    await previewSection.scrollIntoViewIfNeeded();

    const investorTab = previewSection.getByRole('tab', { name: 'Investors' });
    await investorTab.click();
    await expect(investorTab).toHaveAttribute('aria-selected', 'true');
    await expect(previewSection.getByRole('tabpanel')).toHaveAttribute(
      'id',
      'preview-panel-investor'
    );

    const beforeSkipY = await page.evaluate(() => window.scrollY);
    await previewSection.getByRole('button', { name: 'Skip preview' }).click();

    await expect
      .poll(async () => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(beforeSkipY);
  });

  test('reduced motion shows static tabbed preview with instant switch', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const previewSection = page.locator('#preview');
    await previewSection.scrollIntoViewIfNeeded();

    const mentorTab = previewSection.getByRole('tab', { name: 'Mentors' });
    await mentorTab.click();
    await expect(mentorTab).toHaveAttribute('aria-selected', 'true');
    await expect(previewSection.getByRole('tabpanel')).toHaveAttribute(
      'id',
      'preview-panel-mentor'
    );

    const htmlOverflow = await page.evaluate(
      () => getComputedStyle(document.documentElement).overflow
    );
    expect(htmlOverflow).not.toBe('hidden');
  });
});
