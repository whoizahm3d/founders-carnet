import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'founder'].join('-');
const SESSION_USER = JSON.stringify({
  id: 1,
  email: 'bilal@example.com',
  role: 'founder',
  fullName: 'Bilal Ahmed',
  emailVerified: true,
});

const STARTUP_STUB = {
  id: 1,
  founder_id: 1,
  name: 'Munshi Books',
  description: 'Automated accounting workflows for e-commerce founders',
  sector: 'fintech',
  stage: 'mvp',
  location: 'Karachi',
  business_model: 'SaaS subscription at PKR 5,000/mo per merchant',
  traction_summary: '12 active merchants, PKR 1.2M ARR',
  customer_count: 12,
  monthly_revenue: 100000,
  team_size: 6,
  is_registered: true,
  offered_salary_min: 80000,
  offered_salary_max: 200000,
  work_mode: 'hybrid',
  skills: ['Python', 'React'],
  is_verified: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function makeDimensions(score: number) {
  return [
    { dimension: 'problem_clarity', score, reasoning: 'Clear pain point.', next_action: 'Validate more.' },
    { dimension: 'market_definition', score, reasoning: 'Market sized.', next_action: 'Refine TAM.' },
    { dimension: 'differentiation', score, reasoning: 'Local focus.', next_action: 'Document moat.' },
    { dimension: 'business_model_coherence', score, reasoning: 'Aligned.', next_action: 'Model margins.' },
    { dimension: 'traction', score, reasoning: 'Growing.', next_action: 'Track churn.' },
    { dimension: 'team', score, reasoning: 'Strong team.', next_action: 'Add advisors.' },
    { dimension: 'scalability', score, reasoning: 'Cloud ready.', next_action: 'Automate onboarding.' },
  ];
}

// Intentionally out of chronological order
const OUT_OF_ORDER_READINESS = [
  {
    id: 3,
    startup_id: 1,
    rubric_version: 'readiness-v1',
    result: { rubric_version: 'readiness-v1', dimensions: makeDimensions(4) },
    created_at: '2026-03-10T10:00:00Z',
  },
  {
    id: 1,
    startup_id: 1,
    rubric_version: 'readiness-v1',
    result: { rubric_version: 'readiness-v1', dimensions: makeDimensions(2) },
    created_at: '2026-01-05T10:00:00Z',
  },
  {
    id: 2,
    startup_id: 1,
    rubric_version: 'readiness-v1',
    result: { rubric_version: 'readiness-v1', dimensions: makeDimensions(3) },
    created_at: '2026-02-15T10:00:00Z',
  },
];

async function stubFounderRoutes(page: import('playwright/test').Page) {
  await page.addInitScript(
    ([token, user]) => {
      window.sessionStorage.setItem('carnet_token', token as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [TOKEN, SESSION_USER]
  );

  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'bilal@example.com',
        role: 'founder',
        full_name: 'Bilal Ahmed',
        email_verified: true,
      }),
    })
  );

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([STARTUP_STUB]),
    })
  );

  await page.route('**/api/v1/startups/*/readiness*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(OUT_OF_ORDER_READINESS),
    })
  );

  await page.route('**/api/v1/matching/startups/*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/v1/pitch/history*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );

  await page.route('**/api/v1/founders/me/startups/*/verification-request', (route) =>
    route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' })
  );
}

test.describe('Readiness score chronological order', () => {
  test('renders readiness history in chronological ascending order on /founder/readiness', async ({
    page,
  }) => {
    await stubFounderRoutes(page);
    await page.goto('/founder/readiness');

    const historyToggle = page.getByRole('button', { name: /view score history/i });
    await expect(historyToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('readiness-history-point')).toHaveCount(0);

    await historyToggle.click();
    await expect(page.getByRole('button', { name: /hide score history/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    const points = page.getByTestId('readiness-history-point');
    await expect(points).toHaveCount(3);

    const timestamps = await points.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-created-at'))
    );
    expect(timestamps).toEqual([
      '2026-01-05T10:00:00Z',
      '2026-02-15T10:00:00Z',
      '2026-03-10T10:00:00Z',
    ]);
  });

  test('renders readiness history in chronological ascending order on /founder/dashboard', async ({
    page,
  }) => {
    await stubFounderRoutes(page);
    await page.goto('/founder/dashboard');

    const points = page.getByTestId('readiness-history-point');
    await expect(points).toHaveCount(3);

    const timestamps = await points.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-created-at'))
    );
    expect(timestamps).toEqual([
      '2026-01-05T10:00:00Z',
      '2026-02-15T10:00:00Z',
      '2026-03-10T10:00:00Z',
    ]);
  });
});
