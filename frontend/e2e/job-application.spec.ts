import { expect, test, type Page } from 'playwright/test';

const TALENT_USER = {
  id: 21,
  email: 'talent@carnet.pk',
  full_name: 'Hamza Iqbal',
  role: 'talent',
  is_active: true,
  email_verified: true,
  onboarding_seen_at: '2026-11-01T10:00:00Z',
  tour_completed_at: '2026-11-01T10:05:00Z',
};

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

const JOB_WITH_QUESTIONS = {
  id: 101,
  startup_id: 55,
  startup_name: 'BazaarFlow',
  title: 'Backend Engineer',
  description: 'Build FastAPI services for SMEs in Lahore.',
  employment_type: 'job',
  location: 'Lahore, Pakistan',
  is_remote: true,
  screening_questions: ['What FastAPI APIs have you built?'],
  status: 'open',
  created_at: '2026-12-08T08:00:00Z',
  updated_at: null,
};

async function seedAuth(page: Page, user: typeof TALENT_USER | typeof FOUNDER_USER) {
  await page.addInitScript((u) => {
    window.localStorage.setItem('carnet_token', 'stub-token');
    window.localStorage.setItem('carnet_user', JSON.stringify(u));
  }, user);

  await page.route('**/api/v1/users/me*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(user),
    });
  });
}

