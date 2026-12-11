// Optional integration and animation diagnostics, after npm run check and npm run visual -- tempo-grove.
// node --import tsx experiments/tempo-grove/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { exportScene, preset } from './core.ts';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: primary interface below viewport: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  const controls = await page.locator('aside button, aside select, aside input[type="range"]').evaluateAll((elements) => elements.every((element) => {
    const box = element.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
  }));
  check(controls, `${label}: a music control is outside the viewport`);
  const bottom = await page.locator('#experiment-root > div > section, #experiment-root > div > aside').evaluateAll((elements) => Math.max(...elements.map((element) => element.getBoundingClientRect().bottom)));
  check(bottom <= height + 1, `${label}: a primary panel extends below the viewport`);
  console.log(`${label}: primary bottom ${Math.round(Math.max(box.y + box.height, bottom))} / ${height}`);
}
const output = '.visual-checks/tempo-grove';
const server = await preview({
  configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
  build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
});
let browser: Browser | undefined;
const errors: string[] = [];
try {
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No preview port.');
  const url = `http://127.0.0.1:${address.port}/experiments/tempo-grove/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: size.touch, isMobile: size.touch, acceptDownloads: true });
    try {
      await context.addInitScript(`
        globalThis.__groveClears = [];
        globalThis.__groveNotes = 0;
        const clear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(mask) {
          if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__groveClears.push(performance.now());
          return clear.call(this, mask);
        };
        const create = AudioContext.prototype.createOscillator;
        AudioContext.prototype.createOscillator = function() {
          globalThis.__groveNotes++;
          return create.call(this);
        };
      `);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await bounds(page, size.height, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      check(await page.getByRole('button', { name: 'Play', exact: true }).getAttribute('aria-pressed') === 'false', 'Reduced motion did not start paused.');
      const still = await canvas.screenshot();
      await page.waitForTimeout(140);
      check(still.equals(await canvas.screenshot()), 'Paused sculpture changed pixels.');
      check(await page.evaluate(() => (window as Window & { __groveNotes?: number }).__groveNotes) === 0, 'Audio started without a gesture.');
      if (size.name === 'short-desktop') {
        const box = await canvas.boundingBox();
        check(box, 'No canvas bounds.');
        await canvas.click({ position: { x: box.width * .64, y: box.height * .56 } });
        await page.getByText('Part 5', { exact: true }).waitFor();
      }
      await page.getByRole('button', { name: 'Spark', exact: true }).click();
      await page.getByRole('button', { name: 'Pendulum 3, C5', exact: true }).click();
      await page.locator('#grove-note').selectOption('7');
      await page.locator('#grove-speed').selectOption('2');
      await page.getByRole('button', { name: 'Mute part', exact: true }).click();
      check(await page.getByRole('button', { name: 'Pendulum 3, E5, muted', exact: true }).count() === 1, 'Per-part editing or mute failed.');
      await page.locator('#grove-tempo').focus();
      await page.keyboard.press('Home');
      check(await page.locator('#grove-tempo').inputValue() === '50', 'Keyboard tempo did not reach its lower bound.');
      await bounds(page, size.height, `${size.name} edited`);
      await page.screenshot({ path: `${output}/${size.name}-edited.png` });
      if (size.name === 'short-desktop') {
        const cameraBefore = await canvas.screenshot();
        await page.getByRole('group', { name: 'Five colorful pendulums', exact: false }).focus();
        await page.keyboard.press('ArrowRight');
        check(!cameraBefore.equals(await canvas.screenshot()), 'Keyboard camera did not change rendered pixels.');
        await page.getByRole('button', { name: 'Home view', exact: true }).click();
        await page.getByRole('button', { name: 'Enable sound', exact: false }).click();
        await page.getByRole('button', { name: 'Sound on', exact: false }).waitFor();
        check(await page.evaluate(() => (window as Window & { __groveNotes?: number }).__groveNotes) === 2, 'User-initiated sound did not create the two chime partials.');
        await page.getByRole('button', { name: 'Sound on', exact: false }).click();
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export scene', exact: false }).click();
        const download = await downloadPromise;
        check(download.suggestedFilename() === 'tempo-grove.scene.json', 'Wrong exported scene name.');
        await download.saveAs(`${output}/edited.scene.json`);
        await page.getByRole('button', { name: 'Tide', exact: true }).click();
        await page.locator('input[type="file"]').setInputFiles(`${output}/edited.scene.json`);
        await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#grove-tempo')?.value === '50');
        check(await page.locator('#grove-tempo').inputValue() === '50', 'Export/import round trip lost the edited tempo.');
        check(await page.getByRole('button', { name: 'Pendulum 3, E5, muted', exact: true }).count() === 1, 'Export/import round trip lost the edited part.');
        await page.locator('input[type="file"]').setInputFiles({ name: 'tide.scene.json', mimeType: 'application/json', buffer: Buffer.from(exportScene(preset('Tide'))) });
        await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#grove-tempo')?.value === '72');
        check(await page.locator('#grove-tempo').inputValue() === '72', 'Imported scene did not restore tempo.');
        check(await page.getByRole('button', { name: 'Play', exact: true }).count() === 1, 'Import did not pause safely.');
        await page.locator('input[type="file"]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
        await page.getByRole('status').filter({ hasText: 'not valid JSON' }).waitFor();
        check(await page.locator('#grove-tempo').inputValue() === '72', 'Invalid import changed the scene.');
        await page.evaluate(() => {
          File.prototype.text = async function (this: File) {
            await new Promise<void>((resolve) => setTimeout(resolve, 200));
            return Blob.prototype.text.call(this);
          };
        });
        await page.locator('input[type="file"]').setInputFiles({ name: 'slow.scene.json', mimeType: 'application/json', buffer: Buffer.from(exportScene(preset('Spark'))) });
        await page.getByRole('button', { name: 'Weave', exact: true }).click();
        await page.waitForTimeout(300);
        check(await page.locator('#grove-tempo').inputValue() === '92', 'An obsolete file import replaced newer edits.');
        await page.getByRole('button', { name: 'Tide', exact: true }).click();
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.waitForTimeout(5000);
        const moving = await canvas.screenshot();
        await page.waitForTimeout(180);
        check(!moving.equals(await canvas.screenshot()), 'Playing score did not change rendered pixels.');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          const times: number[] = [];
          for (let i = 0; i < 121; i++) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
          const draws = ((window as Window & { __groveClears?: number[] }).__groveClears ?? []).filter((time) => time >= start);
          const intervals = draws.slice(1).map((time, index) => time - draws[index]!).sort((a, b) => a - b);
          return {
            gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
            sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1),
            over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
          };
        });
        console.log('Animation diagnostics:', JSON.stringify(metrics));
        check(metrics.renderedFrames >= 100, 'Too few actual rendered frames in the animation sample.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        await page.getByRole('button', { name: 'Rewind to the first beat', exact: true }).click();
        const paused = await canvas.screenshot();
        await page.waitForTimeout(150);
        check(paused.equals(await canvas.screenshot()), 'Pause did not freeze the score.');
        check(await page.locator('p[role="status"]').textContent() === 'Back to the first beat. Your tuning stays in place.', 'Rewind feedback missing.');
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
        await page.getByRole('alert').filter({ hasText: 'graphics connection' }).waitFor();
      }
    } finally { await context.close(); }
  }
  const thumbnail = await browser.newContext({ viewport: { width: 640, height: 400 } });
  try {
    const page = await thumbnail.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    const source = await page.locator('a[href$="/tempo-grove/"] img').getAttribute('src');
    check(source, 'Missing gallery thumbnail.');
    await page.goto(new URL(source, page.url()).href, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await thumbnail.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (kind === 'webgl2') return null;
        return getContext.call(this, kind, ...args);
      };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Weave', exact: true }).click();
    check(await page.locator('#grove-tempo').inputValue() === '92', 'Controls failed without graphics.');
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Viewport, tuning, mute, keyboard camera, sound gesture, scene files, motion/pause/rewind, and GPU fallback checks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
