/**
 * FT-talent-resume: Talent resume optimizer API integration tests.
 * Tests history load & render, PDF upload with consent header and suggestions,
 * generation_failed with retry button, 403 with profile link, 429 rate limit message,
 * and deleting a resume optimization from history.
 * FR-5, NFR-7, NFR-19.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'talent'].join('-');
const SESSION_USER = JSON.stringify({
  id: 2,
  email: 'hamza@example.com',
  role: 'talent',
  fullName: 'Hamza Iqbal',
});

const TINY_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n'
);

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
        id: 2,
        email: 'hamza@example.com',
        role: 'talent',
        full_name: 'Hamza Iqbal',
        email_verified: true,
      }),
    })
  );
}

test.describe('Talent resume optimizer page', () => {

  // -------------------------------------------------------------------------
  // 1. History loads and renders
  // -------------------------------------------------------------------------
  test('history loads and renders with suggestions and simulation notice', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    const historyStub = [
      {
        id: 101,
        status: 'complete',
        target_role: 'Lead Backend Engineer',
        suggestions: [
          {
            line_number: 14,
            before: 'Managed database migrations across clusters.',
            after: 'Orchestrated zero-downtime PostgreSQL migrations across 12 production clusters.',
            reasoning: 'Quantifies scale and clarifies zero-downtime reliability.',
          },
        ],
        prompt_version: 'resume-optimizer-v1',
        model_name: 'gemini-1.5-flash',
        created_at: '2026-11-20T10:00:00Z',
      },
    ];

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(historyStub),
      })
    );

    await page.goto('/talent/resume');

    // History item rendered
    await expect(page.locator('[data-testid="history-item-101"]')).toBeVisible();
    await expect(page.locator('[data-testid="history-item-101"]')).toContainText('Lead Backend Engineer');
    await expect(page.locator('[data-testid="history-item-101"]')).toContainText('1 suggestions');

    // Suggestions section rendered for the active item
    await expect(page.locator('h2:has-text("Editorial")')).toBeVisible();
    await expect(page.locator('[data-testid="suggestion-0"]')).toBeVisible();
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText('Line 14');
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText('Managed database migrations');
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText(
      'Orchestrated zero-downtime PostgreSQL migrations across 12 production clusters.'
    );
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText(
      'Quantifies scale and clarifies zero-downtime reliability.'
    );

    // Simulation notice must be visible
    await expect(page.getByText('Written by a language model simulation.')).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 2. Upload sends PDF body with consent header and renders suggestions
  // -------------------------------------------------------------------------
  test('upload sends application/pdf body with consent header and renders suggestions', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    let capturedHeaders: Record<string, string> = {};
    let capturedMethod = '';

    await page.route('**/api/v1/resumes/optimize*', (route) => {
      capturedMethod = route.request().method();
      capturedHeaders = route.request().headers();
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 102,
          status: 'complete',
          target_role: 'Distributed Systems Architect',
          suggestions: [
            {
              line_number: 5,
              before: 'Built backend in Go.',
              after: 'Architected high-throughput Go microservices handling 25k RPS.',
              reasoning: 'Highlights throughput metrics.',
            },
          ],
          prompt_version: 'resume-optimizer-v1',
          model_name: 'gemini-1.5-flash',
          created_at: '2026-11-29T12:00:00Z',
        }),
      });
    });

    await page.goto('/talent/resume');

    // Fill form
    await page.locator('#target-role').fill('Distributed Systems Architect');
    await page.locator('#resume-consent').check();
    await page.locator('#resume-file').setInputFiles({
      name: 'resume.pdf',
      mimeType: 'application/pdf',
      buffer: TINY_PDF_BUFFER,
    });

    // Submit
    const optimizeBtn = page.getByRole('button', { name: /optimize resume/i });
    await expect(optimizeBtn).toBeEnabled();
    await optimizeBtn.click();

    // Verify request headers
    expect(capturedMethod).toBe('POST');
    expect(capturedHeaders['content-type']).toContain('application/pdf');
    expect(capturedHeaders['x-resume-processing-consent']).toBe('true');
    expect(capturedHeaders['authorization']).toBe(`Bearer ${TOKEN}`);

    // Verify suggestions rendered
    await expect(page.locator('[data-testid="suggestion-0"]')).toBeVisible();
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText('Built backend in Go.');
    await expect(page.locator('[data-testid="suggestion-0"]')).toContainText(
      'Architected high-throughput Go microservices handling 25k RPS.'
    );
  });

  // -------------------------------------------------------------------------
  // 3. generation_failed shows retry button
  // -------------------------------------------------------------------------
  test('generation_failed shows readable message and retry button', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    const historyStub = [
      {
        id: 103,
        status: 'generation_failed',
        target_role: 'DevOps Lead',
        suggestions: null,
        prompt_version: 'resume-optimizer-v1',
        model_name: 'gemini-1.5-flash',
        created_at: '2026-11-25T08:00:00Z',
      },
    ];

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(historyStub),
      })
    );

    await page.goto('/talent/resume');

    // Notice for generation_failed
    await expect(
      page.getByText('Resume suggestions could not be generated; the uploaded resume is preserved in history.')
    ).toBeVisible();

    // Retry button visible
    await expect(page.getByRole('button', { name: /retry optimization/i })).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 4. 403 shows the talent profile link
  // -------------------------------------------------------------------------
  test('403 shows "Save your job seeker profile with consent first" with link to /talent/profile', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    await page.route('**/api/v1/resumes/optimize*', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          detail: 'Explicit consent is required to process resume text with the AI service',
        }),
      })
    );

    await page.goto('/talent/resume');

    // Fill and submit
    await page.locator('#target-role').fill('Security Engineer');
    await page.locator('#resume-consent').check();
    await page.locator('#resume-file').setInputFiles({
      name: 'resume.pdf',
      mimeType: 'application/pdf',
      buffer: TINY_PDF_BUFFER,
    });

    await page.getByRole('button', { name: /optimize resume/i }).click();

    // Verify error alert and profile link
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Save your job seeker profile with consent first');
    await expect(alert.locator('a[href="/talent/profile"]')).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // 5. 429 shows a readable rate limit message
  // -------------------------------------------------------------------------
  test('429 shows readable rate limit message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    );

    await page.route('**/api/v1/resumes/optimize*', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Rate limit exceeded' }),
      })
    );

    await page.goto('/talent/resume');

    // Fill and submit
    await page.locator('#target-role').fill('Staff Infrastructure Engineer');
    await page.locator('#resume-consent').check();
    await page.locator('#resume-file').setInputFiles({
      name: 'resume.pdf',
      mimeType: 'application/pdf',
      buffer: TINY_PDF_BUFFER,
    });

    await page.getByRole('button', { name: /optimize resume/i }).click();

    // Verify rate limit alert
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/too many requests/i);
  });

  // -------------------------------------------------------------------------
  // 6. Delete removes the row
  // -------------------------------------------------------------------------
  test('delete removes the optimization row from history', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    const historyStub = [
      {
        id: 105,
        status: 'complete',
        target_role: 'Full Stack Engineer',
        suggestions: [
          {
            line_number: 1,
            before: 'Web developer.',
            after: 'Senior full-stack engineer delivering SaaS apps.',
            reasoning: 'More professional framing.',
          },
        ],
        prompt_version: 'resume-optimizer-v1',
        model_name: 'gemini-1.5-flash',
        created_at: '2026-11-22T10:00:00Z',
      },
    ];

    await page.route('**/api/v1/resumes/history*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(historyStub),
      })
    );

    let deleteRequested = false;
    await page.route('**/api/v1/resumes/105', (route) => {
      if (route.request().method() === 'DELETE') {
        deleteRequested = true;
        return route.fulfill({ status: 204 });
      }
      return route.fallback();
    });

    await page.goto('/talent/resume');

    // Row exists initially
    const historyItem = page.locator('[data-testid="history-item-105"]');
    await expect(historyItem).toBeVisible();
    await expect(historyItem).toContainText('Full Stack Engineer');

    // Click delete
    const deleteBtn = page.getByRole('button', { name: /delete optimization for full stack engineer/i });
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    // Row should be removed
    expect(deleteRequested).toBe(true);
    await expect(historyItem).toBeHidden();
  });
});
