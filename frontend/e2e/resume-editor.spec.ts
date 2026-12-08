import { expect, test, type Page } from 'playwright/test';

const TALENT_USER = {
  id: 2,
  email: 'hamza@carnet.pk',
  full_name: 'Hamza Iqbal',
  role: 'talent',
  is_active: true,
  email_verified: true,
  onboarding_seen_at: '2026-11-01T10:00:00Z',
  tour_completed_at: '2026-11-01T10:05:00Z',
};

const STRUCTURED_OPT = {
  id: 301,
  status: 'complete',
  target_role: 'Backend Engineer',
  suggestions: [],
  job_description: 'Looking for FastAPI, PostgreSQL, and Redis experience in Lahore.',
  tailored_result: {
    ats_checks: [
      { check: 'Standard section headings', status: 'pass', note: 'Clear headings.' },
      { check: 'Metrics in bullets', status: 'warn', note: 'Add numbers where available.' },
    ],
    keyword_match: {
      matched: ['FastAPI', 'PostgreSQL'],
      missing: ['Redis'],
    },
    bullet_rewrites: [
      {
        before: 'Built FastAPI microservices for payment reconciliation',
        after: 'Engineered FastAPI microservices for daily payment reconciliation',
        reason: 'Stronger action verb.',
      },
      {
        before: 'Wrote pytest suites',
        after: 'Implemented automated pytest suites for settlement APIs',
        reason: 'Clarifies scope.',
      },
      {
        before: 'Managed PostgreSQL databases',
        after: 'Maintained PostgreSQL schemas with Alembic migrations',
        reason: 'Specifies tooling.',
      },
    ],
    summary_suggestion: 'Backend engineer experienced in FastAPI and PostgreSQL in Lahore.',
    priority_fixes: [
      {
        priority: 'high',
        what: 'Quantifiable metrics are missing from your experience bullets.',
        why: 'Recruiters look for scale and reliability.',
        how: ['Count daily requests or active users.', 'Add verified numbers to top bullets.'],
        example: 'Before: Built API -> After: Built FastAPI serving [add number] requests',
      },
      {
        priority: 'medium',
        what: 'Add Redis if you have production caching experience.',
        why: 'Matches job description tools.',
        how: 'List Redis under Skills only if used in production.',
      },
      {
        priority: 'low',
        what: 'Keep single-column plain formatting.',
        why: 'Avoids parser errors.',
        how: 'Use standard headings.',
      },
    ],
  },
  prompt_version: 'resume-optimizer-v2',
  model_name: 'gemini-3.1-flash-lite',
  created_at: '2026-12-08T10:00:00Z',
};

const OLD_SHAPE_OPT = {
  id: 302,
  status: 'complete',
  target_role: 'Product Analyst',
  suggestions: [],
  job_description: null,
  tailored_result: {
    ats_checks: [{ check: 'Single column', status: 'pass', note: 'Clean.' }],
    keyword_match: null,
    bullet_rewrites: [
      { before: 'Analyzed data', after: 'Analyzed cohort retention data', reason: 'Scope.' },
      { before: 'Built dashboards', after: 'Built SQL dashboards', reason: 'Tooling.' },
      { before: 'Presented reports', after: 'Presented weekly reports', reason: 'Cadence.' },
    ],
    summary_suggestion: 'Product analyst based in Karachi.',
    priority_fixes: ['Add measurable KPI outcomes.', 'Keep plain section headings.'],
  },
  prompt_version: 'resume-optimizer-v1',
  model_name: 'gemini-2.5-flash',
  created_at: '2026-11-15T10:00:00Z',
};

async function seedTalentAuth(page: Page) {
  await page.addInitScript((u) => {
    window.localStorage.setItem('carnet_token', 'stub-talent-token');
    window.localStorage.setItem('carnet_user', JSON.stringify(u));
  }, TALENT_USER);

  await page.route('**/api/v1/users/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(TALENT_USER),
    });
  });

  await page.route('**/api/v1/talent/me/profile*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        headline: 'Backend Engineer',
        experience: [
          {
            role: 'Backend Developer',
            company: 'PayPak, Lahore',
            start_year: 2023,
            end_year: null,
            description: 'Built FastAPI microservices for payment reconciliation',
          },
        ],
        education: [
          {
            degree: 'BS Computer Science',
            institution: 'FAST NUCES',
            start_year: 2019,
            end_year: 2023,
          },
        ],
      }),
    });
  });

  await page.route('**/api/v1/matching/me/profile*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        skills: ['Python', 'FastAPI'],
        location: 'Lahore',
      }),
    });
  });
}

