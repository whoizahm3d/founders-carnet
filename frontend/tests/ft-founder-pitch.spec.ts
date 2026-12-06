/**
 * FT-founder-pitch: Founder pitch simulation and feedback API integration tests (FR-5, FR-6, NFR-6).
 * Verifies:
 * - Empty state when no startup profile exists
 * - Collapsible instructions card and localStorage persistence
 * - Starter chip filling the textarea
 * - Shift+Enter inserting a newline and Enter sending
 * - Counter updates and session staying open after two answers
 * - End session and get feedback confirm flow then navigating to /founder/feedback
 * - Error state showing Try again and keeping the founder text
 * - Refresh resuming active session
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'founder'].join('-');
const SESSION_USER = JSON.stringify({
  id: 1,
  email: 'bilal@example.com',
  role: 'founder',
  fullName: 'Bilal Ahmed',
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
  skills: ['Python', 'React'],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const ACTIVE_SESSION = {
  id: 42,
  startup_id: 1,
  persona: 'Seed-stage fintech investor',
  status: 'active',
  created_at: '2026-03-01T10:00:00Z',
  turns_used: 0,
  max_turns: 8,
  turns: [
    {
      turn_number: 1,
      speaker: 'investor',
      content: 'What is your core value proposition and who is your target customer in Pakistan?',
    },
  ],
  scores: null,
};

const COMPLETED_SESSION = {
  id: 42,
  startup_id: 1,
  persona: 'Seed-stage fintech investor',
  status: 'completed',
  created_at: '2026-03-01T10:00:00Z',
  turns_used: 2,
  max_turns: 8,
  turns: [
    {
      turn_number: 1,
      speaker: 'investor',
      content: 'What is your core value proposition and who is your target customer in Pakistan?',
    },
    {
      turn_number: 2,
      speaker: 'founder',
      content: 'We automate bookkeeping for Shopify merchants across Pakistan.',
    },
    {
      turn_number: 3,
      speaker: 'investor',
      content: 'How do you defend against existing accounting software in the market?',
    },
    {
      turn_number: 4,
      speaker: 'founder',
      content: 'Our direct bank integrations and local tax compliance automation are uniquely tailored.',
    },
  ],
  scores: {
    clarity: {
      score: 4,
      reasoning: 'Your value proposition was concise and direct. Keep target customer descriptions this clear.',
    },
    confidence: {
      score: 4,
      reasoning: 'Answers were direct and supported by specific operational examples.',
    },
    content: {
      score: 3,
      reasoning: 'Explain your unit economics and local acquisition channels with more precision.',
    },
  },
};

async function injectSession(page: import('playwright/test').Page) {
  await page.addInitScript(([token, user]) => {
    window.sessionStorage.setItem('carnet_token', token as string);
    window.sessionStorage.setItem('carnet_user', user as string);
  }, [TOKEN, SESSION_USER]);
}

async function stubUsersMe(page: import('playwright/test').Page) {
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'bilal@example.com',
        role: 'founder',
        full_name: 'Bilal Ahmed',
      }),
    })
  );
}

test.describe('FT-founder-pitch: Pitch simulation and feedback', () => {
  test('shows empty state when founder has no startup profile yet', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/pitch');

    await expect(page.getByText('Add your startup profile first.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Go to startup profile' })).toBeVisible();
  });

  test('instructions card is visible and collapse state is remembered', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([STARTUP_STUB]),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/pitch/history**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/pitch');

    const toggle = page.getByRole('button', { name: 'How pitch practice works' });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Pick a persona or session topic below, then start a session.')).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await page.reload();
    await expect(page.getByRole('button', { name: 'How pitch practice works' })).toHaveAttribute('aria-expanded', 'false');
  });

  test('starter chip fills box, Shift+Enter adds newline, Enter sends, stays open after two answers, and End session confirms to feedback', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([STARTUP_STUB]),
        });
        return;
      }
      await route.fallback();
    });

    let historyCalls = 0;
    await page.route('**/api/v1/pitch/history**', async (route) => {
      if (route.request().method() === 'GET') {
        historyCalls += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(historyCalls > 1 ? [COMPLETED_SESSION] : []),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/pitch/sessions', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(ACTIVE_SESSION),
        });
        return;
      }
      await route.fallback();
    });

    let turnCount = 0;
    const sentAnswers: string[] = [];
    await page.route('**/api/v1/pitch/sessions/42/turns', async (route) => {
      if (route.request().method() === 'POST') {
        turnCount += 1;
        const body = route.request().postDataJSON() as { answer: string };
        sentAnswers.push(body.answer);
        if (turnCount === 1) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ...ACTIVE_SESSION,
              turns_used: 1,
              turns: [
                ...ACTIVE_SESSION.turns,
                { turn_number: 2, speaker: 'founder', content: body.answer },
                { turn_number: 3, speaker: 'investor', content: 'Who pays you and how much?' },
              ],
            }),
          });
        } else {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ...ACTIVE_SESSION,
              turns_used: 2,
              turns: [
                ...ACTIVE_SESSION.turns,
                { turn_number: 2, speaker: 'founder', content: sentAnswers[0] },
                { turn_number: 3, speaker: 'investor', content: 'Who pays you and how much?' },
                { turn_number: 4, speaker: 'founder', content: body.answer },
                { turn_number: 5, speaker: 'investor', content: 'What is your monthly churn?' },
              ],
            }),
          });
        }
        return;
      }
      await route.fallback();
    });

    let completedCalled = 0;
    await page.route('**/api/v1/pitch/sessions/42/complete', async (route) => {
      if (route.request().method() === 'POST') {
        completedCalled += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(COMPLETED_SESSION),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/pitch');

    await page.getByRole('button', { name: 'Start a new session' }).first().click();
    await expect(page.getByText('Question 1 of 8').first()).toBeVisible();

    // Starter chip fills box
    const chip = page.getByRole('button', { name: 'Explain your startup in two sentences' });
    await chip.click();
    const textarea = page.getByLabel('Your message');
    await expect(textarea).toHaveValue('Explain your startup in two sentences');

    // Shift+Enter inserts a newline, Enter sends
    await textarea.fill('Line one');
    await textarea.press('Shift+Enter');
    await textarea.type('Line two');
    await expect(textarea).toHaveValue('Line one\nLine two');
    await textarea.press('Enter');

    await expect.poll(() => turnCount).toBe(1);
    expect(sentAnswers[0]).toBe('Line one\nLine two');
    await expect(page.getByText('Question 2 of 8').first()).toBeVisible();

    // Second answer: session must stay open and not navigate
    await textarea.fill('Merchants pay PKR 5,000 per month.');
    await textarea.press('Enter');
    await expect.poll(() => turnCount).toBe(2);
    await expect(page.getByText('Question 3 of 8').first()).toBeVisible();
    expect(page.url()).toContain('/founder/pitch');

    // End session and get feedback with confirm step
    await page.getByRole('button', { name: 'End session and get feedback' }).click();
    await page.getByRole('button', { name: 'Confirm end' }).click();

    await expect.poll(() => completedCalled).toBe(1);
    await page.waitForURL('**/founder/feedback?session_id=42');
    await expect(page.getByText(/Session average/i)).toBeVisible();
  });

  test('error state shows Try again and keeps the founder text', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([STARTUP_STUB]),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/pitch/sessions', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(ACTIVE_SESSION),
        });
        return;
      }
      await route.fallback();
    });

    let attempt = 0;
    await page.route('**/api/v1/pitch/sessions/42/turns', async (route) => {
      if (route.request().method() === 'POST') {
        attempt += 1;
        if (attempt === 1) {
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'The language model is temporarily unreachable.' }),
          });
        } else {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(COMPLETED_SESSION),
          });
        }
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/pitch/history**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([COMPLETED_SESSION]),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/pitch');

    await page.getByRole('button', { name: 'Start a new session' }).first().click();

    const textarea = page.getByLabel('Your message');
    await textarea.fill('We automate bookkeeping for Shopify merchants.');
    await page.getByRole('button', { name: 'Send' }).click();

    await expect(page.getByText('The service is temporarily unreachable. Your message is kept below.')).toBeVisible();
    await expect(textarea).toHaveValue('We automate bookkeeping for Shopify merchants.');

    const tryAgain = page.getByRole('button', { name: 'Try again' });
    await expect(tryAgain).toBeVisible();
    await tryAgain.click();

    await expect.poll(() => attempt).toBe(2);
    await page.waitForURL('**/founder/feedback?session_id=42');
  });

  test('refresh resumes active session with unanswered founder turn', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    const pendingActiveSession = {
      ...ACTIVE_SESSION,
      turns_used: 1,
      turns: [
        {
          turn_number: 1,
          speaker: 'investor',
          content: 'What is your core value proposition and who is your target customer in Pakistan?',
        },
        {
          turn_number: 2,
          speaker: 'founder',
          content: 'We automate bookkeeping for Shopify merchants across Pakistan.',
        },
      ],
    };

    const resumedWithFollowup = {
      ...pendingActiveSession,
      turns: [
        ...pendingActiveSession.turns,
        {
          turn_number: 3,
          speaker: 'investor',
          content: 'What is your monthly customer acquisition cost?',
        },
      ],
    };

    await page.route('**/api/v1/founders/me/startups', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([STARTUP_STUB]),
        });
        return;
      }
      await route.fallback();
    });

    await page.route('**/api/v1/pitch/history**', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([pendingActiveSession]),
        });
        return;
      }
      await route.fallback();
    });

    let turnRequests = 0;
    await page.route('**/api/v1/pitch/sessions/42/turns', async (route) => {
      if (route.request().method() === 'POST') {
        turnRequests += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(resumedWithFollowup),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto('/founder/pitch');

    await expect.poll(() => turnRequests).toBe(1);
    await expect(page.getByText('Session active')).toBeVisible();
    await expect(page.getByText('What is your monthly customer acquisition cost?')).toBeVisible();
  });
});
