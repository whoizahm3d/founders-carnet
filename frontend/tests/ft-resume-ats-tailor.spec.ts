/**
 * FT-resume-ats-tailor: Verifies optional Job description textarea,
 * "Tailor to this job" action, and ATS result cards (Priority fixes,
 * ATS checks, Keyword match, Bullet rewrites, Summary suggestion).
 */

import { test, expect, type Page } from 'playwright/test';

const TOKEN = ['stub', 'talent', 'ats'].join('-');

async function seedTalent(page: Page) {
  const sessionUser = JSON.stringify({
    id: 2,
    email: 'hamza@example.com',
    role: 'talent',
    fullName: 'Hamza Iqbal',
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

  await page.route('**/api/v1/users/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 2,
        email: 'hamza@example.com',
        role: 'talent',
        full_name: 'Hamza Iqbal',
        email_verified: true,
        has_photo: false,
      }),
    });
  });
}

test.describe('Resume optimizer ATS checks and job tailoring', () => {
  test('renders optional Job description input, Tailor to this job action, and ATS cards', async ({
    page,
  }) => {
    await seedTalent(page);

    const initialRecord = {
      id: 201,
      status: 'complete',
      target_role: 'Backend Engineer',
      suggestions: [],
      job_description: null,
      tailored_result: {
        ats_checks: [
          {
            check: 'Standard section headings',
            status: 'pass',
            note: 'Uses Experience and Skills headings.',
          },
          {
            check: 'Consistent dates',
            status: 'fix',
            note: 'Use month/year consistently across roles.',
          },
        ],
        keyword_match: null,
        bullet_rewrites: [
          {
            before: 'Built APIs for payments',
            after: 'Engineered FastAPI payment endpoints handling [add number] requests',
            reason: 'Action verb plus tool and metric placeholder.',
          },
          {
            before: 'Wrote tests for backend',
            after: 'Implemented automated pytest suites for backend services',
            reason: 'Clarifies testing framework.',
          },
          {
            before: 'Managed SQL database',
            after: 'Administered PostgreSQL schemas with Alembic migrations',
            reason: 'Specific tooling.',
          },
        ],
        summary_suggestion:
          'Backend engineer experienced in FastAPI, PostgreSQL, and automated pytest suites.',
        priority_fixes: [
          'Standardize employment date formatting.',
          'Add concrete transaction counts where known.',
          'Keep single-column layout without icons.',
        ],
      },
      prompt_version: 'resume-optimizer-v1',
      model_name: 'gemini-2.5-flash',
      created_at: '2026-12-07T00:00:00Z',
    };

    const tailoredRecord = {
      ...initialRecord,
      job_description:
        'Looking for a Backend Engineer with FastAPI, PostgreSQL, Redis, and Docker experience.',
      tailored_result: {
        ...initialRecord.tailored_result,
        keyword_match: {
          matched: ['FastAPI', 'PostgreSQL'],
          missing: ['Redis', 'Docker'],
        },
      },
    };

    await page.route('**/api/v1/resumes/history*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([initialRecord]),
      });
    });

    await page.route('**/api/v1/talent/resume/optimizations/*/tailor*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(tailoredRecord),
      });
    });

    await page.goto('/talent/resume');

    await expect(
      page.getByText('Paste the job post to see keyword gaps. Optional.')
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Priority fixes' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'ATS checks' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bullet rewrites' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Summary suggestion' })).toBeVisible();
    await expect(
      page.getByText('Suggestions are a guide. Check every line against your real experience.')
    ).toBeVisible();

    await page
      .getByLabel('Job description')
      .fill(
        'Looking for a Backend Engineer with FastAPI, PostgreSQL, Redis, and Docker experience.'
      );
    await page.getByRole('button', { name: 'Tailor to this job' }).click();

    await expect(page.getByRole('heading', { name: 'Keyword match' })).toBeVisible();
    await expect(page.getByText('Redis', { exact: true })).toBeVisible();
    await expect(page.getByText('Docker', { exact: true })).toBeVisible();
  });
});
