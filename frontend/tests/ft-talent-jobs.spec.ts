/**
 * FT-talent-jobs: Talent jobs and internships integration tests.
 * Tests listing open jobs, filtering by internship, optimistic save/unsave,
 * applying with cover letter and moving to My applications, 409 duplicate error,
 * and graceful partial failure when saved endpoint returns 502.
 * FR-6, FR-24, FR-25.
 */

import { test, expect } from 'playwright/test';

const TOKEN = ['stub', 'talent'].join('-');
const SESSION_USER = JSON.stringify({
  id: 2,
  email: 'hamza@example.com',
  role: 'talent',
  fullName: 'Hamza Iqbal',
});

const OPEN_JOBS_STUB = [
  {
    id: 1,
    startup_id: 10,
    startup_name: 'Chenab Pay',
    title: 'Software Engineering Intern',
    description: 'Build backend settlement microservices with Go and PostgreSQL.',
    employment_type: 'internship',
    location: 'Lahore',
    is_remote: false,
    status: 'open',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: null,
  },
  {
    id: 2,
    startup_id: 11,
    startup_name: 'Ravi Health',
    title: 'DevOps Engineer',
    description: 'Manage Kubernetes infrastructure and automated CI/CD deployments.',
    employment_type: 'job',
    location: 'Karachi',
    is_remote: true,
    status: 'open',
    created_at: '2026-11-21T10:00:00Z',
    updated_at: null,
  },
];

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
      }),
    })
  );
}

