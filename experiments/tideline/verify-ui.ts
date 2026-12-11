// Focused checks against the production build. Run: node --import tsx experiments/tideline/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { dock, obstacles } from './core.ts';
import { pathTo } from './simulate.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function bounds(page: Page, label: string) {
  const result = await page.locator('[data-phase]').evaluate((root, label) => {
    const outside = [...root.querySelectorAll('button, [role="status"], h2, [aria-label="Recovery status"]')].flatMap((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width && (rect.bottom > innerHeight + 1 || rect.top < 0 || rect.right > innerWidth + 1 || rect.left < 0)
        ? [{ text: node.textContent, bottom: rect.bottom }] : [];
    });
    return { label, scrollY, rootTop: root.getBoundingClientRect().top, rootBottom: root.getBoundingClientRect().bottom, viewport: [innerWidth, innerHeight], outside, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  }, label);
  console.log('Bounds', JSON.stringify(result));
  check(!result.outside.length && !result.overflow && result.rootTop >= 0 && result.rootBottom <= result.viewport[1]! + 1, `${label}: UI outside viewport`);
}
async function read(page: Page) {
  return JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as { x: number; z: number; time: number; count: number; hull: number; phase: string; seed: number; cores: { x: number; z: number }[] };
}
async function clickVisible(page: Page, name: string) {
  const button = page.getByRole('button', { name });
  await button.waitFor({ state: 'visible' });
  const rect = await button.boundingBox(); check(rect, `Missing ${name}`);
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}
const output = '.visual-checks/tideline';
const server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
let browser: Browser | undefined;
const errors: string[] = [];
try {
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'No preview port');
  const url = `http://127.0.0.1:${address.port}/experiments/tideline/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, isMobile: size.touch, hasTouch: size.touch, reducedMotion: size.touch ? 'reduce' : 'no-preference' });
    try {
      await context.addInitScript(() => {
        const state = window as Window & { tidelineClears?: number[] };
        state.tidelineClears = [];
        const original = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear = function (mask) {
          state.tidelineClears!.push(performance.now());
          if (state.tidelineClears!.length > 2000) state.tidelineClears!.shift();
          original.call(this, mask);
        };
      });
      const page = await context.newPage(); page.setDefaultTimeout(15_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) >= 1);
      await bounds(page, `${size.name} ready`); await page.screenshot({ path: `${output}/${size.name}-ready.png` });
      await page.getByRole('button', { name: 'Begin recovery' }).click();
      if (size.touch) {
        const button = page.getByRole('button', { name: 'Move north', exact: true });
        const rect = await button.boundingBox(); check(rect, 'No direction control');
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2); await page.mouse.down();
        await page.waitForTimeout(350); await page.mouse.up();
        check((await read(page)).z < 7, 'Touch direction did not steer rover');
      } else {
        await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(350); await page.keyboard.up('ArrowLeft');
        check((await read(page)).x < -1, 'Keyboard steering did not reach rules');
        await page.keyboard.down('ArrowUp'); await page.keyboard.press('Space'); await page.waitForTimeout(100); await page.keyboard.up('ArrowUp');
        check(Number(await page.getByRole('button', { name: /s SPACE/ }).count()) > 0, 'Boost recharge did not appear');
      }
      await page.getByRole('button', { name: 'Pause recovery', exact: true }).click();
      await page.getByRole('heading', { name: 'Anchors down.' }).waitFor();
      await bounds(page, `${size.name} paused`);
      await page.waitForTimeout(200);
      const frozen = await page.locator('canvas').screenshot(); const paused = await read(page);
      await page.waitForTimeout(160);
      check(frozen.equals(await page.locator('canvas').screenshot()), 'Paused pixels changed');
      check((await read(page)).time === paused.time, 'Paused timer advanced');
      await page.getByRole('button', { name: 'Restart shift', exact: true }).click();
      check((await read(page)).time === 0 && (await read(page)).count === 0, 'Restart failed');
      await clickVisible(page, 'Begin recovery');
      await bounds(page, `${size.name} playing`);
      await page.screenshot({ path: `${output}/${size.name}-playing.png` });
      if (!size.touch) {
        const initial = await read(page);
        let start = { x: initial.x, z: initial.z };
        const waypoints: { x: number; z: number }[] = [];
        for (const goal of [...[0, 2, 4].map((index) => initial.cores[index]!), dock]) {
          const path = pathTo(start, goal); waypoints.push(...path); start = path.at(-1)!;
        }
        // A DOM-keyboard pilot; it only reads the same public snapshot and visible patrol geometry.
        await page.evaluate(`(() => {
          const path = ${JSON.stringify(waypoints)};
          const blocks = ${JSON.stringify(obstacles)};
          let index = 0; let held = new Set(); let last = 0;
          const root = document.querySelector('[data-snapshot]');
          function send(next) {
            for (const key of held) if (!next.has(key)) window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
            for (const key of next) if (!held.has(key)) window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
            held = next;
          }
          function pilot(now) {
            const g = JSON.parse(root.getAttribute('data-snapshot'));
            if (g.phase !== 'playing') { send(new Set()); return; }
            if (now - last > 65) {
              last = now;
              while (index < path.length && Math.hypot(g.x - path[index].x, g.z - path[index].z) < .43) index++;
              const target = path[index];
              const next = new Set();
              if (target) {
                const dx = target.x - g.x; const dz = target.z - g.z;
                if (Math.abs(dx) > .24) next.add(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
                if (Math.abs(dz) > .24) next.add(dz > 0 ? 'ArrowDown' : 'ArrowUp');
                const phase = (g.seed % 97) * .13;
                const patrols = [{x:Math.sin(g.time*.78+phase)*9.6,z:3.1},{x:Math.sin(g.time*.92+phase+2.3)*9.3,z:-3.9},{x:3.1+Math.cos(g.time*1.1+phase)*3.1,z:-8.2+Math.sin(g.time*1.1+phase)*1.6},{x:8.3,z:-3+Math.sin(g.time*.85+phase+1)*6.2}];
                if (g.recharge <= 0 && patrols.some(p=>Math.hypot(g.x-p.x,g.z-p.z)<2.2) && !blocks.some(b=>Math.abs(g.x-b.x)<b.width/2+.6&&Math.abs(g.z-b.z)<b.depth/2+.6)) window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
              }
              send(next);
            }
            requestAnimationFrame(pilot);
          }
          requestAnimationFrame(pilot);
        })()`);
        await page.waitForTimeout(2000);
        const first = await page.locator('canvas').screenshot(); await page.waitForTimeout(200);
        check(!first.equals(await page.locator('canvas').screenshot()), 'Animated pixels unchanged');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          for (let i = 0; i < 121; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const raw = ((window as Window & { tidelineClears?: number[] }).tidelineClears ?? []).filter((time) => time >= start);
          const intervals = raw.slice(1).map((time, i) => time - raw[i]!).sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], sampleMs: performance.now() - start, renderedFrames: raw.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1), over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0), quality: document.querySelector('[data-quality]')?.getAttribute('data-quality') ?? 'full',
          };
        });
        check(metrics.renderedFrames > 80, 'Incomplete rendered sample'); console.log('Animation', JSON.stringify(metrics));
        await page.getByRole('heading', { name: 'Home with the goods.' }).waitFor({ timeout: 45_000 });
        console.log('Complete DOM-controlled extraction', JSON.stringify(await read(page)));
        await bounds(page, 'desktop won'); await page.screenshot({ path: `${output}/victory.png` });
        await page.setViewportSize({ width: 390, height: 844 }); await bounds(page, 'phone won');
        await page.screenshot({ path: `${output}/phone-victory.png` });
        await page.getByRole('button', { name: 'New shift →' }).click(); check((await read(page)).seed !== 431, 'New shift did not change seed');
        await clickVisible(page, 'Begin recovery');
        // Park in the southern patrol lane to verify a real hull-loss outcome.
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(() => (JSON.parse(document.querySelector('[data-snapshot]')!.getAttribute('data-snapshot')!) as { z: number }).z <= 3.25);
        await page.keyboard.up('ArrowUp');
        await page.getByRole('heading', { name: 'Tow needed.' }).waitFor({ timeout: 20_000 });
        await bounds(page, 'phone lost'); await page.screenshot({ path: `${output}/phone-loss.png` });
        await page.setViewportSize({ width: 1366, height: 768 }); await bounds(page, 'desktop lost');
        await page.getByRole('button', { name: 'Retry this shift' }).click();
        check((await read(page)).time === 0 && (await read(page)).hull === 3, 'Loss retry did not reset mission');
        await clickVisible(page, 'Begin recovery');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.getByRole('heading', { name: 'Anchors down.' }).waitFor();
      }
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await unsupported.addInitScript(() => {
      const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
        if (String(args[0]).startsWith('webgl')) return null;
        return original.apply(this, args);
      } as typeof original;
    });
    const page = await unsupported.newPage(); await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor(); await bounds(page, 'phone unsupported');
  } finally { await unsupported.close(); }
  check(errors.filter((error) => !error.includes('Error creating WebGL context')).length === 0, errors.join('\n'));
  console.log('Viewport, steering, boost, pause, restart, complete extraction and hull loss, new shift, blur pause, animation and GPU fallback checks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
