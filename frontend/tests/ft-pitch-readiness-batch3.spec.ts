import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'batch3', 'session'].join('-');

async function seedFounderSession(page: Page) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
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

test.describe('Batch 3: Pitch practice, advisor feedback, and readiness guide', () => {
  test('pitch practice renders top-row rubric/status above chat, consistent question counter, static guides, and collapsible questions list', async ({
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
            id: 77,
            startup_id: 10,
            persona: 'Startup advisor, general questions',
            status: 'active',
            rubric_version: 'pitch-v1',
            turns_used: 2,
            max_turns: 20,
            scores: null,
            created_at: '2026-12-06T09:00:00Z',
            completed_at: null,
            turns: [
              { turn_number: 1, speaker: 'investor', content: 'First advisor question?' },
              { turn_number: 2, speaker: 'founder', content: 'First founder answer.' },
              { turn_number: 3, speaker: 'investor', content: 'Second advisor question?' },
              { turn_number: 4, speaker: 'founder', content: 'Second founder answer.' },
              { turn_number: 5, speaker: 'investor', content: 'Third advisor question?' },
            ],
          },
        ]),
      })
    );

    await page.goto('/founder/pitch');

    const rubricHeading = page.getByRole('heading', { name: 'Rubric guidance' });
    const statusHeading = page.getByRole('heading', { name: 'Session status' });
    const chatHeading = page.getByRole('heading', { name: 'Practice chat' });

    await expect(rubricHeading).toBeVisible();
    await expect(statusHeading).toBeVisible();
    await expect(chatHeading).toBeVisible();

    const rubricBox = await rubricHeading.boundingBox();
    const statusBox = await statusHeading.boundingBox();
    const chatBox = await chatHeading.boundingBox();
    expect(rubricBox).not.toBeNull();
    expect(statusBox).not.toBeNull();
    expect(chatBox).not.toBeNull();
    expect(chatBox!.y).toBeGreaterThan(rubricBox!.y);
    expect(chatBox!.y).toBeGreaterThan(statusBox!.y);

    // Consistent counter in both Session status and chat header
    await expect(page.getByText('Question 3 of 20')).toHaveCount(2);

    // Static reference blocks and new session types
    await expect(page.getByRole('heading', { name: 'Tips for a strong answer' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Key terms' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Common mistakes' })).toBeVisible();
    await expect(page.getByRole('button', { name: /General Q&A session/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /SECP and PSEB registration basics/i })).toBeVisible();

    // Collapsible session questions list (collapsed by default, sequential Q1/Q2/Q3)
    const questionsToggle = page.getByRole('button', { name: /Session questions \(3\)/i });
    await expect(questionsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#session-questions-list')).toHaveCount(0);

    await questionsToggle.click();
    await expect(questionsToggle).toHaveAttribute('aria-expanded', 'true');
    const questionsList = page.locator('#session-questions-list');
    await expect(questionsList).toBeVisible();
    await expect(questionsList).toContainText('Q1');
    await expect(questionsList).toContainText('Q2');
    await expect(questionsList).toContainText('Q3');
  });

  test('advisor session feedback omits Investor persona label and rubric scores, and fills right column', async ({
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
            id: 88,
            startup_id: 10,
            persona: 'Startup advisor, general questions',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 3,
            max_turns: 20,
            scores: {
              note: 'Advisor and general Q&A sessions are excluded from rubric scoring.',
            },
            created_at: '2026-12-06T09:00:00Z',
            completed_at: '2026-12-06T09:10:00Z',
            turns: [
              { turn_number: 1, speaker: 'investor', content: 'What are you building?' },
              { turn_number: 2, speaker: 'founder', content: 'A B2B payments tool.' },
              {
                turn_number: 3,
                speaker: 'investor',
                content: '1. Register with SECP. 2. Validate with 5 merchants.',
              },
            ],
          },
        ]),
      })
    );

    await page.goto('/founder/feedback?session_id=88');

    await expect(page.getByText(/Investor persona/i)).toHaveCount(0);
    await expect(page.getByText(/Session type: Startup advisor, general questions/i)).toBeVisible();
    await expect(page.getByText('Not scored, founder-led Q&A').first()).toBeVisible();
    await expect(page.getByText('Practice coverage')).toBeVisible();
    await expect(page.getByText('A rubric guide, not a funding probability.')).toBeVisible();
    await expect(page.getByText('What went well')).toBeVisible();
    await expect(page.getByText('What to improve')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Action plan' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Practice again' })).toBeVisible();
  });

  test('readiness page renders structured rubric explanation and keeps honesty caption', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedFounderSession(page);

    await page.route('**/api/v1/startups/10/readiness**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 5,
            startup_id: 10,
            rubric_version: 'readiness-v1',
            created_at: '2026-12-05T10:00:00Z',
            result: {
              dimensions: [
                {
                  dimension: 'problem_clarity',
                  score: 3,
                  reasoning: 'Clear pain point.',
                  next_action: 'Interview 5 more customers.',
                },
                {
                  dimension: 'market_definition',
                  score: 3,
                  reasoning: 'Defined target market.',
                  next_action: 'Refine segment size.',
                },
                {
                  dimension: 'differentiation',
                  score: 3,
                  reasoning: 'Distinct workflow.',
                  next_action: 'Compare local alternatives.',
                },
                {
                  dimension: 'business_model_coherence',
                  score: 3,
                  reasoning: 'Subscription pricing.',
                  next_action: 'Verify gross margin.',
                },
                {
                  dimension: 'traction',
                  score: 2,
                  reasoning: 'Early pilot stage.',
                  next_action: 'Convert pilots to paid.',
                },
                {
                  dimension: 'team',
                  score: 4,
                  reasoning: 'Relevant technical experience.',
                  next_action: 'Document domain advisors.',
                },
                {
                  dimension: 'scalability',
                  score: 3,
                  reasoning: 'Repeatable onboarding.',
                  next_action: 'Automate merchant setup.',
                },
              ],
            },
          },
        ]),
      })
    );

    await page.goto('/founder/readiness');

    await expect(page.getByRole('heading', { name: 'What the rubric measures' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'How the 1 to 5 scale maps to levels' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'How stage affects expectations' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How to read your result' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'How to improve it' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'What each lowest dimension usually needs' })
    ).toBeVisible();
    await expect(page.getByText('A rubric guide, not a funding probability.').first()).toBeVisible();
  });
});
