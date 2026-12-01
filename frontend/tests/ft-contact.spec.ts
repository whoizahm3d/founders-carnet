/**
 * FT-contact: Public landing page contact form tests.
 * Covers: empty submit blocked without POST, valid submit sends expected payload and clears fields,
 * and 429 rate limit alert message.
 */

import { test, expect } from 'playwright/test';

const SAMPLE_EMAIL = ['amina', 'example.test'].join('@');

test.describe('Landing page contact form', () => {
  test('empty submit is blocked without sending POST', async ({ page }) => {
    let postCount = 0;
    await page.route('**/api/v1/contact', async (route) => {
      if (route.request().method() === 'POST') {
        postCount += 1;
        await route.fulfill({ status: 201, contentType: 'application/json', body: '{"id":1,"status":"received"}' });
        return;
      }
      await route.fallback();
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('#contact [role="alert"]')).toContainText(
      'Please enter your name (1 to 120 characters).'
    );
    expect(postCount).toBe(0);
  });

  test('valid submit sends expected payload, shows confirmation, and clears fields', async ({ page }) => {
    let capturedBody: { name?: unknown; email?: unknown; message?: unknown } | null = null;
    await page.route('**/api/v1/contact', async (route) => {
      if (route.request().method() === 'POST') {
        capturedBody = route.request().postDataJSON() as {
          name?: unknown;
          email?: unknown;
          message?: unknown;
        };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 7, status: 'received' }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/');
    await page.fill('#contact-name', 'Amina Tariq');
    await page.fill('#contact-email', SAMPLE_EMAIL);
    await page.fill('#contact-message', 'Interested in mentor verification.');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('#contact [role="status"]')).toContainText(
      'Thank you. Your message has been received.'
    );
    expect(capturedBody).toEqual({
      name: 'Amina Tariq',
      email: SAMPLE_EMAIL,
      message: 'Interested in mentor verification.',
    });
    await expect(page.locator('#contact-name')).toHaveValue('');
    await expect(page.locator('#contact-email')).toHaveValue('');
    await expect(page.locator('#contact-message')).toHaveValue('');
  });

  test('429 response shows readable rate limit message', async ({ page }) => {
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
    await page.fill('#contact-name', 'Amina Tariq');
    await page.fill('#contact-email', SAMPLE_EMAIL);
    await page.fill('#contact-message', 'Interested in mentor verification.');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.locator('#contact [role="alert"]')).toContainText(
      'Too many messages sent. Please wait a while before trying again.'
    );
  });
});
