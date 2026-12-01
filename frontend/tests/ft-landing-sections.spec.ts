/**
 * FT-landing-sections: Verifies the four landing page explainer sections.
 * Covers: visibility of all four headings, required rubric caption, "Sample" badge,
 * and zero horizontal overflow at 390px viewport width.
 */

import { test, expect } from 'playwright/test';

test.describe('Landing page explainer sections', () => {
  test('renders all four headings, rubric caption, Sample badge, and no overflow at 390px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: /Seven dimensions on a 1 to 5 rubric/i })
    ).toBeVisible();
    await expect(
      page.getByText('A rubric guide, not a funding probability.').first()
    ).toBeVisible();

    await expect(
      page.getByRole('heading', { name: /How a match card reads/i })
    ).toBeVisible();
    await expect(
      page.locator('#sample-match').getByText('Sample', { exact: true })
    ).toBeVisible();

    await expect(
      page.getByRole('heading', { name: /Profile verification/i })
    ).toBeVisible();

    await expect(
      page.getByRole('heading', { name: 'What this is not', exact: true })
    ).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
