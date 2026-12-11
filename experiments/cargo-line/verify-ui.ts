// Optional focused browser review. Run after npm run check:
// node --import tsx experiments/cargo-line/verify-ui.ts [hosting-base]
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { preview } from 'vite';
import { generateContract } from './contracts.ts';
import { position } from './core.ts';

declare global {
  interface Window {
    cargoAudioProbe: { notes: { frequency: number; type: string }[]; analyser: AnalyserNode | null; context: AudioContext | null };
  }
}
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const floor = (page: Page) => page.getByRole('group', { name: 'Conveyor routing floor' });
async function waitState(page: Page, state: string): Promise<void> {
  await page.waitForFunction((status) => document.querySelector('[data-status]')?.getAttribute('data-status') === status, state, { timeout: 18_000 });
}
async function bounds(page: Page, height: number): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  const controls = await page.getByRole('button', { name: /^(▶ Dispatch|Ⅱ Pause|▶ Resume|↶ Revise route|Next contract|Next lesson|Try a contract)/ }).boundingBox();
  const board = await floor(page).boundingBox();
  check(controls && controls.y + controls.height <= height, 'Dispatch controls below the fold.');
  check(board && board.y + board.height <= height, 'Routing floor below the fold.');
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'Page horizontal overflow.');
  for (const button of await page.getByRole('button', { name: /Turn junction/ }).all()) {
    const rect = await button.boundingBox();
    check(rect && rect.width >= 43.9 && rect.height >= 43.9, 'Junction touch target below 44px.');
  }
}
async function audioProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.cargoAudioProbe = { notes: [], analyser: null, context: null };
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      private attached = false;
      override createGain(): GainNode {
        const gain = super.createGain();
        if (!this.attached) {
          this.attached = true;
          const analyser = super.createAnalyser();
          const silent = super.createGain();
          silent.gain.value = 0;
          gain.connect(analyser).connect(silent).connect(this.destination);
          window.cargoAudioProbe.analyser = analyser;
          window.cargoAudioProbe.context = this;
        }
        return gain;
      }
      override createOscillator(): OscillatorNode {
        const oscillator = super.createOscillator();
        const set = oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
        oscillator.frequency.setValueAtTime = (value, time) => {
          window.cargoAudioProbe.notes.push({ frequency: value, type: oscillator.type });
          return set(value, time);
        };
        return oscillator;
      }
    };
  });
}
async function movingSamples(page: Page, selector: string, duration = 440) {
  return page.evaluate(async ({ selector, duration }) => {
    const samples: { time: number; x: number; y: number; opacity: number }[] = [];
    const started = performance.now();
    await new Promise<void>((resolve) => {
      function frame(now: number): void {
        const element = document.querySelector(selector);
        if (element) {
          const rect = element.getBoundingClientRect();
          samples.push({ time: now, x: rect.x, y: rect.y, opacity: Number(getComputedStyle(element).opacity) });
        }
        if (now - started < duration) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
    return samples;
  }, { selector, duration });
}

const root = process.cwd();
const base = process.argv[2] ?? '/';
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)) throw new Error('Hosting path must look like /playground/.');
let server: Awaited<ReturnType<typeof preview>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
try {
  server = await preview({ configFile: false, root, base, logLevel: 'silent', build: { outDir: `${root}/dist` }, preview: { host: '127.0.0.1', port: 0, open: false } });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No owned loopback preview.');
  const url = `http://127.0.0.1:${address.port}${base}experiments/cargo-line/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 360, height: 780 }]) {
    const context = await browser.newContext({ viewport: size, hasTouch: size.width < 760, isMobile: size.width < 760, reducedMotion: 'no-preference' });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      // tsx preserves nested function names; its helper must exist in the serialized browser callbacks.
      await page.addInitScript('globalThis.__name = (value) => value;');
      await audioProbe(page);
      await page.goto(url, { waitUntil: 'networkidle' });
      check(await page.getByRole('button', { name: /hint/i }).count() === 0, 'Solution hints are exposed.');
      await page.getByRole('combobox', { name: 'Choose lesson' }).selectOption('5');
      await bounds(page, size.height);
      await page.screenshot({ path: `.visual-checks/cargo-line/ready-${size.width}.png` });
      if (size.width === 1366) {
        await page.getByRole('combobox', { name: 'Choose lesson' }).selectOption('0');
        const first = page.getByRole('button', { name: /C4: junction/ });
        await first.focus(); await page.keyboard.press('Enter');
        check((await first.getAttribute('aria-label'))?.includes('up'), 'Keyboard junction activation failed.');
        await page.getByRole('button', { name: /E2: junction/ }).click();
        await page.getByRole('button', { name: /Step/ }).click();
        await page.waitForTimeout(600);
        await page.getByRole('button', { name: /Step/ }).click();
        const samples = await movingSamples(page, '[data-parcel="21-0"]');
        check(samples.length >= 8 && new Set(samples.map((sample) => sample.x.toFixed(1))).size >= 8, 'Parcel did not cross actual intermediate rendered positions.');
        check(samples.at(-1)!.x - samples[0]!.x > 25, 'Travel did not cover the expected cell span.');
        const intervals = samples.slice(1).map((sample, index) => sample.time - samples[index]!.time).sort((a, b) => a - b);
        const diagnostic = { browser: browser.version(), viewport: size, devicePixelRatio: await page.evaluate(() => devicePixelRatio), samples, frameIntervals: { mean: intervals.reduce((a, b) => a + b, 0) / intervals.length, p95: intervals[Math.floor(intervals.length * .95)], max: intervals.at(-1) }, userAgent: await page.evaluate(() => navigator.userAgent) };
        console.log(JSON.stringify({ motion: { ...diagnostic, samples: { count: samples.length, first: samples[0], middle: samples[Math.floor(samples.length / 2)], last: samples.at(-1) } } }));
        await page.getByRole('button', { name: /Resume/ }).click();
        await page.waitForTimeout(80);
        const motorRms = await page.evaluate(() => {
          const analyser = window.cargoAudioProbe.analyser;
          const values = new Float32Array(analyser?.fftSize ?? 0);
          analyser?.getFloatTimeDomainData(values);
          return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / Math.max(1, values.length));
        });
        check(motorRms > .00001, 'Activated audio graph produced no signal.');
        const continuous = await movingSamples(page, '[data-parcel="21-0"]', 1400);
        const pacing = continuous.slice(1).map((sample, index) => sample.time - continuous[index]!.time).sort((a, b) => a - b);
        console.log(JSON.stringify({ pacing: { browser: browser.version(), viewport: size, devicePixelRatio: await page.evaluate(() => devicePixelRatio), duration: 1400, renderedPositions: new Set(continuous.map((sample) => `${sample.x.toFixed(1)},${sample.y.toFixed(1)}`)).size, samples: continuous.length, mean: pacing.reduce((sum, value) => sum + value, 0) / pacing.length, p95: pacing[Math.floor(pacing.length * .95)], max: pacing.at(-1) } }));
        await page.waitForFunction(() => Number(document.querySelector('[data-beat]')?.getAttribute('data-beat')) >= 3);
        await page.waitForTimeout(100);
        await page.getByRole('button', { name: /Pause/ }).click();
        const paused = await movingSamples(page, '[data-parcel="21-0"]', 200);
        check(Math.abs(paused.at(-1)!.x - paused[0]!.x) < .1 && Math.abs(paused.at(-1)!.y - paused[0]!.y) < .1, 'Pause did not freeze transport.');
        await page.getByRole('button', { name: /Resume/ }).hover();
        check(await page.getByRole('button', { name: /Resume/ }).evaluate((button) => getComputedStyle(button).backgroundColor === 'rgb(46, 107, 115)'), 'Primary hover contrast regressed.');
        await page.getByRole('button', { name: /Resume/ }).click();
        await page.locator('[data-outcome="deliver"]').first().waitFor();
        const arrival = await movingSamples(page, '[data-outcome="deliver"]', 360);
        check(new Set(arrival.map((sample) => `${sample.x.toFixed(1)},${sample.y.toFixed(1)}`)).size >= 6, 'Dock arrival blinked instead of travelling.');
        await page.screenshot({ path: '.visual-checks/cargo-line/arrival.png' });
        await waitState(page, 'won'); await page.waitForTimeout(900);
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/won.png' });
        const sound = await page.evaluate(() => {
          const probe = window.cargoAudioProbe;
          const values = new Float32Array(probe.analyser?.fftSize ?? 0);
          probe.analyser?.getFloatTimeDomainData(values);
          return { state: probe.context?.state, notes: probe.notes, rms: Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / Math.max(1, values.length)) };
        });
        check(sound.state === 'running', 'Audio was not user-activated.');
        for (const frequency of [320, 130, 75, 480, 523.25, 1046.5]) check(sound.notes.some((note) => Math.abs(note.frequency - frequency) < .1), `Missing action/outcome oscillator ${frequency}.`);
        console.log(JSON.stringify({ audio: { state: sound.state, signalRms: sound.rms, motorRms, frequencies: [...new Set(sound.notes.map((note) => note.frequency))] } }));
        await page.getByRole('button', { name: 'Mute sound' }).click();
        const beforeMute = sound.notes.length;
        await page.getByRole('button', { name: /Next lesson/ }).click();
        await page.getByRole('button', { name: /Step/ }).click();
        check(await page.evaluate(() => window.cargoAudioProbe.notes.length) === beforeMute, 'Muted action created sound voices.');
        await page.getByRole('button', { name: 'Unmute sound' }).click();
        await page.getByRole('combobox', { name: 'Choose lesson' }).selectOption('5');
        await page.getByRole('button', { name: /Dispatch/ }).click();
        await waitState(page, 'jammed'); await page.waitForTimeout(650);
        check(await page.locator('[data-outcome="fault"]').count() > 0, 'No visible fault carriers.');
        check(await page.evaluate(() => window.cargoAudioProbe.notes.some((note) => note.type === 'sawtooth' && note.frequency === 190)), 'Failure sound not wired.');
        await bounds(page, size.height);
        const collided = await page.locator('[data-outcome="fault"]').all();
        const firstFault = await collided[0]!.boundingBox();
        const secondFault = await collided[1]!.boundingBox();
        check(firstFault && secondFault && Math.abs(firstFault.x - secondFault.x) >= 15, 'Collided parcel letters overlap completely.');
        await page.screenshot({ path: '.visual-checks/cargo-line/jammed.png' });
        await page.getByRole('button', { name: '↶ Revise route', exact: true }).click();
        check(await page.locator('[data-parcel]').count() === 0, 'Revision left stale animation.');
        await page.getByRole('button', { name: 'Enter fullscreen' }).click();
        await page.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
        await page.getByRole('button', { name: 'Exit fullscreen' }).click();
        await page.goto(`${url}?contract=6`, { waitUntil: 'networkidle' });
        const contract = generateContract(6);
        for (const [key, target] of Object.entries(contract.level.solution)) {
          const cell = Number(key); const tile = contract.level.tiles[cell];
          check(tile?.kind === 'junction', 'Reference switch missing.');
          const turns = (target - tile.initial + tile.directions.length) % tile.directions.length;
          for (let turn = 0; turn < turns; turn++) await page.getByRole('button', { name: new RegExp(`^${position(cell, contract.level)}:`) }).click();
        }
        for (let beat = 0; beat < contract.quality.clearBeats; beat++) await page.getByRole('button', { name: /Step/ }).click();
        await waitState(page, 'won'); await page.waitForTimeout(650);
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/contract-clear.png' });
        await page.getByRole('button', { name: /Next contract/ }).click();
        check(new URL(page.url()).searchParams.get('contract') === '7', 'Next contract URL missing.');
        await page.goBack();
        check(await page.getByText('CONTRACT #6', { exact: true }).isVisible(), 'Back did not restore contract.');
        await page.reload();
        check(await page.getByText('CONTRACT #6', { exact: true }).isVisible(), 'Reload did not restore seed.');
        await page.getByRole('button', { name: /Dispatch/ }).click();
        await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
        await waitState(page, 'paused');
        await page.waitForTimeout(120);
        const hiddenRms = await page.evaluate(() => {
          const analyser = window.cargoAudioProbe.analyser;
          const values = new Float32Array(analyser?.fftSize ?? 0);
          analyser?.getFloatTimeDomainData(values);
          return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / Math.max(1, values.length));
        });
        check(hiddenRms < .000001, 'Hidden page audio did not stop.');
      } else if (size.width === 390) {
        await page.getByRole('button', { name: /Dispatch/ }).tap();
        await waitState(page, 'jammed');
        await page.waitForTimeout(600);
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/jammed-phone.png' });
        await page.getByRole('combobox', { name: 'Choose lesson' }).selectOption('0');
        await page.getByRole('button', { name: /C4: junction/ }).tap();
        check((await page.getByRole('button', { name: /C4: junction/ }).getAttribute('aria-label'))?.includes('up'), 'Touch turn failed.');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const duration = await page.getByRole('button', { name: /C4: junction/ }).evaluate((button) => getComputedStyle(button).transitionDuration);
        check(duration === '0s', 'Reduced motion transition remains.');
        await page.goto(`${url}?contract=6`, { waitUntil: 'networkidle' });
        await bounds(page, size.height);
        await page.screenshot({ path: '.visual-checks/cargo-line/contract-phone.png' });
        await page.getByRole('button', { name: /Step/ }).tap();
        await page.waitForTimeout(160);
        await page.getByRole('button', { name: /Step/ }).tap();
        const restrained = await movingSamples(page, '[data-parcel]', 180);
        check(new Set(restrained.map((sample) => `${sample.x.toFixed(1)},${sample.y.toFixed(1)}`)).size === 1, 'Reduced motion carrier still travels.');
      }
      console.log(`Passed ${size.width} x ${size.height}: layout and focused interactions.`);
    } finally { await context.close(); }
  }
  check(errors.length === 0, errors.join('\n'));
} finally {
  try { await browser?.close(); }
  finally {
    if (server) {
      if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
      await new Promise<void>((resolve, reject) => server!.httpServer.close((error) => error ? reject(error) : resolve()));
    }
  }
}
