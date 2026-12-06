/**
 * FT-readiness-ruler: Verifies 1-to-5 readiness ruler normalization ((score - 1) / 4 * 100),
 * AccountSettings Password tips, and role ProfileSidebarGuides checklist & tips.
 */

import { test, expect, type Page } from 'playwright/test';
import { scoreToPercent } from '../src/lib/readiness';

const TOKEN = ['stub', 'ruler', 'token'].join('-');

async function seedUser(page: Page, role: string, fullName: string) {
  const sessionUser = JSON.stringify({
    id: 77,
    email: `${role}@example.com`,
    role,
    fullName,
    emailVerified: true,
  });

  await page.addInitScript(
    ([token, userJson]) => {
      window.localStorage.setItem('carnet_token', token);
      window.localStorage.setItem('carnet_user', userJson);
      window.localStorage.setItem('carnet_remember', '1');
    },
    [TOKEN, sessionUser]
  );

  await page.route('**/api/v1/users/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 77,
        email: `${role}@example.com`,
        full_name: fullName,
        role,
        is_active: true,
        email_verified: true,
        has_photo: false,
        created_at: '2026-01-01T00:00:00Z',
      }),
    });
  });
}

test.describe('Readiness ruler, AccountSettings tips, and ProfileSidebarGuides', () => {
  test('scoreToPercent maps 1.0 to 0 percent and 3.0 to 50 percent', () => {
    expect(scoreToPercent(1.0)).toBe(0);
    expect(scoreToPercent(3.0)).toBe(50);
    expect(scoreToPercent(5.0)).toBe(100);
    expect(scoreToPercent(3.2)).toBeCloseTo(55, 5);
  });

  test('founder readiness page renders fill width at 50% for average score 3.0', async ({ page }) => {
    await seedUser(page, 'founder', 'Bilal Ahmed');

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'Munshi Books',
            description: 'Urdu reading platform.',
            sector: 'edtech',
            stage: 'mvp',
            location: 'Lahore',
            business_model: 'Subscription',
            traction_summary: '200 users',
            customer_count: 200,
            monthly_revenue: 50000,
            skills: ['react'],
            funding_need_min: null,
            funding_need_max: null,
            team_size: 2,
            is_registered: false,
            offered_salary_min: null,
            offered_salary_max: null,
            work_mode: 'hybrid',
            is_verified: false,
          },
        ]),
      });
    });

    await page.route('**/api/v1/startups/1/readiness*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 10,
            startup_id: 1,
            rubric_version: 'readiness-v1',
            created_at: '2026-12-01T00:00:00Z',
            result: {
              rubric_version: 'readiness-v1',
              dimensions: [
                { dimension: 'problem_clarity', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'market_definition', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'differentiation', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'business_model_coherence', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'traction', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'team', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
                { dimension: 'scalability', score: 3, reasoning: 'Clear.', next_action: 'Test.' },
              ],
            },
          },
        ]),
      });
    });

    await page.goto('/founder/readiness');
    const fill = page.getByTestId('readiness-ruler-fill');
    await expect(fill).toBeVisible();
    await expect(fill).toHaveAttribute('style', /width:\s*50%/);
  });

  test('AccountSettings shows Password tips under Change password', async ({ page }) => {
    await seedUser(page, 'founder', 'Bilal Ahmed');
    await page.goto('/founder/settings');
    await expect(page.getByRole('heading', { name: 'Password tips' })).toBeVisible();
    await expect(page.getByText(/Changing your password signs out your other active sessions/i)).toBeVisible();
  });

  test('Mentor profile shows Before you submit for review and Tips for a strong profile', async ({ page }) => {
    await seedUser(page, 'mentor', 'Asad Khan');
    await page.route('**/api/v1/matching/me/profile', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/api/v1/verification/me', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/api/v1/users/me/verification-status', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: null, reason: null, can_appeal: false }),
      });
    });

    await page.goto('/mentor/profile');
    await expect(page.getByRole('heading', { name: 'Before you submit for review' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tips for a strong profile' })).toBeVisible();
  });
});
