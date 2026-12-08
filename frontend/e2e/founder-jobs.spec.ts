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

const VERIFIED_STARTUP = {
  id: 55,
  name: 'BazaarFlow',
  description: 'Wholesale invoicing and inventory for Pakistani kiryana stores.',
  sector: 'fintech',
  stage: 'mvp',
  location: 'Lahore',
  business_model: 'SaaS subscription',
  traction_summary: '45 active stores in Lahore',
  customer_count: 45,
  monthly_revenue: 180000,
  skills: ['python', 'nextjs'],
  funding_need_min: 1000000,
  funding_need_max: 5000000,
  team_size: 6,
  is_registered: true,
  offered_salary_min: 120000,
  offered_salary_max: 220000,
  work_mode: 'hybrid',
  is_verified: true,
};

async function seedFounderAuth(page: Page) {
  await page.addInitScript((user) => {
    window.localStorage.setItem('carnet_token', 'stub-founder-token');
    window.localStorage.setItem('carnet_user', JSON.stringify(user));
  }, FOUNDER_USER);

  await page.route('**/api/v1/users/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(FOUNDER_USER),
    });
  });
}

for (const viewport of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]) {
  test.describe(`Founder Jobs (${viewport.name}px)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('nav shows Jobs, empty state, post, close/reopen, and delete with confirm', async ({
      page,
    }) => {
      await seedFounderAuth(page);

      const listings: Array<Record<string, unknown>> = [];
      let nextId = 201;

      await page.route('**/api/v1/founders/me/startups*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([VERIFIED_STARTUP]),
        });
      });

      await page.route('**/api/v1/startups/*/jobs*', async (route) => {
        if (route.request().method() === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(listings),
          });
          return;
        }
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON() as Record<string, unknown>;
          const created = {
            id: nextId++,
            startup_id: VERIFIED_STARTUP.id,
            startup_name: VERIFIED_STARTUP.name,
            title: body.title,
            description: body.description,
            employment_type: body.employment_type,
            location: body.location,
            is_remote: Boolean(body.is_remote),
            status: 'open',
            created_at: '2026-12-08T10:00:00Z',
            updated_at: null,
          };
          listings.unshift(created);
          await route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify(created),
          });
          return;
        }
        await route.fallback();
      });

      await page.route('**/api/v1/startups/*/job-applications*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        });
      });

      await page.route('**/api/v1/jobs/*', async (route) => {
        const url = route.request().url();
        const idMatch = url.match(/\/jobs\/(\d+)/);
        const targetId = idMatch ? Number(idMatch[1]) : 0;
        const idx = listings.findIndex((item) => item.id === targetId);
        if (route.request().method() === 'PATCH') {
          const patch = route.request().postDataJSON() as Record<string, unknown>;
          if (idx >= 0) {
            listings[idx] = { ...listings[idx], ...patch };
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(listings[idx]),
            });
            return;
          }
        }
        if (route.request().method() === 'DELETE') {
          if (idx >= 0) {
            listings.splice(idx, 1);
          }
          await route.fulfill({ status: 204, body: '' });
          return;
        }
        await route.fallback();
      });

      await page.goto('/founder/jobs');

      if (viewport.width >= 1280) {
        await expect(page.getByRole('link', { name: 'Jobs' })).toBeVisible();
      } else {
        await page.getByRole('button', { name: 'Open mobile navigation' }).click();
        await expect(page.getByRole('link', { name: 'Jobs' })).toBeVisible();
        await page.getByRole('button', { name: 'Close menu' }).click();
      }

      // Empty state when no listings
      await expect(page.getByText('No job listings yet')).toBeVisible();

      // Post a job and verify it appears
      await page.getByRole('button', { name: 'Post a job' }).first().click();
      await page.fill('#job-title', 'Full Stack Engineer');
      await page.selectOption('#job-employment-type', 'job');
      await page.fill('#job-location', 'Lahore');
      await page.fill(
        '#job-description',
        'Build Next.js and FastAPI features for SMEs across Lahore and Karachi.'
      );
      await page.getByRole('button', { name: 'Publish listing' }).click();

      const card = page.getByTestId('founder-job-card-201');
      await expect(card).toBeVisible();
      await expect(card).toContainText('Full Stack Engineer');
      await expect(card).toContainText('Open');

      // Close then reopen
      await card.getByRole('button', { name: 'Close' }).click();
      await expect(card).toContainText('Closed');
      await card.getByRole('button', { name: 'Reopen' }).click();
      await expect(card).toContainText('Open');

      // Delete with confirm
      await card.getByRole('button', { name: 'Delete' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('button', { name: 'Confirm delete' }).click();
      await expect(page.getByTestId('founder-job-card-201')).toHaveCount(0);
      await expect(page.getByText('No job listings yet')).toBeVisible();
    });

    test('unverified startup shows explanation and no create form', async ({ page }) => {
      await seedFounderAuth(page);

      await page.route('**/api/v1/founders/me/startups*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([{ ...VERIFIED_STARTUP, is_verified: false }]),
        });
      });

      await page.goto('/founder/jobs');

      await expect(page.getByText('Verified startup required')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Go to startup profile' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Post a job' })).toHaveCount(0);
    });

    test('applicants page updates status on PATCH and rolls back on failure', async ({
      page,
    }) => {
      await seedFounderAuth(page);

      const appRow = {
        id: 901,
        job_id: 201,
        candidate_user_id: 77,
        candidate_full_name: 'Sana Tariq',
        candidate_email: 'hidden@example.com',
        status: 'submitted',
        cover_letter: 'Three years building React and Python products in Karachi.',
        created_at: '2026-12-08T09:00:00Z',
        updated_at: null,
      };

      await page.route('**/api/v1/founders/me/startups*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([VERIFIED_STARTUP]),
        });
      });

      await page.route('**/api/v1/startups/*/jobs*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 201,
              startup_id: VERIFIED_STARTUP.id,
              startup_name: VERIFIED_STARTUP.name,
              title: 'Full Stack Engineer',
              description: 'Build core features.',
              employment_type: 'job',
              location: 'Lahore',
              is_remote: false,
              status: 'open',
              created_at: '2026-12-08T08:00:00Z',
              updated_at: null,
            },
          ]),
        });
      });

      await page.route('**/api/v1/startups/*/job-applications*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([appRow]),
        });
      });

      let patchCall = 0;
      await page.route('**/api/v1/job-applications/901*', async (route) => {
        patchCall += 1;
        if (patchCall === 1) {
          appRow.status = 'shortlisted';
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(appRow),
          });
          return;
        }
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Service unavailable' }),
        });
      });

      await page.goto('/founder/jobs/201/applicants');

      await expect(
        page.getByText(
          'Applicants choose what to share. Phone and email appear only if they agreed.'
        )
      ).toBeVisible();
      await expect(page.getByText('hidden@example.com')).toHaveCount(0);

      const container =
        viewport.width >= 768
          ? page.getByTestId('applicant-row-901')
          : page.getByTestId('applicant-card-901');
      const select =
        viewport.width >= 768
          ? container.getByLabel('Status for Sana Tariq')
          : container.getByLabel('Mobile status for Sana Tariq');

      await expect(container).toContainText('Sana Tariq');
      await expect(container).toContainText('Submitted');

      // Successful PATCH updates badge
      await select.selectOption('shortlisted');
      await expect(container).toContainText('Shortlisted');
      await expect(select).toHaveValue('shortlisted');

      // Failed PATCH rolls back and shows error
      await select.selectOption('rejected');
      await expect(container).toContainText('Shortlisted');
      await expect(select).toHaveValue('shortlisted');
      await expect(
        page.getByText('Service is temporarily unavailable. Please try again.')
      ).toBeVisible();
    });
  });
}