for (const viewport of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]) {
  test.describe(`Richer job application (${viewport.name}px)`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('3-step apply flow, missing answer block, checkbox default, review, 422 mapping, and withdraw rollback', async ({
      page,
    }) => {
      await seedAuth(page, TALENT_USER);

      const applications: Array<Record<string, unknown>> = [];
      let capturedPayload: Record<string, unknown> | null = null;
      let postAttempt = 0;

      await page.route('**/api/v1/jobs?*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([JOB_WITH_QUESTIONS]),
        });
      });

      await page.route('**/api/v1/jobs/saved*', async (route) => {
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
          body: JSON.stringify(applications),
        });
      });

      await page.route('**/api/v1/resumes/history*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 77,
              target_role: 'Backend Engineer',
              status: 'completed',
              suggestions: [],
              prompt_version: 'v1',
              model_name: 'gemini-3.1-flash-lite',
              created_at: '2026-12-01T10:00:00Z',
            },
          ]),
        });
      });

      await page.route('**/api/v1/jobs/101/applications*', async (route) => {
        postAttempt += 1;
        capturedPayload = route.request().postDataJSON() as Record<string, unknown>;
        if (postAttempt === 1) {
          await route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({
              detail: [
                {
                  loc: ['body', 'phone'],
                  msg: 'Enter a valid Pakistani mobile number',
                },
              ],
            }),
          });
          return;
        }
        const created = {
          id: 501,
          job_id: 101,
          job_title: 'Backend Engineer',
          startup_id: 55,
          startup_name: 'BazaarFlow',
          status: 'submitted',
          cover_letter: capturedPayload.cover_letter,
          phone: capturedPayload.share_contact ? capturedPayload.phone : null,
          share_contact: capturedPayload.share_contact,
          resume_optimization_id: capturedPayload.resume_optimization_id,
          resume_summary: {
            id: 77,
            target_role: 'Backend Engineer',
            status: 'completed',
            created_at: '2026-12-01T10:00:00Z',
          },
          answers: capturedPayload.answers,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: null,
        };
        applications.unshift(created);
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(created),
        });
      });

      let withdrawAttempt = 0;
      await page.route('**/api/v1/jobs/applications/501/withdraw*', async (route) => {
        withdrawAttempt += 1;
        if (withdrawAttempt === 1) {
          await route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'Service unavailable' }),
          });
          return;
        }
        applications[0] = { ...applications[0], status: 'withdrawn' };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(applications[0]),
        });
      });

      await page.goto('/talent/jobs');

      await page.getByTestId('job-card-101').getByRole('button', { name: /^apply$/i }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      // Missing screening answer blocks Next
      await dialog.getByRole('button', { name: /^next$/i }).click();
      await expect(dialog.getByText('Please answer this screening question.')).toBeVisible();
      await expect(dialog.getByText('Step 1 of 3: Details')).toBeVisible();

      // Fill Step 1
      await dialog.locator('#cover-letter').fill('Built FastAPI services in Lahore.');
      await dialog.locator('#applicant-phone').fill('0300 1234567');
      await dialog.locator('#applicant-resume').selectOption('77');
      await dialog.locator('#screening-answer-0').fill('Shipped two FastAPI backends.');
      await dialog.getByRole('button', { name: /^next$/i }).click();

      // Step 2: checkbox unchecked by default
      await expect(dialog.getByText('Step 2 of 3: Sharing')).toBeVisible();
      const shareCheckbox = dialog.locator('#share-contact-checkbox');
      await expect(shareCheckbox).not.toBeChecked();
      await dialog.getByRole('button', { name: /^next$/i }).click();

      // Step 3: Review shows entered data
      await expect(dialog.getByText('Step 3 of 3: Review')).toBeVisible();
      const review = dialog.getByTestId('apply-review-summary');
      await expect(review).toContainText('Built FastAPI services in Lahore.');
      await expect(review).toContainText('0300 1234567');
      await expect(review).toContainText('Backend Engineer');
      await expect(review).toContainText('No');
      await expect(review).toContainText('Shipped two FastAPI backends.');

      // First submit returns 422 mapped back to phone field on Step 1
      await dialog.getByRole('button', { name: /submit application/i }).click();
      await expect(dialog.getByText('Step 1 of 3: Details')).toBeVisible();
      await expect(dialog.getByText(/valid Pakistani mobile number/i)).toBeVisible();

      // Advance again and submit -> 201
      await dialog.getByRole('button', { name: /^next$/i }).click();
      await dialog.getByRole('button', { name: /^next$/i }).click();
      await dialog.getByRole('button', { name: /submit application/i }).click();

      await expect(dialog).toBeHidden();
      expect(capturedPayload).toMatchObject({
        cover_letter: 'Built FastAPI services in Lahore.',
        phone: '0300 1234567',
        share_contact: false,
        resume_optimization_id: 77,
        answers: [
          {
            question: 'What FastAPI APIs have you built?',
            answer: 'Shipped two FastAPI backends.',
          },
        ],
      });

      // Expand My applications row
      const appCard = page.getByTestId('app-card-501');
      await appCard.getByRole('button', { name: 'View details' }).click();
      await expect(page.getByTestId('app-details-501')).toContainText(
        'Shipped two FastAPI backends.'
      );

      // Withdraw fails first -> rolls back to submitted
      await appCard.getByRole('button', { name: 'Withdraw' }).click();
      await page.getByRole('button', { name: 'Confirm withdraw' }).click();
      await expect(appCard).toContainText('submitted');

      // Withdraw succeeds second time -> withdrawn
      await appCard.getByRole('button', { name: 'Withdraw' }).click();
      await page.getByRole('button', { name: 'Confirm withdraw' }).click();
      await expect(appCard).toContainText('withdrawn');
    });

    test('founder screening question repeater caps at 5 and applicants row hides/shows contact', async ({
      page,
    }) => {
      await seedAuth(page, FOUNDER_USER);

      await page.route('**/api/v1/founders/me/startups*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([STARTUP_STUB]),
        });
      });

      await page.route('**/api/v1/startups/*/jobs*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([JOB_WITH_QUESTIONS]),
        });
      });

      await page.route('**/api/v1/startups/*/job-applications*', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 801,
              job_id: 101,
              candidate_user_id: 31,
              candidate_full_name: 'Ayesha Khan',
              candidate_email: null,
              phone: null,
              share_contact: false,
              status: 'submitted',
              cover_letter: 'Interested in backend engineering.',
              answers: [
                {
                  question: 'What FastAPI APIs have you built?',
                  answer: 'Built a billing API.',
                },
              ],
              profile_snapshot: {
                headline: 'Backend Developer',
                skills: ['python', 'fastapi'],
              },
              created_at: '2026-12-08T09:00:00Z',
              updated_at: null,
            },
            {
              id: 802,
              job_id: 101,
              candidate_user_id: 32,
              candidate_full_name: 'Usman Ali',
              candidate_email: 'usman@carnet.pk',
              phone: '+923001234567',
              share_contact: true,
              status: 'reviewing',
              cover_letter: 'Ready to start in Lahore.',
              answers: [
                {
                  question: 'What FastAPI APIs have you built?',
                  answer: 'Built logistics APIs.',
                },
              ],
              profile_snapshot: {
                headline: 'Senior Python Dev',
                skills: ['python', 'postgres'],
              },
              created_at: '2026-12-08T09:30:00Z',
              updated_at: null,
            },
          ]),
        });
      });

      // Check screening question repeater cap at 5
      await page.goto('/founder/jobs');
      await page.getByRole('button', { name: 'Post a job' }).first().click();
      const addQuestionBtn = page.getByRole('button', { name: 'Add question' });
      for (let i = 0; i < 5; i += 1) {
        await addQuestionBtn.click();
      }
      await expect(page.getByText('Screening questions (5/5)')).toBeVisible();
      await expect(addQuestionBtn).toBeDisabled();

      // Check founder applicants expansion hides/shows contact
      await page.goto('/founder/jobs/101/applicants');
      await expect(
        page.getByText('Applicants choose what to share. Phone and email appear only if they agreed.')
      ).toBeVisible();

      const container801 =
        viewport.width >= 768
          ? page.getByTestId('applicant-row-801')
          : page.getByTestId('applicant-card-801');
      await container801.getByRole('button', { name: 'View details' }).click();
      const details801 =
        viewport.width >= 768
          ? page.locator('tbody').getByTestId('applicant-details-801')
          : container801.getByTestId('applicant-details-801');
      await expect(details801).toContainText('Built a billing API.');
      await expect(details801).not.toContainText('Shared contact details');

      const container802 =
        viewport.width >= 768
          ? page.getByTestId('applicant-row-802')
          : page.getByTestId('applicant-card-802');
      await container802.getByRole('button', { name: 'View details' }).click();
      const details802 =
        viewport.width >= 768
          ? page.locator('tbody').getByTestId('applicant-details-802')
          : container802.getByTestId('applicant-details-802');
      await expect(details802).toContainText('usman@carnet.pk');
      await expect(details802).toContainText('+923001234567');
    });
  });
}
