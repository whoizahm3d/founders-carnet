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

const TALENT_PROFILE = {
  id: 1,
  user_id: 2,
  github_url: 'https://github.com/hamza-iqbal',
  headline: 'Backend Developer',
  linkedin_url: null,
  portfolio_url: null,
  experience: [
    {
      company: 'Existing Co',
      role: 'Junior Engineer',
      start_year: 2021,
      end_year: 2022,
      description: 'Built internal tools.',
    },
  ],
  education: [
    {
      institution: 'Existing College',
      degree: 'FSc',
      field_of_study: 'Pre-Engineering',
      start_year: 2016,
      end_year: 2018,
    },
  ],
  expected_salary_min: 150000,
  expected_salary_max: 220000,
  preferred_work_mode: 'hybrid',
  employment_type: 'full_time',
  consent_version: 'talent-profile-v1',
  consented_at: '2026-11-01T10:00:00Z',
};

const ECOSYSTEM_PROFILE = {
  id: 1,
  sector: 'fintech',
  stages: ['mvp'],
  skills: ['Python', 'SQL'],
  availability: 'open',
  ticket_min: null,
  ticket_max: null,
  location: 'Lahore',
  summary: 'Backend developer focused on APIs.',
  is_open: true,
  consent_version: 'ecosystem-v1',
  consented_at: '2026-11-01T10:00:00Z',
};

const FRESH_OPT = {
  id: 401,
  status: 'complete',
  target_role: 'Backend Engineer',
  suggestions: [
    {
      line_number: 1,
      before: 'Built payment APIs',
      after: 'Engineered FastAPI payment APIs',
      reasoning: 'Stronger verb.',
    },
  ],
  job_description: null,
  tailored_result: null,
  prompt_version: 'resume-optimizer-v2',
  model_name: 'gemini-2.5-flash',
  created_at: '2026-12-01T10:00:00Z',
  resume_freshness: {
    days_since_analysis: 7,
    is_stale: false,
  },
};

const STALE_OPT = {
  id: 402,
  status: 'complete',
  target_role: 'Platform Engineer',
  suggestions: [],
  job_description: null,
  tailored_result: null,
  prompt_version: 'resume-optimizer-v2',
  model_name: 'gemini-2.5-flash',
  created_at: '2026-08-01T10:00:00Z',
  resume_freshness: {
    days_since_analysis: 129,
    is_stale: true,
  },
};

const PREFILL_RESPONSE = {
  optimization_id: 401,
  headline: 'Senior Backend Engineer — FastAPI & PostgreSQL',
  skills: ['python', 'FastAPI', 'PostgreSQL'],
  experience: [
    {
      company: 'PayPak',
      role: 'Backend Engineer',
      start_year: 2022,
      end_year: 2025,
      description: 'Built settlement APIs.',
    },
  ],
  education: [
    {
      institution: 'FAST NUCES',
      degree: 'BS',
      field_of_study: 'Computer Science',
      start_year: 2018,
      end_year: 2022,
    },
  ],
};

