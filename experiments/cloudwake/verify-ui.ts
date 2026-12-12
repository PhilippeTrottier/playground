// Focused production-build checks, kept with this experiment.
// node --import tsx experiments/cloudwake/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function clickVisible(page: Page, name: string) {
  const button = page.getByRole('button', { name });
  await button.waitFor({ state: 'visible' });
  const rect = await button.boundingBox();
  check(rect, `Missing ${name} button`);
  // A locator's scrollIntoViewIfNeeded can scroll the page while an absolute card
  // is entering. A real pointer click preserves the observed viewport bounds.
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}
async function bounds(page: Page, label: string) {
  const result = await page.locator('[data-phase]').evaluate((root, label) => {
    const outside = [...root.querySelectorAll('button, [role="status"], h2, [aria-label="Flight status"]')].flatMap((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width && (rect.bottom > innerHeight + 1 || rect.top < 0 || rect.right > innerWidth + 1 || rect.left < 0)
        ? [{ text: node.textContent, bottom: rect.bottom }] : [];
    });
    return { label, scrollY, rootTop: root.getBoundingClientRect().top, rootBottom: root.getBoundingClientRect().bottom, viewport: [innerWidth, innerHeight], outside, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  }, label);
  console.log('Bounds', JSON.stringify(result));
  check(!result.outside.length && !result.overflow && result.rootTop >= 0 && result.rootBottom <= result.viewport[1]! + 1, `${label}: primary UI outside viewport`);
}
const audioProbe = `(() => {
  const stats = { contexts: [], tones: [], sources: [] };
  window.cloudwakeAudio = stats;
  const Original = window.AudioContext;
  window.AudioContext = class extends Original {
    constructor() { super(); stats.contexts.push(this); }
    createOscillator() {
      const node = super.createOscillator();
      const source = { node, active: false }; stats.sources.push(source);
      const set = node.frequency.setValueAtTime.bind(node.frequency);
      node.frequency.setValueAtTime = (value, time) => { stats.tones.push(value); return set(value, time); };
      const start = node.start.bind(node), stop = node.stop.bind(node);
      node.start = (...args) => { source.active = true; return start(...args); };
      node.stop = (...args) => { source.active = false; return stop(...args); };
      return node;
    }
    createBufferSource() {
      const node = super.createBufferSource();
      const source = { node, active: false }; stats.sources.push(source);
      const start = node.start.bind(node), stop = node.stop.bind(node);
      node.start = (...args) => { source.active = true; return start(...args); };
      node.stop = (...args) => { source.active = false; return stop(...args); };
      return node;
    }
  };
})()`;
async function audioState(page: Page) {
  return await page.evaluate(() => {
    const stats = (window as Window & { cloudwakeAudio?: { contexts: AudioContext[]; tones: number[]; sources: { node: OscillatorNode | AudioBufferSourceNode; active: boolean }[] } }).cloudwakeAudio!;
    return { contexts: stats.contexts.length, running: stats.contexts.filter(context => context.state === 'running').length,
      tones: [...new Set(stats.tones)], loops: stats.sources.filter(source => source.active && (source.node instanceof AudioBufferSourceNode || source.node.type === 'triangle')).length };
  });
}
const output = '.visual-checks/cloudwake';
let server: PreviewServer | undefined;
let browser: Browser | undefined;
const errors: string[] = [];
try {
  server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No preview port');
  const url = `http://127.0.0.1:${address.port}/experiments/cloudwake/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, isMobile: size.touch, hasTouch: size.touch, reducedMotion: size.touch ? 'reduce' : 'no-preference' });
    try {
      await context.addInitScript({ content: audioProbe });
      await context.addInitScript(() => {
        const state = window as Window & { cloudwakeClears?: number[] };
        state.cloudwakeClears = [];
        const original = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear = function (mask) {
          state.cloudwakeClears!.push(performance.now());
          if (state.cloudwakeClears!.length > 2000) state.cloudwakeClears!.shift();
          original.call(this, mask);
        };
      });
      const page = await context.newPage(); page.setDefaultTimeout(15_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 0);
      await bounds(page, `${size.name} ready`);
      await page.screenshot({ path: `${output}/${size.name}-ready.png` });
      await page.getByRole('button', { name: 'Expand flight view' }).click();
      await page.getByRole('button', { name: 'Exit expanded view' }).waitFor();
      await bounds(page, size.name + ' expanded');
      await page.getByRole('button', { name: 'Exit expanded view' }).click();
      await page.getByRole('button', { name: 'Expand flight view' }).waitFor();
      check((await audioState(page)).contexts === 0, 'Audio created before user activation');
      await page.getByRole('button', { name: 'Launch glider' }).click();
      await page.waitForFunction(() => Number((window as Window & { cloudwakeAudio?: { contexts: unknown[] } }).cloudwakeAudio?.contexts.length) > 0);
      await page.keyboard.down('Space');
      await page.waitForTimeout(250);
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"held":true'), 'Keyboard hold did not reach flight rules');
      await page.keyboard.down('ArrowUp');
      await page.keyboard.up('Space');
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"held":true'), 'Releasing Space cancelled a held arrow');
      await page.keyboard.up('ArrowUp');
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"held":false'), 'Final release left lift engaged');
      await page.getByRole('button', { name: 'Mute sound' }).focus();
      await page.keyboard.press('p');
      await page.getByRole('heading', { name: 'Flight paused.' }).waitFor();
      check((await audioState(page)).loops === 0, 'Flight loops continued while paused');
      await bounds(page, `${size.name} paused`);
      // Element screenshots include the pause card composited over the canvas.
      // Let its 300 ms entry transition settle before comparing frozen pixels.
      await page.waitForTimeout(350);
      const frozen = await page.locator('canvas').screenshot({ path: `${output}/${size.name}-paused.png` });
      const frozenFrame = await page.locator('[data-render-frame]').getAttribute('data-render-frame');
      await page.waitForTimeout(180);
      check(frozen.equals(await page.locator('canvas').screenshot()), 'Paused scene pixels changed');
      check(frozenFrame === await page.locator('[data-render-frame]').getAttribute('data-render-frame'), 'Paused flight kept rendering unchanged frames');
      await page.getByRole('button', { name: 'Start over', exact: true }).click();
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"distance":0'), 'Restart did not reset flight');
      await clickVisible(page, 'Launch glider');
      await bounds(page, `${size.name} relaunched`);
      if (size.touch) {
        const button = page.getByRole('button', { name: 'Hold to climb', exact: true });
        const rect = await button.boundingBox(); check(rect, 'No lift control bounds');
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.mouse.down(); await page.waitForTimeout(130);
        check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"held":true'), 'Pointer hold did not reach flight rules');
        await page.mouse.up();
        await page.getByRole('button', { name: 'Pause flight', exact: true }).click();
      } else {
        await page.getByRole('button', { name: 'Mute sound' }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
        await page.waitForFunction(() => {
          const stats = (window as Window & { cloudwakeAudio?: { contexts: AudioContext[]; sources: { node: OscillatorNode | AudioBufferSourceNode; active: boolean }[] } }).cloudwakeAudio!;
          return stats.contexts.filter(context => context.state === 'running').length === 1 && stats.sources.filter(source => source.active && (source.node instanceof AudioBufferSourceNode || source.node.type === 'triangle')).length === 2;
        });
        await page.getByRole('button', { name: 'Mute sound' }).click();
        check(await page.getByRole('button', { name: 'Enable sound' }).getAttribute('aria-pressed') === 'false', 'Sound toggle failed');
        check((await audioState(page)).loops === 0, 'Muted flight kept its loops');
        await page.getByRole('button', { name: 'Enable sound' }).click();
        // A bounded representative failure uses real rules and no flight input.
        await page.getByText('↑ Cloud bank').waitFor();
        await page.screenshot({ path: `${output}/cloud-bank.png` });
        await page.getByRole('heading', { name: 'Hull lost.' }).waitFor({ timeout: 20_000 });
        check((await audioState(page)).loops === 0, 'Flight loops continued after loss');
        await bounds(page, 'desktop loss'); await page.screenshot({ path: `${output}/loss.png` });
        await page.setViewportSize({ width: 390, height: 844 });
        await bounds(page, 'phone loss');
        await page.setViewportSize({ width: 1366, height: 768 });
        await page.getByRole('button', { name: 'Fly this sky again' }).click();
        await clickVisible(page, 'Launch glider');
        // Plain JS avoids tsx's injected function-name helpers crossing realms.
        await page.evaluate(`(() => {
          const root = document.querySelector('[data-snapshot]');
          let previous = false; let last = 0;
          function steer(now) {
            const game = JSON.parse(root.getAttribute('data-snapshot'));
            if (game.phase !== 'flying') return;
            if (now - last >= 100 && !game.paused) {
              last = now;
              const gate = game.gates[game.passed] ?? game.gates.at(-1);
              const target = game.passed === 0 ? gate.spark : gate.center;
              const held = game.altitude + game.velocity * .44 < target;
              if (held !== previous) document.dispatchEvent(new KeyboardEvent(held ? 'keydown' : 'keyup', { key: ' ', bubbles: true }));
              previous = held;
            }
            requestAnimationFrame(steer);
          }
          requestAnimationFrame(steer);
        })()`);
        await page.waitForTimeout(4500);
        const before = await page.locator('canvas').screenshot();
        await page.waitForTimeout(180);
        check(!before.equals(await page.locator('canvas').screenshot()), 'Animated canvas pixels did not change');
        const movement = await page.evaluate(async () => {
          const host = document.querySelector<HTMLElement>('[data-render-frame]')!;
          const poses: number[][] = [];
          for (let frame = 0; frame < 30; frame++) {
            await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
            poses.push([Number(host.dataset['renderDistance']), Number(host.dataset['renderAltitude'])]);
          }
          return { poses, distinct: new Set(poses.map(pose => pose[0])).size };
        });
        check(movement.distinct > 20, 'Rendered intermediate travel did not change across frames');
        check(movement.poses.every((pose, i) => !i || pose[0]! > movement.poses[i - 1]![0]!), 'Rendered flight travel stepped backward');
        console.log('Intermediate rendered motion', JSON.stringify(movement));
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          for (let i = 0; i < 121; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const raw = ((window as Window & { cloudwakeClears?: number[] }).cloudwakeClears ?? []).filter((time) => time >= start);
          const intervals = raw.slice(1).map((time, i) => time - raw[i]!).sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], sampleMs: performance.now() - start, renderedFrames: raw.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1), over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0), quality: document.querySelector('[data-quality]')?.getAttribute('data-quality') ?? 'full',
          };
        });
        check(metrics.renderedFrames > 80, 'WebGL rendering sample incomplete');
        console.log('Animation', JSON.stringify(metrics));
        await bounds(page, 'desktop flying'); await page.screenshot({ path: `${output}/flying.png` });
        await page.waitForFunction(() => {
          const raw = document.querySelector('[data-snapshot]')?.getAttribute('data-snapshot');
          if (!raw) return false;
          const state = JSON.parse(raw) as { passed: number; phase: string };
          return state.passed >= 12 || state.phase !== 'flying';
        }, undefined, { timeout: 60_000 });
        await bounds(page, 'desktop moving-hoop straits');
        await page.screenshot({ path: `${output}/straits.png` });
        await page.getByRole('heading', { name: 'Landfall!' }).waitFor({ timeout: 90_000 });
        await bounds(page, 'desktop victory'); await page.screenshot({ path: `${output}/victory.png` });
        const outcome = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as { cleared: number; hearts: number; score: number };
        console.log('UI complete voyage', JSON.stringify(outcome));
        check(outcome.cleared === 18 && outcome.hearts === 3, 'UI steering could not complete a safe route');
        const audio = await audioState(page);
        console.log('Audio wiring', JSON.stringify(audio));
        for (const frequency of [330, 240, 170, 100, 220, 392, 660, 988, 1046]) check(audio.tones.includes(frequency), 'Missing flight/action/outcome audio frequency ' + frequency);
        check(audio.loops === 0, 'Flight loops continued after victory');
        await page.setViewportSize({ width: 390, height: 844 });
        await bounds(page, 'phone victory'); await page.screenshot({ path: `${output}/phone-victory.png` });
        await page.getByRole('button', { name: 'Find a new sky' }).click();
        check(!(await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('"seed":731,'), 'New sky did not replace the course');
        await clickVisible(page, 'Launch glider');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.getByRole('heading', { name: 'Flight paused.' }).waitFor();
        check((await audioState(page)).loops === 0, 'Flight loops continued on focus loss');
        await page.keyboard.press('p');
        await page.waitForFunction(() => document.querySelector('[data-snapshot]')?.getAttribute('data-snapshot')?.includes('"paused":false'));
        check((await audioState(page)).loops === 2, 'Flight loops did not resume');
        await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
        await page.getByRole('heading', { name: 'Flight paused.' }).waitFor();
        check((await audioState(page)).loops === 0, 'Flight loops continued while hidden');
        await page.evaluate(() => { Reflect.deleteProperty(document, 'hidden'); });
      check((await audioState(page)).loops === 0, 'Flight loops continued while paused');
      }
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await unsupported.addInitScript(() => {
      HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Fullscreen unavailable in this fixture'));
      const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
        if (String(args[0]).startsWith('webgl')) return null;
        return original.apply(this, args);
      } as typeof original;
    });
    const page = await unsupported.newPage(); await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Expand flight view' }).click();
    await page.getByRole('button', { name: 'Exit expanded view' }).waitFor();
    await bounds(page, 'phone expanded fallback');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Expand flight view' }).waitFor();
    await bounds(page, 'phone unsupported'); await page.screenshot({ path: `${output}/unsupported.png` });
  } finally { await unsupported.close(); }
  check(errors.filter((error) => !error.includes('Error creating WebGL context')).length === 0, errors.join('\n'));
  console.log('Viewport, keyboard/pointer hold, pause, restart, sound, complete win/loss, new sky, focus-loss pause, animation, and GPU fallback checks passed.');
} finally {
  await browser?.close();
  const http = server?.httpServer;
  if (http) {
    if ('closeAllConnections' in http) http.closeAllConnections();
    await new Promise<void>((resolve, reject) => http.close((error) => error ? reject(error) : resolve()));
  }
}
