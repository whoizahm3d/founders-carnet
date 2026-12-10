/**
 * FT-continue-later-action-plan: Verifies "Save and continue later" + "Unfinished sessions"
 * resume flow on /founder/pitch, and "Action plan" / "My action plan" on feedback & dashboard.
 */

import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'action', 'token'].join('-');

async function seedFounder(page: Page) {
  const sessionUser = JSON.stringify({
    id: 88,
    email: 'founder@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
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
        id: 88,
        email: 'founder@example.com',
        full_name: 'Bilal Ahmed',
        role: 'founder',
        is_active: true,
        email_verified: true,
        has_photo: false,
        created_at: '2026-01-01T00:00:00Z',
      }),
    });
  });

  await page.route('**/api/v1/founders/me/startups', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 5,
          name: 'Munshi Books',
          description: 'Digital reading platform for Pakistan.',
          sector: 'edtech',
          stage: 'mvp',
          location: 'Lahore',
          business_model: 'Subscription',
          traction_summary: '150 active readers',
          customer_count: 150,
          monthly_revenue: 40000,
          skills: ['typescript'],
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
}

test.describe('Continue later and action plan', () => {
  test('Save and continue later returns to Unfinished sessions and Resume reopens it', async ({
    page,
  }) => {
    await seedFounder(page);

    const activeSession = {
      id: 301,
      startup_id: 5,
      persona: 'Fundraising basics',
      status: 'active',
      scores: null,
      rubric_version: 'pitch-v1',
      created_at: '2026-12-06T10:00:00Z',
      completed_at: null,
      turns_used: 1,
      max_turns: 20,
      turns: [
        { turn_number: 1, speaker: 'investor', content: 'How much runway are you raising for?' },
        { turn_number: 2, speaker: 'founder', content: 'We are raising 15M PKR for 18 months.' },
        { turn_number: 3, speaker: 'investor', content: 'What milestones will that fund?' },
      ],
    };

    await page.route('**/api/v1/pitch/history**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([activeSession]),
      });
    });

    await page.goto('/founder/pitch');

    await expect(page.getByTestId('unfinished-sessions-card')).toBeVisible();
    await expect(page.getByText('1 answer so far')).toBeVisible();

    await page.getByRole('button', { name: 'Save and continue later' }).click();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();

    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(page.getByText('What milestones will that fund?')).toBeVisible();
  });

  test('founder dashboard displays My action plan checklist and updates progress count', async ({
    page,
  }) => {
    await seedFounder(page);

    const items = [
      {
        id: 11,
        user_id: 88,
        startup_id: 5,
        session_id: 302,
        session_persona: 'Fundraising basics',
        text: 'Prepare an 18-month PKR use-of-funds breakdown.',
        status: 'todo',
        created_at: '2026-12-06T10:00:00Z',
        completed_at: null,
      },
      {
        id: 12,
        user_id: 88,
        startup_id: 5,
        session_id: 302,
        session_persona: 'Fundraising basics',
        text: 'Validate pilot renewal pricing with 5 SMEs.',
        status: 'done',
        created_at: '2026-12-06T10:00:00Z',
        completed_at: '2026-12-06T11:00:00Z',
      },
    ];

    await page.route('**/api/v1/startups/5/readiness', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/matching/startups/5', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/pitch/history**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/founders/me/startups/5/verification-request', async (route) => {
      await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    });
    await page.route('**/api/v1/founders/me/action-items', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(items),
      });
    });
    await page.route('**/api/v1/founders/me/action-items/11', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...items[0],
          status: 'done',
          completed_at: '2026-12-06T12:00:00Z',
        }),
      });
    });

    await page.goto('/founder/dashboard');

    await page.getByRole('button', { name: 'My action plan' }).click();
    const card = page.getByTestId('action-plan-card');
    await expect(card).toBeVisible();
    await expect(card.getByText(/1 of 2 done/)).toBeVisible();
    await expect(card.getByText(/Completion is self-reported\./)).toBeVisible();
    await expect(card.getByRole('button', { name: 'Download as text' })).toBeEnabled();

    await card.getByLabel(/Prepare an 18-month PKR use-of-funds breakdown\./).click();
    await expect(card.getByText(/2 of 2 done/)).toBeVisible();
  });
});
