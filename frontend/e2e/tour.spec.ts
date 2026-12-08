import { expect, test, type Page } from 'playwright/test';

type Role = 'founder' | 'talent' | 'mentor' | 'investor' | 'admin';

interface StubUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  email_verified: boolean;
  onboarding_seen_at: string | null;
  tour_completed_at: string | null;
}

const ROLE_EXPECTED_TOURS: Record<Role, { steps: number; firstTitle: string }> = {
  founder: { steps: 6, firstTitle: 'Welcome to your founder workspace' },
  talent: { steps: 5, firstTitle: 'Welcome to your job seeker workspace' },
  mentor: { steps: 4, firstTitle: 'Welcome to your mentor workspace' },
  investor: { steps: 5, firstTitle: 'Welcome to your investor workspace' },
  admin: { steps: 4, firstTitle: 'Welcome to the admin console' },
};

function makeUser(
  role: Role,
  overrides: Partial<StubUser> = {}
): StubUser {
  return {
    id: 10,
    email: `${role}@carnet.pk`,
    full_name: 'Bilal Ahmed',
    role,
    is_active: true,
    email_verified: true,
    onboarding_seen_at: null,
    tour_completed_at: null,
    ...overrides,
  };
}

async function seedRoleSession(
  page: Page,
  user: StubUser,
  events: string[] = [],
  onReset?: () => void
) {
  let currentUser = { ...user };

  await page.addInitScript((u) => {
    window.localStorage.setItem('carnet_token', 'stub-tour-token');
    window.localStorage.setItem('carnet_user', JSON.stringify(u));
  }, currentUser);

  await page.route('**/api/v1/users/me', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(currentUser),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/v1/users/me/onboarding/reset*', async (route) => {
    onReset?.();
    currentUser = { ...currentUser, tour_completed_at: null };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(currentUser),
    });
  });

  await page.route('**/api/v1/users/me/onboarding*', async (route) => {
    const body = route.request().postDataJSON() as { event?: string };
    const ev = body?.event ?? '';
    events.push(ev);
    const now = '2026-12-08T12:00:00Z';
    if (ev === 'seen') {
      currentUser = {
        ...currentUser,
        onboarding_seen_at: currentUser.onboarding_seen_at ?? now,
      };
    } else if (ev === 'tour_completed' || ev === 'tour_dismissed') {
      currentUser = {
        ...currentUser,
        onboarding_seen_at: currentUser.onboarding_seen_at ?? now,
        tour_completed_at: currentUser.tour_completed_at ?? now,
      };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(currentUser),
    });
  });

  // Catch-all stubs for dashboard data requests
  await page.route('**/api/v1/founders/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/api/v1/pitch/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/api/v1/matching/**', async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' });
  });
  await page.route('**/api/v1/talent/**', async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' });
  });
  await page.route('**/api/v1/jobs**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/api/v1/resumes/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await page.route('**/api/v1/mentors/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ incoming_requests: [], active_mentees: [] }),
    });
  });
  await page.route('**/api/v1/investors/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ founders: [], inbound_requests: [] }),
    });
  });
  await page.route('**/api/v1/verification-request*', async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not found"}' });
  });
  await page.route('**/api/v1/users/me/verification-status*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: null, reason: null, can_appeal: false }),
    });
  });
  await page.route('**/api/v1/admin/**', async (route) => {
    if (route.request().url().includes('/stats')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          users_by_role: { founder: 2, talent: 2, mentor: 1 },
          pending_verification_queue: 0,
          pending_appeals: 0,
          decisions_last_7_days: 0,
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
}

test('first visit shows Welcome, Name and calls seen; later visit shows Welcome back', async ({
  page,
}) => {
  const events: string[] = [];
  await seedRoleSession(page, makeUser('founder'), events);

  await page.goto('/founder/dashboard');
  await expect(page.getByRole('heading', { name: /Welcome,\s*Bilal/ })).toBeVisible();
  await expect.poll(() => events.includes('seen')).toBe(true);

  // Subsequent visit with onboarding_seen_at and tour_completed_at set
  await page.addInitScript((u) => {
    window.localStorage.setItem('carnet_user', JSON.stringify(u));
  }, makeUser('founder', { onboarding_seen_at: '2026-12-08T10:00:00Z', tour_completed_at: '2026-12-08T10:05:00Z' }));

  await page.route('**/api/v1/users/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        makeUser('founder', {
          onboarding_seen_at: '2026-12-08T10:00:00Z',
          tour_completed_at: '2026-12-08T10:05:00Z',
        })
      ),
    });
  });

  await page.goto('/founder/dashboard');
  await expect(page.getByRole('heading', { name: /Welcome back,\s*Bilal/ })).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('auto-starts tour, navigates Back/Next, and sends tour_completed on Finish', async ({
  page,
}) => {
  const events: string[] = [];
  await seedRoleSession(page, makeUser('talent'), events);

  await page.goto('/talent/dashboard');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('1 of 5')).toBeVisible();

  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByText('2 of 5')).toBeVisible();

  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(dialog.getByText('1 of 5')).toBeVisible();

  for (let i = 1; i < 5; i++) {
    await dialog.getByRole('button', { name: 'Next' }).click();
  }
  await expect(dialog.getByText('5 of 5')).toBeVisible();
  await dialog.getByRole('button', { name: 'Finish' }).click();

  await expect(dialog).toHaveCount(0);
  await expect.poll(() => events.includes('tour_completed')).toBe(true);
});

test('Skip button and Escape key send tour_dismissed', async ({ page }) => {
  const events1: string[] = [];
  await seedRoleSession(page, makeUser('mentor'), events1);
  await page.goto('/mentor/dashboard');

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Skip tour' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => events1.includes('tour_dismissed')).toBe(true);

  const events2: string[] = [];
  await seedRoleSession(page, makeUser('mentor'), events2);
  await page.goto('/mentor/dashboard');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => events2.includes('tour_dismissed')).toBe(true);
});

test('Replay tour in settings calls reset and restarts tour on dashboard', async ({ page }) => {
  let resetCalls = 0;
  const completedUser = makeUser('investor', {
    onboarding_seen_at: '2026-12-08T10:00:00Z',
    tour_completed_at: '2026-12-08T10:05:00Z',
  });
  await seedRoleSession(page, completedUser, [], () => {
    resetCalls += 1;
  });

  await page.goto('/investor/settings');
  await page.getByRole('button', { name: 'Replay tour' }).click();

  await expect.poll(() => resetCalls).toBe(1);
  await page.waitForURL('**/investor/dashboard');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('1 of 5')).toBeVisible();
});

for (const role of ['founder', 'talent', 'mentor', 'investor', 'admin'] as const) {
  test(`role ${role} tour shows expected step count and first step title`, async ({ page }) => {
    await seedRoleSession(page, makeUser(role));
    await page.goto(`/${role}/dashboard`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(`1 of ${ROLE_EXPECTED_TOURS[role].steps}`)).toBeVisible();
    await expect(
      dialog.getByRole('heading', { name: ROLE_EXPECTED_TOURS[role].firstTitle })
    ).toBeVisible();
  });
}

test('mobile 390px works with menu overlay during nav steps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedRoleSession(page, makeUser('talent'));
  await page.goto('/talent/dashboard');

  const dialog = page.getByRole('dialog', { name: 'Welcome to your job seeker workspace' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Next' }).click();

  // Step 2 targets nav-talent-profile, which opens MenuOverlay on mobile
  await expect(page.getByRole('dialog', { name: 'Navigation Menu' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Job seeker profile' })).toBeVisible();
});
