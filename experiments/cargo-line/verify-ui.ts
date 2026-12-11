// Optional local smoke check; deliberately separate from the browser-free CI gate.
// Run from the repository root: node --import tsx experiments/cargo-line/verify-ui.ts
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { preview } from 'vite';

function check(value: boolean, message: string): void {
  if (!value) throw new Error(message);
}

async function status(page: Page, text: string): Promise<void> {
  await page.getByRole('status').filter({ hasText: text }).waitFor({ timeout: 15_000 });
}

async function bounds(page: Page, height: number): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  const controls = await page.getByRole('complementary', { name: 'Dispatch controls' }).boundingBox();
  check(!!controls && controls.y + controls.height <= height, 'Primary controls are below the fold.');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(!overflow, 'The page overflows horizontally.');
  const phone = innerPhone(page);
  for (const button of await page.locator('#experiment-root button').all()) {
    const rect = await button.boundingBox();
    // Desktop hint links use a 32px height; primary controls and all phone controls use 44px.
    if (rect) check(rect.width >= (phone ? 44 : 43) && rect.height >= (phone ? 44 : 32), 'A control is too small.');
  }
}

function innerPhone(page: Page): boolean {
  return (page.viewportSize()?.width ?? 1000) <= 760;
}

const root = process.cwd();
const base = process.argv[2] ?? '/';
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) throw new Error('Optional hosting path must look like /playground/.');
const server = await preview({
  configFile: false, root, base, logLevel: 'silent', build: { outDir: `${root}/dist` },
  preview: { host: '127.0.0.1', port: 0, open: false },
});
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
try {
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No loopback preview port.');
  const url = `http://127.0.0.1:${address.port}${base}experiments/cargo-line/`;
  for (const size of [
    { width: 1366, height: 768 }, { width: 390, height: 844 },
    { width: 1280, height: 720 }, { width: 360, height: 780 },
  ]) {
    const phone = size.width <= 760;
    const context = await browser.newContext({
      viewport: size, hasTouch: phone, isMobile: phone, reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Shift 4:/ }).click();
      await bounds(page, size.height);
      check(await page.getByRole('img', { name: /Fixed belt/ }).count() > 0, 'Fixed belt directions are missing from the accessibility tree.');
      const junction = page.getByRole('button', { name: /junction pointing/ }).first();
      const motion = await junction.evaluate((button) => [
        getComputedStyle(button).transitionDuration,
        getComputedStyle(button.querySelector('g')!).transitionDuration,
      ]);
      check(motion.every((duration) => duration === '0s'), 'Reduced motion did not suppress transitions.');
      await page.screenshot({ path: `.visual-checks/cargo-line/smoke-${size.width}.png` });

      if (size.width === 1366) {
        await page.getByRole('button', { name: /Shift 1:/ }).click();
        await page.getByRole('button', { name: /Dispatch/ }).click();
        await status(page, 'A little traffic trouble');
        await page.getByRole('button', { name: /Revise route/ }).click();
        const first = page.getByRole('button', { name: /C4: junction/ });
        await first.focus();
        await page.keyboard.press('Enter');
        check((await first.getAttribute('aria-label'))?.includes('up') === true, 'Keyboard activation did not turn C4.');
        await page.getByRole('button', { name: /E2: junction/ }).click();
        await page.getByRole('button', { name: /Dispatch/ }).click();
        await status(page, 'Clear line!');
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/smoke-won.png' });
        await page.getByRole('button', { name: /Next shift/ }).click();
        check((await page.getByRole('button', { name: /Shift 1:/ }).getAttribute('aria-label'))?.includes('completed') === true, 'Shift completion was not retained.');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        for (let hint = 0; hint < 3; hint++) await page.getByRole('button', { name: 'Show a hint' }).click();
        const dispatch = page.getByRole('button', { name: /Dispatch/ });
        await dispatch.hover();
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some((button) =>
          button.textContent?.trim() === '▶ Dispatch' && getComputedStyle(button).backgroundColor === 'rgb(46, 105, 112)',
        ));
        await page.getByRole('button', { name: /Step/ }).click();
        const parcel = page.locator('div[aria-hidden="true"] > div').first();
        check((await parcel.evaluate((element) => getComputedStyle(element).transitionDuration)).includes('0.38s'), 'Parcel motion is not wired.');
        await page.getByRole('button', { name: /Resume/ }).click();
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await status(page, 'Line paused');
      } else if (size.width === 390) {
        await page.getByRole('button', { name: /Shift 1:/ }).tap();
        const first = page.getByRole('button', { name: /C4: junction/ });
        await first.tap();
        check((await first.getAttribute('aria-label'))?.includes('up') === true, 'Touch activation did not turn C4.');
        await page.getByRole('button', { name: 'Reset', exact: true }).tap();
        check((await first.getAttribute('aria-label'))?.includes('right') === true, 'Reset did not restore C4.');
        await page.getByRole('button', { name: /Shift 6:/ }).tap();
        await page.getByRole('button', { name: /Dispatch/ }).tap();
        await status(page, 'A little traffic trouble');
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/smoke-phone-jammed.png' });
      }
      console.log(`Passed ${size.width} × ${size.height}: controls, layout, accessibility, reduced motion.`);
    } finally { await context.close(); }
  }
  check(errors.length === 0, errors.join('\n'));
} finally {
  try { await browser?.close(); }
  finally {
    if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
  }
}
