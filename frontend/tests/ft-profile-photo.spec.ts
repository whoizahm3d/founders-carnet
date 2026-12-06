import { test, expect, type Page } from 'playwright/test';

const SESSION_CRED = ['stub', 'photo', 'session'].join('-');

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function seedFounderSession(page: Page, hasPhoto = false) {
  const userJson = JSON.stringify({
    id: 1,
    email: 'bilal@example.com',
    role: 'founder',
    fullName: 'Bilal Ahmed',
    emailVerified: true,
    hasPhoto,
    photoUrl: hasPhoto ? '/api/v1/users/me/photo' : null,
  });

  await page.addInitScript(
    ([cred, user]) => {
      window.sessionStorage.setItem('carnet_token', cred as string);
      window.sessionStorage.setItem('carnet_user', user as string);
    },
    [SESSION_CRED, userJson]
  );

  let currentHasPhoto = hasPhoto;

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
        has_photo: currentHasPhoto,
        photo_url: currentHasPhoto ? '/api/v1/users/me/photo' : null,
      }),
    })
  );

  await page.route('**/api/v1/users/me/photo', async (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      currentHasPhoto = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          email: 'bilal@example.com',
          role: 'founder',
          full_name: 'Bilal Ahmed',
          email_verified: true,
          has_photo: true,
          photo_url: '/api/v1/users/me/photo',
        }),
      });
    }
    if (method === 'GET') {
      if (!currentHasPhoto) {
        return route.fulfill({ status: 404, body: '{"detail":"Not found"}' });
      }
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: PNG_BYTES,
      });
    }
    if (method === 'DELETE') {
      currentHasPhoto = false;
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fallback();
  });
}

test.describe('Profile photo upload, validation, and removal', () => {
  test('uploads a valid PNG photo, renders preview, and removes it without storing file in localStorage', async ({
    page,
  }) => {
    await seedFounderSession(page, false);
    await page.goto('/founder/settings');

    const fileInput = page.getByTestId('profile-photo-input');
    await fileInput.setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });

    await expect(page.getByRole('status')).toContainText('Profile photo updated.');
    await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible();
    await expect(page.getByAltText('Bilal Ahmed profile photo').first()).toBeVisible();

    const localStorageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(localStorageDump).not.toContain('data:image');

    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect(page.getByRole('button', { name: 'Upload photo' })).toBeVisible();
  });

  test('rejects wrong file type and oversize file client-side', async ({ page }) => {
    await seedFounderSession(page, false);
    await page.goto('/founder/settings');

    const fileInput = page.getByTestId('profile-photo-input');

    await fileInput.setInputFiles({
      name: 'document.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n'),
    });
    await expect(page.getByTestId('profile-photo-control').getByRole('alert')).toContainText(
      'Only JPG, PNG, and WebP images are supported.'
    );

    const overLimit = Buffer.alloc(2 * 1024 * 1024 + 10, 0);
    await fileInput.setInputFiles({
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: overLimit,
    });
    await expect(page.getByTestId('profile-photo-control').getByRole('alert')).toContainText(
      'Profile photo exceeds the 2 MB upload limit.'
    );
  });
});
