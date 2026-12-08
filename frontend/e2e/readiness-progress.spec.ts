import { expect, test, type Page } from 'playwright/test';

const FOUNDER_USER = {
  id: 10,
  email: 'founder@carnet.pk',
  full_name: 'Bilal Ahmed',
  role: 'founder',
  is_active: true,
  email_verified: true,
  onboarding_seen_at: '2026-11-01T10:00:00Z',
  tour_completed_at: '2026-11-01T10:05:00Z',
};

const STARTUP_STUB = {
  id: 55,
  name: 'Karachi Ledger',
  description: 'Bookkeeping for SMEs in Karachi.',
  sector: 'fintech',
  stage: 'mvp',
  location: 'Karachi',
  business_model: 'Subscription',
  traction_summary: '10 pilot shops',
  customer_count: 10,
  monthly_revenue: 120000,
  skills: ['python'],
  funding_need_min: 1000000,
  funding_need_max: 5000000,
  team_size: 4,
  is_registered: true,
  offered_salary_min: null,
  offered_salary_max: null,
  work_mode: 'hybrid',
  is_verified: true,
};

function makeScore(
  id: number,
  createdAt: string,
  tractionScore: number,
  sinceLastScore: Record<string, unknown> | null | undefined,
  citesEvidence = false
) {
  return {
    id,
    startup_id: 55,
    rubric_version: 'readiness-v1',
    result: {
      rubric_version: 'readiness-v1',
      dimensions: [
        {
          dimension: 'problem_clarity',
          score: 3,
          reasoning: 'Clear problem.',
          next_action: 'Interview three shop owners.',
        },
        {
          dimension: 'market_definition',
          score: 3,
          reasoning: 'Karachi SMEs.',
          next_action: 'Estimate reachable segment.',
        },
        {
          dimension: 'differentiation',
          score: 2,
          reasoning: 'Local language UI.',
          next_action: 'Compare against existing tools.',
        },
        {
          dimension: 'business_model_coherence',
          score: 3,
          reasoning: 'Monthly PKR subscription.',
          next_action: 'Document unit costs.',
        },
        {
          dimension: 'traction',
          score: tractionScore,
          reasoning: '10 pilot shops and completed actions.',
          next_action: 'Convert pilots to paid.',
          cites_evidence: citesEvidence,
        },
        {
          dimension: 'team',
          score: 3,
          reasoning: 'Technical founder.',
          next_action: 'Add sales support.',
        },
        {
          dimension: 'scalability',
          score: 2,
          reasoning: 'Manual onboarding.',
          next_action: 'Automate setup.',
        },
      ],
    },
    ...(sinceLastScore !== undefined ? { since_last_score: sinceLastScore } : {}),
    created_at: createdAt,
  };
}

async function seedFounderAuth(page: Page) {
  await page.addInitScript((u) => {
    window.localStorage.setItem('carnet_token', 'stub-founder-token');
    window.localStorage.setItem('carnet_user', JSON.stringify(u));
  }, FOUNDER_USER);

  await page.route('**/api/v1/users/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(FOUNDER_USER),
    });
  });

  await page.route('**/api/v1/founders/me/startups*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([STARTUP_STUB]),
    });
  });
}

test.describe('Readiness progress & since last score', () => {
  test('renders deltas, hints, recalculation update, and no overflow at 1440, 768, 390', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderAuth(page);

    const firstScore = makeScore(1, '2026-12-01T10:00:00Z', 2, null);
    const secondScoreNoEvidence = makeScore(2, '2026-12-05T10:00:00Z', 2, {
      previous_score: 2.71,
      overall_delta: 0.0,
      dimension_deltas: { traction: 0, team: 0 },
      completed_actions_count: 0,
      practice_sessions_count: 0,
      profile_changed_since_last_score: false,
      evidence_used: false,
    });
    const thirdScoreWithEvidence = makeScore(
      3,
      '2026-12-08T10:00:00Z',
      3,
      {
        previous_score: 2.71,
        overall_delta: 0.14,
        dimension_deltas: { traction: 1, team: 0 },
        completed_actions_count: 2,
        practice_sessions_count: 1,
        profile_changed_since_last_score: false,
        evidence_used: true,
      },
      true
    );

    await page.route('**/api/v1/founders/me/action-items*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            user_id: 10,
            startup_id: 55,
            session_id: null,
            session_persona: null,
            text: 'Convert pilots to paid.',
            dimension: 'traction',
            status: 'done',
            created_at: '2026-12-02T10:00:00Z',
            completed_at: '2026-12-06T10:00:00Z',
          },
        ]),
      });
    });

    await page.route('**/api/v1/startups/55/readiness*', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([secondScoreNoEvidence, firstScore]),
        });
        return;
      }
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(thirdScoreWithEvidence),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/readiness');

    const card = page.getByTestId('since-last-score-card');
    await expect(card).toBeVisible();
    await expect(page.getByTestId('overall-delta-badge')).toContainText('Flat');
    await expect(card).toContainText('Recalculate to include your completed actions.');
    await expect(card).toContainText(
      'Your profile has not changed since the last score. Update it to reflect finished work.'
    );
    await expect(card.getByRole('link', { name: 'Update startup profile' })).toHaveAttribute(
      'href',
      '/founder/profile'
    );

    // Recalculate with my progress -> updates card & shows Reflects completed action
    await page.getByRole('button', { name: 'Recalculate with my progress' }).click();
    await expect(page.getByTestId('overall-delta-badge')).toContainText('Up (+0.1)');
    await expect(card).toContainText('2 actions completed');
    await expect(card).toContainText('1 practice sessions');
    await expect(page.getByText('Reflects completed action')).toBeVisible();

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }
  });

  test('first score hides Since your last score card and old response without since_last_score renders cleanly', async ({
    page,
  }) => {
    await seedFounderAuth(page);

    await page.route('**/api/v1/founders/me/action-items*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    // Omit since_last_score (old response shape)
    const oldShape = makeScore(1, '2026-11-10T10:00:00Z', 2, undefined);
    await page.route('**/api/v1/startups/55/readiness*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([oldShape]),
      });
    });

    await page.goto('/founder/readiness');
    await expect(page.getByText('Venture evaluation')).toBeVisible();
    await expect(page.getByTestId('since-last-score-card')).toHaveCount(0);
  });
});
