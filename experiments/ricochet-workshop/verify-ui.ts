// Optional headless integration check, separate from the browser-free validation gate.
// Run after npm run check and npm run visual -- ricochet-workshop:
// node --import tsx experiments/ricochet-workshop/verify-ui.ts
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { preview } from 'vite';

function check(value: boolean, message: string): void {
  if (!value) throw new Error(message);
}

async function fit(page: Page, height: number): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  const measured = await page.evaluate(() => {
    const items = document.querySelectorAll('#experiment-root button, #experiment-root input, #experiment-root svg[role=img]');
    const bottom = Math.max(...[...items].map((item) => item.getBoundingClientRect().bottom));
    return { bottom, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  check(measured.bottom <= height + 1, `Primary controls are below the fold: ${measured.bottom} > ${height}`);
  check(!measured.overflow, 'The page overflows horizontally.');
}

async function setAim(page: Page, angle: number): Promise<void> {
  await page.getByLabel('Aim', { exact: true }).evaluate((input, value) => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (!descriptor) throw new Error('Native range setter unavailable.');
    descriptor.set?.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, angle);
}

const root = process.cwd();
const base = process.argv[2] ?? '/';
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) throw new Error('Hosting path must look like /playground/.');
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
  const url = `http://127.0.0.1:${address.port}${base}experiments/ricochet-workshop/`;
  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const phone = viewport.width < 700;
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: phone, isMobile: phone });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const fireButton = page.getByRole('button', { name: 'Fire shot', exact: true });
      const aim = page.getByLabel('Aim', { exact: true });
      await fireButton.waitFor();
      await fit(page, viewport.height);
      await page.screenshot({ path: `.visual-checks/ricochet-workshop/verify-${viewport.width}-ready.png` });
      await page.getByRole('button', { name: 'Useful angle' }).click();
      check(await aim.inputValue() === '-154.5', 'Assistance did not reach the production angle.');
      await fireButton.click();
      await page.getByRole('button', { name: 'Next room', exact: true }).waitFor();
      await fit(page, viewport.height);
      await page.getByRole('button', { name: 'Undo shot' }).click();
      check((await page.locator('[role=status]').innerText()).includes('taken back'), 'Undo did not restore the room.');
      const before = Number(await aim.inputValue());
      await aim.focus();
      await aim.press('ArrowRight');
      check(Number(await aim.inputValue()) === before + 0.25, 'Keyboard quarter-degree aiming failed.');
      await setAim(page, -90);
      await fireButton.click();
      await fireButton.click();
      await page.getByRole('button', { name: 'Try room again' }).waitFor();
      await fit(page, viewport.height);
      await page.screenshot({ path: `.visual-checks/ricochet-workshop/verify-${viewport.width}-failed.png` });
      await page.getByRole('button', { name: 'Try room again' }).click();
      await page.getByRole('img', { name: /Use the aim slider/ }).click({ position: { x: 40, y: 80 } });
      check(await aim.inputValue() !== '-115', 'Pointer aiming did not change the angle.');
      await page.getByRole('button', { name: /Room 6:/ }).click();
      await fit(page, viewport.height);
      for (let shot = 0; shot < 2; shot++) {
        await page.getByRole('button', { name: 'Useful angle' }).click();
        await fireButton.click();
      }
      await page.getByRole('button', { name: 'Play from the top' }).waitFor();
      await fit(page, viewport.height);
      await page.screenshot({ path: `.visual-checks/ricochet-workshop/verify-${viewport.width}-finale.png` });
      console.log(`Passed ${viewport.width}×${viewport.height}: initial, win, undo, failure, retry, finale, pointer and keyboard.`);
    } finally { await context.close(); }
  }
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Room 5:/ }).click();
    await page.getByRole('button', { name: 'Useful angle' }).click();
    await page.getByRole('button', { name: 'Fire shot', exact: true }).click();
    await page.waitForTimeout(440);
    check(await page.getByRole('button', { name: 'In flight…' }).isDisabled(), 'Flight feedback is missing.');
    await page.screenshot({ path: '.visual-checks/ricochet-workshop/verify-flight.png' });
    await page.getByRole('button', { name: 'Reset', exact: false }).click();
    await page.getByRole('button', { name: 'Fire shot', exact: true }).waitFor();
    check((await page.locator('[role=status]').innerText()).includes('Clear every ring'), 'Reset during flight failed.');
    console.log('Passed normal-motion flight and reset cleanup.');
  } finally { await context.close(); }
  check(errors.length === 0, errors.join('\n'));
} finally {
  try { await browser?.close(); }
  finally {
    if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
  }
}