test.describe('Talent job board page', () => {

  // -------------------------------------------------------------------------
  // 1. Lists open jobs
  // -------------------------------------------------------------------------
  test('lists open jobs from backend API', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(OPEN_JOBS_STUB),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.goto('/talent/jobs');

    const job1 = page.locator('[data-testid="job-card-1"]');
    await expect(job1).toBeVisible();
    await expect(job1).toContainText('Software Engineering Intern');
    await expect(job1).toContainText('Chenab Pay');
    await expect(job1).toContainText('Internship');

    const job2 = page.locator('[data-testid="job-card-2"]');
    await expect(job2).toBeVisible();
    await expect(job2).toContainText('DevOps Engineer');
    await expect(job2).toContainText('Ravi Health');
    await expect(job2).toContainText('Job');
  });

  // -------------------------------------------------------------------------
  // 2. Filter by internship narrows the list
  // -------------------------------------------------------------------------
  test('filter by internship narrows the list', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(OPEN_JOBS_STUB),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.goto('/talent/jobs');

    await expect(page.locator('[data-testid="job-card-1"]')).toBeVisible();
    await expect(page.locator('[data-testid="job-card-2"]')).toBeVisible();

    // Uncheck "Job" filter to show only internships
    await page.locator('#filter-job').uncheck();

    // Internship should remain visible; Job should be hidden
    await expect(page.locator('[data-testid="job-card-1"]')).toBeVisible();
    await expect(page.locator('[data-testid="job-card-2"]')).toBeHidden();
  });

  // -------------------------------------------------------------------------
  // 3. Save and unsave call the right endpoints
  // -------------------------------------------------------------------------
  test('save and unsave call the right endpoints with optimistic update', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(OPEN_JOBS_STUB),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    let savedCalled = false;
    let unsavedCalled = false;

    await page.route('**/api/v1/jobs/1/save', (route) => {
      if (route.request().method() === 'POST') {
        savedCalled = true;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ job_id: 1, saved: true }) });
      }
      if (route.request().method() === 'DELETE') {
        unsavedCalled = true;
        return route.fulfill({ status: 204 });
      }
      return route.fallback();
    });

    await page.goto('/talent/jobs');

    const job1Card = page.locator('[data-testid="job-card-1"]');
    const saveBtn = job1Card.getByRole('button', { name: /^save$/i });
    await expect(saveBtn).toBeVisible();

    // Click Save
    await saveBtn.click();
    expect(savedCalled).toBe(true);

    // Button updates to Saved optimistically
    await expect(job1Card.getByRole('button', { name: /^saved$/i })).toBeVisible();

    // Appears in Saved roles section
    const savedCard = page.locator('[data-testid="saved-card-1"]');
    await expect(savedCard).toBeVisible();

    // Click Saved again to unsave
    await job1Card.getByRole('button', { name: /^saved$/i }).click();
    expect(unsavedCalled).toBe(true);

    // Button updates back to Save
    await expect(job1Card.getByRole('button', { name: /^save$/i })).toBeVisible();
    await expect(savedCard).toBeHidden();
  });

  // -------------------------------------------------------------------------
  // 4. Apply sends cover letter and moves job to My applications
  // -------------------------------------------------------------------------
  test('apply sends the cover letter and moves the job to My applications', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([OPEN_JOBS_STUB[0]]),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    let capturedPayload: { cover_letter?: string | null } = {};

    await page.route('**/api/v1/jobs/1/applications', (route) => {
      capturedPayload = JSON.parse(route.request().postData() || '{}');
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 501,
          job_id: 1,
          job_title: 'Software Engineering Intern',
          startup_id: 10,
          startup_name: 'Chenab Pay',
          status: 'submitted',
          cover_letter: 'I have practical Go experience.',
          created_at: '2026-11-29T12:00:00Z',
          updated_at: null,
        }),
      });
    });

    await page.goto('/talent/jobs');

    const job1Card = page.locator('[data-testid="job-card-1"]');
    const applyBtn = job1Card.getByRole('button', { name: /^apply$/i });
    await expect(applyBtn).toBeVisible();

    // Click Apply -> open dialog
    await applyBtn.click();
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();

    // Fill cover letter
    await dialog.locator('#cover-letter').fill('I have practical Go experience.');

    // Advance 3-step flow and submit application
    await dialog.getByRole('button', { name: /^next$/i }).click();
    await dialog.getByRole('button', { name: /^next$/i }).click();
    await dialog.getByRole('button', { name: /submit application/i }).click();

    expect(capturedPayload.cover_letter).toBe('I have practical Go experience.');
    await expect(dialog).toBeHidden();

    // Job card should now show applied status instead of Apply button
    await expect(job1Card.getByRole('button', { name: /^apply$/i })).toBeHidden();
    await expect(job1Card).toContainText(/applied:\s*submitted/i);

    // Appears in My applications section
    const appCard = page.locator('[data-testid="app-card-501"]');
    await expect(appCard).toBeVisible();
    await expect(appCard).toContainText('Software Engineering Intern');
    await expect(appCard).toContainText('submitted');
  });

  // -------------------------------------------------------------------------
  // 5. 409 on duplicate shows a readable message
  // -------------------------------------------------------------------------
  test('409 on duplicate shows a readable message', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([OPEN_JOBS_STUB[0]]),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) })
    );

    await page.route('**/api/v1/jobs/1/applications', (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Already applied to this listing' }),
      })
    );

    await page.goto('/talent/jobs');

    await page.locator('[data-testid="job-card-1"]').getByRole('button', { name: /^apply$/i }).click();
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /^next$/i }).click();
    await dialog.getByRole('button', { name: /^next$/i }).click();
    await dialog.getByRole('button', { name: /submit application/i }).click();

    // Verify readable error alert
    const alert = page.locator('[role="alert"]').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/already applied/i);
  });

  // -------------------------------------------------------------------------
  // 6. One failing section (saved returns 502) leaves browse and applications visible
  // -------------------------------------------------------------------------
  test('one failing section (saved returns 502) leaves browse and applications visible', async ({ page }) => {
    await injectSession(page);
    await stubUsersMe(page);

    await page.route('**/api/v1/jobs?*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([OPEN_JOBS_STUB[0]]),
      })
    );
    await page.route('**/api/v1/jobs/saved', (route) =>
      route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Service unavailable' }),
      })
    );
    await page.route('**/api/v1/jobs/applications/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 701,
            job_id: 99,
            job_title: 'Data Engineer',
            startup_id: 15,
            startup_name: 'Indus AI',
            status: 'reviewing',
            cover_letter: null,
            created_at: '2026-11-28T00:00:00Z',
            updated_at: null,
          },
        ]),
      })
    );

    await page.goto('/talent/jobs');

    // Browse listings section is visible with dd/mm/yyyy date
    const browseCard = page.locator('[data-testid="job-card-1"]');
    await expect(browseCard).toBeVisible();
    await expect(browseCard).toContainText('Software Engineering Intern');
    await expect(browseCard).toContainText('20/11/2026');

    // Saved section shows an error alert inside its card surface
    const savedSection = page.locator('section[aria-labelledby="saved-heading"]');
    await expect(savedSection).toBeVisible();
    const savedAlert = savedSection.locator('[role="alert"]').first();
    await expect(savedAlert).toBeVisible();
    await expect(savedAlert).toContainText(/service unavailable/i);

    // My applications section is visible with dd/mm/yyyy date
    const appCard = page.locator('[data-testid="app-card-701"]');
    await expect(appCard).toBeVisible();
    await expect(appCard).toContainText('Data Engineer');
    await expect(appCard).toContainText('reviewing');
    await expect(appCard).toContainText('28/11/2026');
  });
});
