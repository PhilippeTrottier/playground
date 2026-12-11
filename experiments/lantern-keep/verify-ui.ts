// Focused integration and animation diagnostics. Run after npm run check:
// node --import tsx experiments/lantern-keep/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';
import { pads, towerKinds } from './core.ts';
import { mixedPlan } from './simulate.ts';

declare global {
  interface Window {
    lanternAudio: { hz: number; at: number }[];
    lanternPeaks: number[];
    lanternFlights: { id: number; age: number; x: number; z: number }[];
    lanternImpacts: number;
    lanternSpirits: string[];
    lanternActive: number;
    lanternMaxActive: number;
  }
}

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
async function bounds(page: Page, label: string) {
  const result = await page.locator('[data-phase]').evaluate((root, label) => {
    const box = root.getBoundingClientRect();
    const outside = [...root.querySelectorAll('button, [role="status"]')].flatMap((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width && (rect.bottom > innerHeight + 1 || rect.top < 0 || rect.right > innerWidth + 1 || rect.left < 0)
        ? [{ text: node.textContent, bottom: rect.bottom, right: rect.right }] : [];
    });
    return { label, rootBottom: box.bottom, viewport: [innerWidth, innerHeight], outside, horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  }, label);
  console.log('Bounds', JSON.stringify(result));
  check(!result.outside.length && !result.horizontalOverflow && result.rootBottom <= result.viewport[1]! + 1, `${label}: primary UI escapes viewport`);
}
const output = '.visual-checks/lantern-keep';
let server: PreviewServer | undefined;
let browser: Browser | undefined;
const errors: string[] = [];
try {
  server = await preview({
    configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
    build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
  });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'Missing preview address');
  const url = `http://127.0.0.1:${address.port}/experiments/lantern-keep/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1,
      isMobile: size.touch, hasTouch: size.touch, reducedMotion: size.touch ? 'reduce' : 'no-preference',
    });
    try {
      if (size.touch) await context.addInitScript(() => Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: undefined }));
      await context.addInitScript(() => {
        const state = window as Window & { lanternClears?: number[] };
        state.lanternClears = [];
        state.lanternAudio = []; state.lanternPeaks = []; state.lanternFlights = []; state.lanternSpirits = []; state.lanternImpacts = 0;
        state.lanternActive = 0; state.lanternMaxActive = 0;
        const create = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'createOscillator')!.value as AudioContext['createOscillator'];
        AudioContext.prototype.createOscillator = function () {
          const oscillator = create.call(this);
          state.lanternActive++; state.lanternMaxActive = Math.max(state.lanternMaxActive, state.lanternActive);
          oscillator.addEventListener('ended', () => { state.lanternAudio.push({ hz: oscillator.frequency.value, at: this.currentTime }); state.lanternActive--; });
          return oscillator;
        };
        const connect = Object.getOwnPropertyDescriptor(AudioNode.prototype, 'connect')!.value as AudioNode['connect'];
        AudioNode.prototype.connect = function (this: AudioNode, ...args: [AudioNode | AudioParam, number?, number?]) {
          const destination = args[0];
          if (destination === this.context.destination) {
            const analyser = this.context.createAnalyser(); analyser.fftSize = 256;
            Reflect.apply(connect, this, [analyser]);
            const samples = new Float32Array(analyser.fftSize);
            const probe = new MutationObserver(() => {
              analyser.getFloatTimeDomainData(samples); state.lanternPeaks.push(Math.max(...samples.map(Math.abs)));
              if (state.lanternPeaks.length >= 5000 || this.context.state === 'closed') probe.disconnect();
            });
            probe.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          }
          return Reflect.apply(connect, this, args) as AudioNode;
        };
        document.addEventListener('DOMContentLoaded', () => {
          new MutationObserver(() => {
            const host = document.querySelector<HTMLElement>('[data-projectile]');
            if (host?.dataset['projectile']) state.lanternFlights.push(JSON.parse(host.dataset['projectile']) as { id: number; age: number; x: number; z: number });
            if (host?.dataset['spirit']) state.lanternSpirits.push(host.dataset['spirit']);
            state.lanternImpacts = Math.max(state.lanternImpacts ?? 0, Number(host?.dataset['impacts'] ?? 0));
          }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-render-frame'] });
        });
        const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear = function (mask) {
          state.lanternClears!.push(performance.now());
          if (state.lanternClears!.length > 3000) state.lanternClears!.shift();
          clear.call(this, mask);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); if (message.text().includes('audio could not start')) console.log(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 3);
      await bounds(page, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      await page.getByRole('button', { name: /^Midnight watch/ }).click();
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"coins":90'), 'Midnight budget was not applied');
      await page.getByRole('button', { name: /^Garden watch/ }).click();
      if (size.touch) {
        await page.getByRole('button', { name: 'Fullscreen garden', exact: true }).click();
        await bounds(page, `${size.name} expanded fallback`);
        await page.getByRole('button', { name: 'Exit fullscreen garden', exact: true }).click();
      }
      if (!size.touch) {
        check(await page.evaluate(() => window.lanternAudio.length) === 0, 'Audio started without activation');
        await page.getByRole('button', { name: 'Sound off' }).click();
        check(await page.getByRole('button', { name: 'Sound on' }).getAttribute('aria-pressed') === 'true', 'Audio was not user-enabled');
        await page.getByRole('button', { name: 'Fullscreen garden', exact: true }).click();
        await bounds(page, 'fullscreen');
        await page.getByRole('button', { name: 'Restart campaign', exact: true }).focus();
        await page.keyboard.press('Tab');
        check(await page.getByRole('button', { name: 'Sound on' }).evaluate((button) => button === document.activeElement), 'Fullscreen focus escaped the game');
        await page.getByRole('button', { name: 'Exit fullscreen garden', exact: true }).click();
        await page.getByRole('button', { name: 'Build Ember at B for 35 light', exact: true }).focus();
        await page.keyboard.press('Enter');
        check(await page.getByRole('button', { name: 'Site B, Ember, level 1', exact: true }).evaluate((button) => button === document.activeElement), 'Keyboard build lost focus when the shop closed');
        await page.getByRole('button', { name: /^Upgrade/ }).focus();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
        await page.screenshot({ path: `${output}/upgrade.png` });
        await page.getByRole('button', { name: /^Sell/ }).click();
        await page.screenshot({ path: `${output}/sell.png` });
        await page.getByRole('button', { name: 'Restart campaign', exact: true }).click();
        await page.getByRole('button', { name: 'Restart', exact: true }).click();
      }
      await page.getByRole('button', { name: 'Build Tide at B for 45 light', exact: true }).click();
      await page.getByRole('button', { name: 'Site D, empty', exact: true }).click();
      await page.getByRole('button', { name: 'Build Prism at D for 60 light', exact: true }).click();
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('D:prism:1'), 'Build did not reach production state');
      await bounds(page, `${size.name} built`);
      await page.screenshot({ path: `${output}/${size.name}-built.png` });
      await page.getByRole('button', { name: 'Start wave 1' }).click();
      check(await page.getByRole('button', { name: /^Build / }).count() === 0, 'Construction choices remain during combat');
      await bounds(page, `${size.name} active`);
      await page.screenshot({ path: `${output}/${size.name}-active.png` });
      await page.getByRole('button', { name: 'Strongest', exact: true }).click();
      check(await page.getByRole('button', { name: 'Strongest', exact: true }).getAttribute('aria-pressed') === 'true', 'Target priority failed');
      await page.getByRole('button', { name: 'Pause night' }).click();
      await page.getByRole('status').filter({ hasText: 'Paused' }).waitFor();
      await page.waitForTimeout(250);
      const frozen = await page.locator('canvas').screenshot();
      await page.waitForTimeout(180);
      check(frozen.equals(await page.locator('canvas').screenshot()), 'Paused garden is still moving');
      await page.getByRole('button', { name: 'Resume night' }).click();
      if (!size.touch) {
        await page.evaluate(() => { window.lanternAudio = []; window.lanternPeaks = []; });
        await page.waitForFunction(() => {
          const raw = document.querySelector<HTMLElement>('[data-projectile]')?.dataset['projectile'];
          if (!raw) return false;
          const flight = JSON.parse(raw) as { age: number };
          if (flight.age < .03 || flight.age > .12) return false;
          [...document.querySelectorAll('button')].find((button) => button.textContent?.startsWith('Pause night'))?.click();
          return true;
        });
        await page.getByRole('button', { name: 'Resume night' }).waitFor();
        console.log('Intermediate projectile', await page.locator('[data-projectile]').getAttribute('data-projectile'));
        await page.screenshot({ path: `${output}/projectile-midflight.png` });
        await page.getByRole('button', { name: 'Resume night' }).click();
        await page.waitForTimeout(180);
        await page.getByRole('button', { name: 'Pause night' }).click();
        await page.screenshot({ path: `${output}/projectile-impact.png` });
        await page.getByRole('button', { name: 'Resume night' }).click();
        await page.waitForTimeout(2500);
        const before = await page.locator('canvas').screenshot();
        await page.waitForTimeout(180);
        check(!before.equals(await page.locator('canvas').screenshot()), 'Animated scene pixels did not change');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now(); const draws: number[] = [];
          const observer = new MutationObserver(() => draws.push(performance.now()));
          observer.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          const times: number[] = [];
          for (let i = 0; i < 121; i++) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
          observer.disconnect();
          const intervals = draws.slice(1).map((time, i) => time - draws[i]!).sort((a, b) => a - b);
          const raw = ((window as Window & { lanternClears?: number[] }).lanternClears ?? []).filter((time) => time >= start);
          return {
            gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
            quality: document.querySelector('[data-quality]')?.getAttribute('data-quality') ?? 'full',
            sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length, webglClears: raw.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1),
            over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
          };
        });
        console.log('Animation', JSON.stringify(metrics));
        check(metrics.renderedFrames > 80 && metrics.webglClears > 80, 'Rendered-frame diagnostic was incomplete');
        await page.screenshot({ path: `${output}/combat.png` });
        await page.waitForTimeout(10_000);
        const feedback = await page.evaluate(() => {
          const state = window;
          const flights = state.lanternFlights;
          return { frequencies: state.lanternAudio.map((note) => note.hz), peak: Math.max(...state.lanternPeaks), flights, impacts: state.lanternImpacts, spiritPositions: new Set(state.lanternSpirits).size };
        });
        console.log('Combat feedback', JSON.stringify({ ...feedback, flights: feedback.flights.length }));
        check(feedback.frequencies.some((hz) => hz > 350 && hz < 390), 'Prism firing did not trigger audio');
        check(feedback.frequencies.some((hz) => hz > 640 && hz < 680), 'Tide firing did not trigger audio');
        check(feedback.frequencies.some((hz) => hz > 1280 && hz < 1360), 'Defeat did not trigger audio');
        check(feedback.peak > .001 && feedback.peak < .8, 'Audio waveform was silent or excessive');
        check(feedback.flights.some((sample, i, samples) => samples.some((other, j) => j !== i && sample.id === other.id && sample.age !== other.age && Math.hypot(sample.x - other.x, sample.z - other.z) > .01)), 'No projectile was sampled between launch and impact');
        check(feedback.impacts > 0 && feedback.spiritPositions > 20, 'Impact or continuous spirit motion was missing');
        const beforeSpeed = await page.evaluate(() => window.lanternAudio.length);
        await page.getByRole('button', { name: /Game speed 1 times/ }).click();
        await page.waitForTimeout(300);
        check(await page.evaluate((start) => window.lanternAudio.slice(start).some((note) => note.hz >= 429 && note.hz <= 451), beforeSpeed), 'Speed change did not emit its sound');
        await page.getByRole('status').filter({ hasText: 'Speed ×2' }).waitFor();
        await page.getByRole('button', { name: /Game speed 2 times/ }).click();
        await page.getByRole('button', { name: 'Sound on' }).click();
        await page.getByRole('button', { name: 'Sound off' }).waitFor();
        await page.waitForTimeout(80);
        const mutedCount = await page.evaluate(() => window.lanternAudio.length);
        await page.getByRole('button', { name: /Game speed 1 times/ }).click();
        await page.waitForTimeout(500);
        check(await page.evaluate(() => window.lanternAudio.length) === mutedCount, 'Muted action emitted sound');
        await page.getByRole('button', { name: /Game speed 2 times/ }).click();
        await page.getByRole('button', { name: 'Restart campaign', exact: true }).click();
        await page.getByRole('button', { name: 'Restart', exact: true }).click();
        check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"coins":110'), 'Restart did not reset the campaign');
        await page.getByRole('button', { name: /Game speed 1 times/ }).click();
        await page.getByRole('button', { name: 'Start wave 1' }).click();
        await page.getByRole('button', { name: 'Start wave 2' }).waitFor({ timeout: 35_000 });
        await page.getByRole('button', { name: 'Start wave 2' }).click();
        await page.getByRole('heading', { name: 'A new night awaits.' }).waitFor({ timeout: 20_000 });
        await bounds(page, 'short-desktop loss');
        await page.screenshot({ path: `${output}/loss.png` });
        await page.setViewportSize({ width: 390, height: 844 });
        await bounds(page, 'phone loss');
        await page.screenshot({ path: `${output}/phone-loss.png` });
        await page.getByRole('button', { name: 'Play another night' }).click();
        await page.setViewportSize({ width: 1366, height: 768 });
        let purchaseIndex = 0;
        for (let wave = 1; wave <= 6; wave++) {
          while (purchaseIndex < mixedPlan.length) {
            const purchase = mixedPlan[purchaseIndex]!;
            const saved = await page.locator('[data-snapshot]').getAttribute('data-snapshot');
            const state = JSON.parse(saved!) as { coins: number };
            const cost = purchase.upgrade ? towerKinds[purchase.kind].upgrade : towerKinds[purchase.kind].cost;
            if (cost > state.coins) break;
            await page.getByRole('button', { name: new RegExp(`^Site ${pads[purchase.pad]!.name},`) }).click();
            if (purchase.upgrade) await page.getByRole('button', { name: /^Upgrade/ }).click();
            else await page.getByRole('button', { name: `Build ${towerKinds[purchase.kind].name} at ${pads[purchase.pad]!.name} for ${cost} light`, exact: true }).click();
            purchaseIndex++;
          }
          await page.getByRole('button', { name: `Start wave ${wave}` }).click();
          if (wave === 6) await page.getByRole('button', { name: 'Sound off' }).click();
          await page.locator('[data-phase="build"], [data-phase="won"], [data-phase="lost"]').waitFor({ timeout: 60_000 });
          check(await page.locator('[data-phase]').getAttribute('data-phase') !== 'lost', `UI campaign lost wave ${wave}`);
          console.log(`UI campaign completed wave ${wave}`);
        }
        await page.getByRole('heading', { name: 'You kept the light.' }).waitFor();
        const busyAudio = await page.evaluate(() => ({ peak: Math.max(...window.lanternPeaks), voices: window.lanternMaxActive, ember: window.lanternAudio.some((note) => note.hz >= 263 && note.hz <= 277) }));
        check(busyAudio.peak > .001 && busyAudio.peak < .8 && busyAudio.voices <= 18 && busyAudio.ember, 'Busy-wave sound mix or Ember firing failed');
        console.log('Busy-wave audio', JSON.stringify(busyAudio));
        await bounds(page, 'short-desktop victory');
        await page.screenshot({ path: `${output}/victory.png` });
        await page.setViewportSize({ width: 390, height: 844 });
        await bounds(page, 'phone victory');
        await page.screenshot({ path: `${output}/phone-victory.png` });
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
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported.png` });
  } finally { await unsupported.close(); }
  // WebGLRenderer logs its expected unsupported-context error before the useful fallback.
  check(errors.filter((error) => !error.includes('Error creating WebGL context')).length === 0, errors.join('\n'));
  console.log('Viewport, contextual controls, keyboard focus, fullscreen/fallback, build/upgrade/sale, pause/resume, actual combat/speed audio and mute, restart, loss, complete victory, intermediate motion, and context-loss checks passed.');
} finally {
  await browser?.close();
  if (server) {
    if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
    await new Promise<void>((resolve, reject) => server!.httpServer.close((error) => error ? reject(error) : resolve()));
  }
}
