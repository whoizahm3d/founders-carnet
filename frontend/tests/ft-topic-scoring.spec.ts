import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'topic', 'session'].join('-');

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
    hasPhoto: false,
  });

  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [SESSION_CRED, userJson]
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
        has_photo: false,
      }),
    })
  );

  await page.route('**/api/v1/founders/me/startups', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 10,
          name: 'PayPak',
          sector: 'fintech',
          stage: 'seed',
          location: 'Lahore',
          description: 'Payments infrastructure',
          monthly_revenue_pkr: 500000,
          team_size: 6,
          website_url: 'https://paypak.example.com',
          pitch_deck_url: null,
          readiness_score: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ]),
    })
  );
}

test.describe('Batch 7: Scored topic sessions and unscored Q&A sessions', () => {
  test('scored topic session renders Clarity, Specificity, Evidence bars and non-overlapping progress rows', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedFounderSession(page);

    await page.route('**/api/v1/pitch/history**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 101,
            startup_id: 10,
            persona: 'Business model and pricing',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 3,
            max_turns: 20,
            scores: {
              note: 'Topic answer score, a practice guide, not a funding probability.',
              clarity: { score: 4, reasoning: 'Clear pricing tier.' },
              specificity: { score: 3, reasoning: 'Add unit cost breakdown.' },
              evidence: { score: 4, reasoning: 'Cited two paying pilots.' },
              summary: {
                key_takeaways: ['Document gross margin per merchant.'],
                what_went_well: ['Clear B2B subscription pricing.'],
                what_to_improve: ['Quantify onboarding cost.'],
                next_steps: ['Calculate contribution margin.', 'Validate renewal rate.'],
              },
            },
            created_at: '2026-12-06T09:00:00Z',
            completed_at: '2026-12-06T09:10:00Z',
            turns: [
              { turn_number: 1, speaker: 'investor', content: 'Who pays for your product?' },
              { turn_number: 2, speaker: 'founder', content: 'SMEs pay PKR 15,000 monthly.' },
            ],
          },
        ]),
      })
    );

    await page.goto('/founder/feedback?session=101');

    await expect(page.getByText('Session type: Business model and pricing')).toBeVisible();
    await expect(
      page.getByText('Topic answer score, a practice guide, not a funding probability.').first()
    ).toBeVisible();
    await expect(page.getByText('Clarity', { exact: true })).toBeVisible();
    await expect(page.getByText('Specificity', { exact: true })).toBeVisible();
    await expect(page.getByText('Evidence', { exact: true })).toBeVisible();
    await expect(page.getByText('3.7 / 5').first()).toBeVisible();
    await expect(page.getByText('Document gross margin per merchant.')).toBeVisible();

    // Verify no overlap in Progress across sessions row at 390px
    const labelBox = await page.getByText(/Business model and pricing ·/i).first().boundingBox();
    const scoreBox = await page.getByText('3.7 / 5').last().boundingBox();
    expect(labelBox).not.toBeNull();
    expect(scoreBox).not.toBeNull();
    expect(labelBox!.x + labelBox!.width).toBeLessThanOrEqual(scoreBox!.x + 1);
  });

  test('unscored General Q&A session shows Not scored, founder-led Q&A and Practice coverage', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderSession(page);

    await page.route('**/api/v1/pitch/history**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 102,
            startup_id: 10,
            persona: 'General Q&A session',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 3,
            max_turns: 20,
            scores: {
              note: 'Not scored, founder-led Q&A.',
              summary: {
                key_takeaways: ['Covered SECP filing sequence.'],
                what_went_well: ['Asked focused compliance questions.'],
                what_to_improve: ['Prepare company name options.'],
                next_steps: ['Check SECP eServices portal.', 'Gather director CNICs.'],
              },
            },
            created_at: '2026-12-06T10:00:00Z',
            completed_at: '2026-12-06T10:10:00Z',
            turns: [],
          },
          {
            id: 101,
            startup_id: 10,
            persona: 'Business model and pricing',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 3,
            max_turns: 20,
            scores: {
              note: 'Topic answer score, a practice guide, not a funding probability.',
              clarity: { score: 4, reasoning: 'Clear.' },
              specificity: { score: 4, reasoning: 'Specific.' },
              evidence: { score: 4, reasoning: 'Evidenced.' },
            },
            created_at: '2026-12-05T10:00:00Z',
            completed_at: '2026-12-05T10:10:00Z',
            turns: [],
          },
        ]),
      })
    );

    await page.goto('/founder/feedback?session=102');

    await expect(page.getByText('Not scored, founder-led Q&A').first()).toBeVisible();
    await expect(page.getByText('Practice coverage')).toBeVisible();
    await expect(page.getByText('Completed sessions: 2')).toBeVisible();
    await expect(page.getByText('Topics covered: Business model and pricing')).toBeVisible();
  });
});