async function seedTalentAuth(
  page: Page,
  options: {
    analyses?: unknown[];
    onProfilePut?: () => void;
    prefillStatusSequence?: number[];
  } = {}
) {
  const analyses = options.analyses ?? [FRESH_OPT, STALE_OPT];
  const prefillSeq = [...(options.prefillStatusSequence ?? [200])];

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
    if (route.request().method() === 'PUT') {
      options.onProfilePut?.();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TALENT_PROFILE),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(TALENT_PROFILE),
    });
  });

  await page.route('**/api/v1/matching/me/profile*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(ECOSYSTEM_PROFILE),
    });
  });

  await page.route('**/api/v1/resumes/history*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(analyses),
    });
  });

  await page.route('**/api/v1/talent/profile/prefill-from-resume/*', async (route) => {
    const nextStatus = prefillSeq.length > 0 ? prefillSeq.shift()! : 200;
    if (nextStatus !== 200) {
      await route.fulfill({
        status: nextStatus,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Resume profile suggestions could not be generated.' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(PREFILL_RESPONSE),
    });
  });

  await page.route('**/api/v1/matching/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });

  await page.route('**/api/v1/jobs/applications/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });

  await page.route('**/api/v1/jobs/saved*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });

  await page.route('**/api/v1/jobs?*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });
}

test('hides Import from resume button when no analyses exist', async ({ page }) => {
  await seedTalentAuth(page, { analyses: [] });
  await page.goto('/talent/profile');
  await expect(page.getByRole('heading', { name: 'Job seeker profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Import from resume' })).toHaveCount(0);
});

test('imports checked groups into form state without saving until Save profile', async ({
  page,
}) => {
  let profilePutCalls = 0;
  await seedTalentAuth(page, {
    analyses: [FRESH_OPT, STALE_OPT],
    onProfilePut: () => {
      profilePutCalls += 1;
    },
  });

  await page.goto('/talent/profile');
  const importBtn = page.getByRole('button', { name: 'Import from resume' });
  await expect(importBtn).toBeVisible();
  await importBtn.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Resume analysis')).toContainText('Backend Engineer');
  await expect(dialog.getByLabel('Resume analysis')).toContainText('Platform Engineer');

  await dialog.getByRole('button', { name: 'Fetch suggestions' }).click();

  // Current and suggested values render side-by-side
  await expect(dialog.getByText('Backend Developer')).toBeVisible();
  await expect(dialog.getByText('Senior Backend Engineer — FastAPI & PostgreSQL')).toBeVisible();
  await expect(dialog.getByText('PayPak')).toBeVisible();
  await expect(dialog.getByText('FAST NUCES')).toBeVisible();
  await expect(
    dialog.getByText('Suggestions come from your resume text. Check them before saving.')
  ).toBeVisible();

  // Uncheck Headline so only Skills, Experience, and Education apply
  const headlineCheckbox = dialog.locator('input[type="checkbox"]').first();
  await headlineCheckbox.uncheck();

  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);

  // Nothing sent to PUT /talent/me/profile on Apply
  expect(profilePutCalls).toBe(0);

  // Headline unchanged; skills merged without case-insensitive duplicate "python"; exp & edu appended
  await expect(page.locator('#headline')).toHaveValue('Backend Developer');
  await expect(page.locator('#skills')).toHaveValue('Python, SQL, FastAPI, PostgreSQL');
  await expect(page.getByText('Experience 1')).toBeVisible();
  await expect(page.getByText('Experience 2')).toBeVisible();
  await expect(page.getByText('Education 1')).toBeVisible();
  await expect(page.getByText('Education 2')).toBeVisible();

  // Saving sends PUT /talent/me/profile
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect.poll(() => profilePutCalls).toBe(1);
});

test('shows retry on 502 and recovers on retry', async ({ page }) => {
  await seedTalentAuth(page, {
    analyses: [FRESH_OPT],
    prefillStatusSequence: [502, 200],
  });

  await page.goto('/talent/profile');
  await page.getByRole('button', { name: 'Import from resume' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Fetch suggestions' }).click();
  await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByText('Senior Backend Engineer — FastAPI & PostgreSQL')).toBeVisible();
});

test('shows fresh and stale notes on resume page and talent dashboard', async ({ page }) => {
  // Fresh state
  await seedTalentAuth(page, { analyses: [FRESH_OPT] });
  await page.goto('/talent/resume');
  await expect(page.getByText('Analyzed 7 days ago.')).toBeVisible();

  await page.goto('/talent/dashboard');
  await expect(page.getByText('Analyzed 7 days ago.')).toBeVisible();

  // Stale state
  await page.unroute('**/api/v1/resumes/history*');
  await page.route('**/api/v1/resumes/history*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([STALE_OPT]),
    });
  });

  await page.goto('/talent/resume');
  await expect(
    page.getByText(
      'Your last resume analysis is 129 days old. If you changed jobs, projects or skills since then, upload the updated version.'
    )
  ).toBeVisible();

  await page.goto('/talent/dashboard');
  await expect(
    page.getByText(
      'Your last resume analysis is 129 days old. If you changed jobs, projects or skills since then, upload the updated version.'
    )
  ).toBeVisible();
});

for (const width of [390, 768, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedTalentAuth(page, { analyses: [STALE_OPT] });

    for (const route of ['/talent/profile', '/talent/resume', '/talent/dashboard']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Overflow on ${route} at ${width}px`).toBe(false);
    }

    await page.goto('/talent/profile');
    await page.getByRole('button', { name: 'Import from resume' }).click();
    await page.getByRole('button', { name: 'Fetch suggestions' }).click();
    await expect(page.getByRole('dialog').getByText('PayPak')).toBeVisible();
    const dialogOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(dialogOverflow, `Overflow with dialog open at ${width}px`).toBe(false);
  });
}
