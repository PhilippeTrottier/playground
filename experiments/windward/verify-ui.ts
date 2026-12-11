// Optional focused UI and animation diagnostics after npm run check and npm run visual -- windward.
// Run: node --import tsx experiments/windward/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
async function bounds(page: Page, label: string) {
  const result = await page.locator('#experiment-root > div').evaluate((root) => {
    const box = root.getBoundingClientRect();
    const controls = [...root.querySelectorAll('button, select, fieldset, [role="status"]')].map((node) => {
      const rect = node.getBoundingClientRect();
      return { name: node.textContent?.trim().slice(0, 50), bottom: rect.bottom, right: rect.right, left: rect.left, width: rect.width };
    });
    return {
      bottom: box.bottom, viewport: [innerWidth, innerHeight],
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      outside: controls.filter((c) => c.width && (c.bottom > innerHeight + 1 || c.right > innerWidth + 1 || c.left < 0)),
    };
  });
  console.log(label, JSON.stringify(result));
  check(!result.overflow && !result.outside.length && result.bottom <= result.viewport[1]! + 1, `${label}: primary controls escaped the viewport`);
}
async function waitReady(page: Page) {
  await page.getByRole('button', { name: 'Test the forecast' }).waitFor();
  await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 3);
}
async function floor(page: Page, index: number) {
  await page.getByRole('button', { name: new RegExp(`^Floor ${index}(,|$)`) }).click();
}
const server = await preview({
  configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
  build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
});
let browser: Browser | undefined;
const errors: string[] = [];
const output = '.visual-checks/windward';
try {
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No preview port.');
  const url = `http://127.0.0.1:${address.port}/experiments/windward/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1,
      reducedMotion: size.touch ? 'reduce' : 'no-preference', isMobile: size.touch, hasTouch: size.touch,
    });
    try {
      await context.addInitScript(() => {
        const state = window as Window & { windwardDraws?: number[] };
        state.windwardDraws = [];
        const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear = function (mask) {
          state.windwardDraws!.push(performance.now());
          if (state.windwardDraws!.length > 2000) state.windwardDraws!.shift();
          clear.call(this, mask);
        };
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await waitReady(page);
      await bounds(page, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      if (!size.touch) {
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.getByRole('button', { name: 'Revise the tower' }).waitFor();
        await bounds(page, 'short-desktop failure');
        await page.screenshot({ path: `${output}/failure.png` });
        await page.getByRole('button', { name: 'Revise the tower' }).click();
        await page.getByRole('button', { name: 'Cross truss' }).click();
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.getByRole('button', { name: 'Next coastal site' }).waitFor();
        check((await page.locator('div[role=status]').textContent())?.includes('Beacon lit'), 'Missing win feedback.');
        await bounds(page, 'short-desktop win');
        await page.screenshot({ path: `${output}/win.png` });
      }
      await page.getByRole('combobox').selectOption('4');
      await floor(page, 1);
      await page.getByRole('button', { name: 'Stone collar' }).click();
      await floor(page, 2);
      await page.getByRole('button', { name: 'Stone collar' }).click();
      await floor(page, 3);
      await page.getByRole('button', { name: 'Cross truss' }).click();
      await floor(page, 4);
      await page.getByRole('button', { name: 'Cross truss' }).click();
      await bounds(page, `${size.name} seven-floor blueprint`);
      await page.screenshot({ path: `${output}/${size.name}-seven-floors.png` });
      if (!size.touch) {
        // Warm up a representative tall tower, then verify changing pixels and actual render calls.
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.waitForTimeout(1000);
        const canvas = page.locator('canvas');
        const imageBefore = await canvas.screenshot();
        await page.waitForTimeout(180);
        check(!imageBefore.equals(await canvas.screenshot()), 'Animated tower did not change rendered pixels.');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          const draws: number[] = [];
          const observer = new MutationObserver(() => draws.push(performance.now()));
          observer.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          const times: number[] = [];
          for (let i = 0; i < 121; i++) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
          observer.disconnect();
          // Render completion stamps are coupled with real WebGL clears and pixel comparisons.
          const raw = ((window as Window & { windwardDraws?: number[] }).windwardDraws ?? []).filter((time) => time >= start);

          const intervals = draws.slice(1).map((time, i) => time - draws[i]!).sort((a, b) => a - b);
          return {
            gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
            sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length, webglClears: raw.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1),
            over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
          };
        });
        console.log('Animation diagnostics:', JSON.stringify(metrics));
        check(metrics.renderedFrames > 80, 'Too few rendered frames in the diagnostic sample.');
        // Begin a fresh trial: the metrics sample can finish the previous one on a slow GPU.
        // This also avoids clicking a primary button while its outcome action is changing.
        await page.getByRole('button', { name: 'Revise', exact: true }).click();
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.waitForTimeout(200);
        await page.getByRole('button', { name: 'Pause sea trial' }).click();
        check((await page.locator('div[role=status]').textContent())?.includes('Sea trial paused.'), 'Pause action did not reach the paused state.');
        await page.waitForTimeout(500);
        const paused = await canvas.screenshot({ path: `${output}/paused-a.png` });
        await page.waitForTimeout(150);
        const afterPause = await canvas.screenshot({ path: `${output}/paused-b.png` });
        check(paused.equals(afterPause), 'Pause did not freeze rendered motion.');
        await page.getByRole('button', { name: 'Resume sea trial' }).click();
      } else {
        await page.getByRole('button', { name: 'Test the forecast' }).click();
      }
      await page.getByRole('button', { name: 'Return to first site' }).waitFor({ timeout: 20_000 });
      await bounds(page, `${size.name} final-site win`);
      await page.screenshot({ path: `${output}/${size.name}-final-win.png` });
      await page.getByRole('button', { name: 'Revise', exact: true }).click();
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await floor(page, 7);
      await page.getByRole('button', { name: 'Right', exact: false }).filter({ hasText: 'Right' }).last().click();
      const selected = await page.getByRole('button', { name: 'Floor 7, crown', exact: true }).getAttribute('aria-pressed');
      check(selected === 'true', 'Floor selection not connected.');
      if (!size.touch) {
        const canvasBox = await page.locator('canvas').boundingBox();
        check(canvasBox, 'Missing scene bounds.');
        await page.locator('canvas').click({ position: { x: canvasBox.width / 2, y: canvasBox.height * .7 } });
        check(await page.getByRole('button', { name: 'Floor 7, crown', exact: true }).getAttribute('aria-pressed') === 'false', 'Clicking a lower tower floor did not select it.');
        await page.getByRole('img', { name: /Interactive three-dimensional/ }).focus();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Home');
      }
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  const thumbnail = await browser.newContext({ viewport: { width: 640, height: 400 } });
  try {
    const page = await thumbnail.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    const source = await page.locator('a[href$="/windward/"] img').getAttribute('src');
    check(source, 'Missing gallery thumbnail.');
    await page.goto(new URL(source, page.url()).href, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await thumbnail.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await unsupported.addInitScript(() => {
      const getContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof getContext>) {
        if (String(args[0]).startsWith('webgl')) return null;
        return getContext.apply(this, args);
      } as typeof getContext;
    });
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Viewport, construction, failure/revision, wins, pause/resume, animated pixels, and GPU fallbacks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
