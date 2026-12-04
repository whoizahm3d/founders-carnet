import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

/**
 * @typedef {{ width: number, height: number }} ViewportSize
 */

/**
 * @typedef {{ role: string, email: string }} RoleAccount
 */

/** @type {Record<number, ViewportSize>} */
const ALLOWED_VIEWPORTS = {
  1440: { width: 1440, height: 900 },
  768: { width: 768, height: 1024 },
  390: { width: 390, height: 844 },
};

/** @type {RoleAccount[]} */
const ROLE_ACCOUNTS = [
  { role: 'founder', email: 'bilal@example.com' },
  { role: 'talent', email: 'hamza@example.com' },
  { role: 'mentor', email: 'asad@example.com' },
  { role: 'investor', email: 'sana@example.com' },
];

const TIMEOUT_MS = 20000;
const POST_IDLE_DELAY_MS = 500;

/**
 * Parse and validate requested capture widths from CAPTURE_WIDTHS.
 * @param {string | undefined} rawWidths
 * @returns {ViewportSize[]}
 */
function parseViewports(rawWidths) {
  const value = (rawWidths ?? '1440').trim();
  const tokens = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    throw new Error('CAPTURE_WIDTHS must contain at least one width (1440, 768, or 390).');
  }

  /** @type {ViewportSize[]} */
  const viewports = [];
  for (const token of tokens) {
    const width = Number(token);
    const viewport = ALLOWED_VIEWPORTS[width];
    if (!Number.isInteger(width) || !viewport) {
      throw new Error(`Unsupported width "${token}" in CAPTURE_WIDTHS. Allowed: 1440, 768, 390.`);
    }
    viewports.push(viewport);
  }
  return viewports;
}

/**
 * Disable CSS animations and transitions and wait for web fonts.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<void>}
 */
async function stabilizePage(page) {
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; }',
  });
  await page.evaluate(() => document.fonts.ready);
}

/**
 * Capture the signed-out login page screenshot.
 * @param {import('@playwright/test').Browser} browser
 * @param {string} baseUrl
 * @param {ViewportSize} viewport
 * @param {string} outputDir
 * @param {string} repoRoot
 * @returns {Promise<string>}
 */
async function captureSignIn(browser, baseUrl, viewport, outputDir, repoRoot) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    colorScheme: 'light',
  });
  const page = await context.newPage();

  try {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
    await page.getByRole('button', { name: 'Sign in' }).waitFor({ state: 'visible', timeout: TIMEOUT_MS });
    await page.waitForLoadState('networkidle', { timeout: TIMEOUT_MS });
    await stabilizePage(page);

    const filePath = path.join(outputDir, `signin-${viewport.width}.png`);
    await page.screenshot({ path: filePath, fullPage: true });
    return path.relative(repoRoot, filePath).replace(/\\/g, '/');
  } finally {
    await context.close();
  }
}

/**
 * Sign in as a specific role in an isolated browser context and capture its dashboard.
 * @param {import('@playwright/test').Browser} browser
 * @param {string} baseUrl
 * @param {RoleAccount} account
 * @param {string} password
 * @param {ViewportSize} viewport
 * @param {string} outputDir
 * @param {string} repoRoot
 * @returns {Promise<string>}
 */
async function captureRoleDashboard(browser, baseUrl, account, password, viewport, outputDir, repoRoot) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    colorScheme: 'light',
  });
  const page = await context.newPage();

  try {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
    await page.getByLabel('Email address').fill(account.email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Password', { exact: true }).press('Enter');

    await page.waitForURL(new RegExp(`/${account.role}/dashboard`), { timeout: TIMEOUT_MS });

    const activeDashboardTab = page
      .getByRole('button', { name: 'Active dashboard' })
      .or(page.getByRole('tab', { name: 'Active dashboard' }));
    if ((await activeDashboardTab.count()) > 0) {
      await activeDashboardTab.first().click();
    }

    await page
      .getByRole('heading', { name: /Welcome back/i })
      .waitFor({ state: 'visible', timeout: TIMEOUT_MS });
    await page.waitForLoadState('networkidle', { timeout: TIMEOUT_MS });
    await page.waitForTimeout(POST_IDLE_DELAY_MS);
    await stabilizePage(page);

    const filePath = path.join(outputDir, `${account.role}-dashboard-${viewport.width}.png`);
    await page.screenshot({ path: filePath, fullPage: true });
    return path.relative(repoRoot, filePath).replace(/\\/g, '/');
  } catch (error) {
    const currentUrl = page.url();
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed capturing ${account.role} at width ${viewport.width} (url: ${currentUrl}): ${message}`
    );
  } finally {
    await context.close();
  }
}

/**
 * Run report screenshot capture across configured widths and roles.
 * @returns {Promise<void>}
 */
async function main() {
  const password = process.env.DEMO_SEED_PASSWORD;
  if (!password || !password.trim()) {
    console.error('Set DEMO_SEED_PASSWORD to the value in backend/.env');
    process.exitCode = 1;
    return;
  }

  const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const viewports = parseViewports(process.env.CAPTURE_WIDTHS);

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '..', '..');
  const outputDir = path.join(repoRoot, 'docs', 'test-evidence', 'screenshots');
  await fs.mkdir(outputDir, { recursive: true });

  let savedCount = 0;
  let failureCount = 0;

  for (const viewport of viewports) {
    const browser = await chromium.launch();
    try {
      try {
        const relPath = await captureSignIn(browser, baseUrl, viewport, outputDir, repoRoot);
        console.log(relPath);
        savedCount += 1;
      } catch (error) {
        failureCount += 1;
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Failed capturing signin at width ${viewport.width}: ${message}`);
      }

      for (const account of ROLE_ACCOUNTS) {
        try {
          const relPath = await captureRoleDashboard(
            browser,
            baseUrl,
            account,
            password,
            viewport,
            outputDir,
            repoRoot
          );
          console.log(relPath);
          savedCount += 1;
        } catch (error) {
          failureCount += 1;
          const message = error instanceof Error ? error.message : String(error);
          console.error(message);
        }
      }
    } finally {
      await browser.close();
    }
  }

  console.log(`Captured ${savedCount} screenshot(s) with ${failureCount} failure(s).`);
  if (failureCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
