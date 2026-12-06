import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'batch5', 'session'].join('-');

async function seedFounderSession(page: Page, verified = true) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: verified,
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
        email_verified: verified,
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

test.describe('Batch 5 bug fixes', () => {
  test('pitch chat header sits at top of card and composer spans full width', async ({ page }) => {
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
            persona: 'Fundraising basics',
            status: 'active',
            rubric_version: 'pitch-v1',
            turns_used: 0,
            max_turns: 20,
            scores: null,
            created_at: '2026-12-06T09:00:00Z',
            completed_at: null,
            turns: [
              {
                turn_number: 1,
                speaker: 'investor',
                content:
                  'Let us work through Fundraising basics for PayPak. How much capital are you considering raising?',
              },
            ],
          },
        ]),
      })
    );

    await page.goto('/founder/pitch');

    const chatTitle = page.getByRole('heading', { name: 'Practice chat' });
    const textarea = page.locator('#pitch-answer-input');
    await expect(chatTitle).toBeVisible();
    await expect(textarea).toBeVisible();

    const titleBox = await chatTitle.boundingBox();
    const textareaBox = await textarea.boundingBox();
    expect(titleBox).not.toBeNull();
    expect(textareaBox).not.toBeNull();
    expect(titleBox!.y).toBeLessThan(textareaBox!.y);
    expect(textareaBox!.width).toBeGreaterThan(900);
  });

  test('feedback page has collapsible questions/transcript toggles and past sessions selector', async ({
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
            id: 91,
            startup_id: 10,
            persona: 'Fundraising basics',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 3,
            max_turns: 20,
            scores: {
              note: 'Advisor and topic sessions are excluded from rubric scoring.',
              summary: {
                key_takeaways: ['Focus on 12-month runway milestones.'],
                what_went_well: ['Clear capital allocation.'],
                what_to_improve: ['Add current monthly burn.'],
                next_steps: ['Update financial projections.', 'Confirm target round size.'],
              },
            },
            created_at: '2026-12-06T09:00:00Z',
            completed_at: '2026-12-06T09:10:00Z',
            turns: [
              { turn_number: 1, speaker: 'investor', content: 'How much are you raising?' },
              { turn_number: 2, speaker: 'founder', content: 'PKR 10M for 12 months.' },
            ],
          },
          {
            id: 90,
            startup_id: 10,
            persona: 'Seed-stage fintech investor',
            status: 'completed',
            rubric_version: 'pitch-v1',
            turns_used: 4,
            max_turns: 8,
            scores: {
              clarity: { score: 4, reasoning: 'Clear problem.' },
              confidence: { score: 4, reasoning: 'Direct answers.' },
              content: { score: 4, reasoning: 'Good traction.' },
            },
            created_at: '2026-12-05T09:00:00Z',
            completed_at: '2026-12-05T09:10:00Z',
            turns: [
              { turn_number: 1, speaker: 'investor', content: 'What problem do you solve?' },
              { turn_number: 2, speaker: 'founder', content: 'B2B settlements.' },
            ],
          },
        ]),
      })
    );

    await page.goto('/founder/feedback');

    const questionsBtn = page.getByRole('button', { name: /Session questions \(1\)/i });
    const transcriptBtn = page.getByRole('button', { name: /Transcript \(2\)/i });
    await expect(questionsBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(transcriptBtn).toHaveAttribute('aria-expanded', 'false');

    await questionsBtn.click();
    await expect(questionsBtn).toHaveAttribute('aria-expanded', 'true');
    await transcriptBtn.click();
    await expect(transcriptBtn).toHaveAttribute('aria-expanded', 'true');

    await expect(page.getByText('Past sessions')).toBeVisible();
    await page.getByRole('button', { name: /Seed-stage fintech investor/i }).click();
    await expect(page).toHaveURL(/session=90/);
    await expect(page.getByText(/Investor persona: Seed-stage fintech investor/i)).toBeVisible();
  });

  test('verify-email loads pending session without invalid-link flash or hydration console errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', (err) => errors.push(err.message));

    await seedFounderSession(page, false);
    await page.goto('/verify-email');

    await expect(
      page.getByText('Enter the 6-digit verification code sent to bilal@example.com.')
    ).toBeVisible();
    await expect(page.getByText('This verification link is invalid or incomplete.')).toHaveCount(0);

    const hydrationErrors = errors.filter((e) => /hydrat|did not match/i.test(e));
    expect(hydrationErrors).toEqual([]);
  });
});