test.describe('Resume optimizer & ATS-safe editor', () => {
  test('priority grouping, mark as done persistence, rewrite apply, live edit, draft reload, reset, old-shape, and print media at 1440', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedTalentAuth(page);

    await page.route('**/api/v1/resumes/history*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([STRUCTURED_OPT, OLD_SHAPE_OPT]),
      });
    });

    await page.goto('/talent/resume');

    // Priority grouping & counts
    await expect(page.getByTestId('priority-group-high')).toContainText('High (1)');
    await expect(page.getByTestId('priority-group-medium')).toContainText('Medium (1)');
    await expect(page.getByTestId('priority-group-low')).toContainText('Low (1)');
    await expect(page.getByTestId('suggestions-progress')).toHaveText('0 of 3 done');

    // Mark as done persists across reload
    await page.getByTestId('priority-fix-0').getByRole('button', { name: 'Mark as done' }).click();
    await expect(page.getByTestId('suggestions-progress')).toHaveText('1 of 3 done');

    // Use this rewrite updates preview and marks Applied
    await page.getByTestId('bullet-rewrite-0').getByRole('button', { name: 'Use this rewrite' }).click();
    await expect(page.getByTestId('bullet-rewrite-0')).toContainText('Applied');
    await expect(page.getByTestId('resume-live-preview')).toContainText(
      'Engineered FastAPI microservices for daily payment reconciliation'
    );

    // Live edit updates preview
    await page.fill('#resume-name', 'Hamza Iqbal Khan');
    await expect(page.getByTestId('resume-live-preview')).toContainText('Hamza Iqbal Khan');

    // Add and remove experience entry and bullet
    await page.getByRole('button', { name: 'Add experience' }).click();
    const exp1 = page.getByTestId('exp-entry-1');
    await expect(exp1).toBeVisible();
    await exp1.getByRole('button', { name: 'Add bullet' }).click();
    await exp1.getByRole('button', { name: 'Remove bullet' }).first().click();
    await exp1.getByRole('button', { name: 'Remove experience' }).click();
    await expect(page.getByTestId('exp-entry-1')).toHaveCount(0);

    // Reload -> done state and draft survive
    await page.reload();
    await expect(page.getByTestId('suggestions-progress')).toHaveText('1 of 3 done');
    await expect(page.getByTestId('resume-live-preview')).toContainText('Hamza Iqbal Khan');

    // Reset confirms and clears local edits
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.getByRole('button', { name: 'Confirm reset' }).click();
    await expect(page.getByTestId('resume-live-preview')).toContainText('Hamza Iqbal');
    await expect(page.getByTestId('resume-live-preview')).not.toContainText('Hamza Iqbal Khan');

    // Print stylesheet hides everything except preview
    await page.emulateMedia({ media: 'print' });
    const previewVis = await page
      .getByTestId('resume-live-preview')
      .evaluate((el) => window.getComputedStyle(el).visibility);
    const navVis = await page
      .locator('nav')
      .first()
      .evaluate((el) => window.getComputedStyle(el).visibility);
    expect(previewVis).toBe('visible');
    expect(navVis).toBe('hidden');
    await page.emulateMedia({ media: 'screen' });

    // Old-shape result without why, how, example still renders
    await page.getByTestId('history-item-302').getByRole('button', { name: 'View' }).click();
    await expect(page.getByTestId('priority-fix-0')).toContainText(
      'Add measurable KPI outcomes.'
    );

    const overflow1440 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow1440).toBe(false);
  });

  test('stacked tabs at 390 and no horizontal overflow at 390 and 768', async ({ page }) => {
    await seedTalentAuth(page);
    await page.route('**/api/v1/resumes/history*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([STRUCTURED_OPT]),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/talent/resume');

    const suggestionsTab = page.getByRole('tab', { name: 'Suggestions' });
    const resumeTab = page.getByRole('tab', { name: 'Resume' });
    await expect(suggestionsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('resume-live-preview')).toBeHidden();

    await resumeTab.click();
    await expect(resumeTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('resume-live-preview')).toBeVisible();

    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow390).toBe(false);

    await page.setViewportSize({ width: 768, height: 1024 });
    const overflow768 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow768).toBe(false);
  });
});
