// After npm run check: node --import tsx experiments/ricochet-workshop/verify-ui.ts
import { chromium } from 'playwright';
import type { BrowserContext, Page } from 'playwright';
import { preview } from 'vite';
import { evaluateRoom, generateRoom } from './rooms.ts';
import { traceShot } from './core.ts';

function check(value: boolean, message: string): asserts value { if (!value) throw new Error(message); }
const output = '.visual-checks/ricochet-workshop';
const standardSeed = 202672;
type AudioStats = { contexts: number; voices: number[]; maxRms: number; currentRms: number };

async function instrumentAudio(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    // tsx preserves nested function names in serialized Playwright callbacks.
    Reflect.set(window, '__name', (value: unknown) => value);
    const stats: AudioStats = { contexts: 0, voices: [], maxRms: 0, currentRms: 0 };
    Reflect.set(window, '__ricochetAudio', stats);
    const NativeAudio = window.AudioContext;
    window.AudioContext = class extends NativeAudio {
      constructor() {
        super();
        stats.contexts++;
        const analyser = this.createAnalyser();
        analyser.fftSize = 1024;
        const makeGain = this.createGain.bind(this);
        this.createGain = () => { const gain = makeGain(); gain.connect(analyser); return gain; };
        const makeOscillator = this.createOscillator.bind(this);
        this.createOscillator = () => {
          const oscillator = makeOscillator();
          const start = oscillator.start.bind(oscillator);
          const setFrequency = oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
          let frequency = oscillator.frequency.value;
          oscillator.frequency.setValueAtTime = (value, time) => { frequency = value; return setFrequency(value, time); };
          oscillator.start = (when) => { stats.voices.push(frequency); start(when); };
          return oscillator;
        };
        const data = new Float32Array(1024);
        const sample = () => {
          if (this.state === 'closed') return;
          analyser.getFloatTimeDomainData(data);
          stats.currentRms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
          stats.maxRms = Math.max(stats.maxRms, stats.currentRms);
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }
    };
  });
}

async function audioStats(page: Page): Promise<AudioStats> { return page.evaluate(() => Reflect.get(window, '__ricochetAudio') as AudioStats); }
async function fit(page: Page, height: number): Promise<void> {
  await page.evaluate(() => scrollTo(0, 0));
  const measured = await page.evaluate(() => ({
    bottom: Math.max(...[...document.querySelectorAll('#experiment-root button, #experiment-root input, #experiment-root select, #experiment-root svg[role=img]')].map((item) => item.getBoundingClientRect().bottom)),
    overflow: document.documentElement.scrollWidth > innerWidth,
  }));
  check(measured.bottom <= height + 1, `Controls below fold: ${measured.bottom} > ${height}`);
  check(!measured.overflow, 'Horizontal overflow');
}
async function setAim(page: Page, angle: number): Promise<void> {
  await page.getByLabel('Aim', { exact: true }).evaluate((input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, angle);
  check(Number(await page.getByLabel('Aim', { exact: true }).inputValue()) === angle, 'Aim input did not reach React');
}
async function waitForShot(page: Page): Promise<void> {
  await page.locator('[data-flight]').waitFor({ state: 'detached', timeout: 20000 });
}

let server: Awaited<ReturnType<typeof preview>> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
const evidence: unknown[] = [];
try {
  const root = process.cwd();
  const base = process.argv[2] ?? '/';
  check(/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base), 'Invalid hosting path');
  server = await preview({ configFile: false, root, base, logLevel: 'silent', build: { outDir: `${root}/dist` }, preview: { host: '127.0.0.1', port: 0, open: false } });
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  check(address !== null && typeof address !== 'string', 'No owned loopback preview port');
  const url = `http://127.0.0.1:${address.port}${base}experiments/ricochet-workshop/`;

  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const phone = viewport.width < 700;
    const context = await browser.newContext({ viewport, reducedMotion: phone ? 'reduce' : 'no-preference', hasTouch: phone, isMobile: phone });
    try {
      await instrumentAudio(context);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(`${url}?seed=${standardSeed}&level=standard`, { waitUntil: 'networkidle' });
      const fireButton = page.getByRole('button', { name: 'Fire shot ↗', exact: true });
      await fireButton.waitFor();
      await fit(page, viewport.height);
      check((await audioStats(page)).contexts === 0, 'Audio initialized before a gesture');
      check(await page.getByRole('button', { name: /Useful angle|Hint/ }).count() === 0, 'Solver hint remains visible');
      check(await page.locator('svg polyline').count() === 0, 'A future trajectory is visible');
      await page.screenshot({ path: `${output}/review-${viewport.width}-ready.png` });

      const room = generateRoom({ seed: standardSeed, difficulty: 'standard' });
      const quality = evaluateRoom(room);
      await setAim(page, quality.solution[0]!);
      await page.evaluate(() => {
        const events: { id: string; distance: number }[] = [];
        const observer = new MutationObserver((records) => {
          for (const record of records) if (record.target instanceof Element && record.target.getAttribute('data-live') === 'false') {
            events.push({ id: record.target.getAttribute('data-ring') ?? '', distance: Number(document.querySelector('[data-flight]')?.getAttribute('data-distance')) });
          }
        });
        observer.observe(document.querySelector('svg[role=img]')!, { attributes: true, subtree: true, attributeFilter: ['data-live'] });
        Reflect.set(window, '__ricochetContacts', { events, observer });
      });
      await fireButton.click();
      const shot = traceShot(room, quality.solution[0]!);
      const motion = await page.evaluate(async () => {
        const samples: { time: number; distance: number; position: string | null; live: number }[] = [];
        const started = performance.now();
        await new Promise<void>((resolve) => {
          const sample = (now: number) => {
            const flight = document.querySelector('[data-flight]');
            if (now - started >= 100) samples.push({ time: now, distance: Number(flight?.getAttribute('data-distance')), position: document.querySelector('[data-ball]')?.getAttribute('transform') ?? null, live: document.querySelectorAll('[data-live=true]').length });
            if (now - started < 850 && flight) requestAnimationFrame(sample); else resolve();
          };
          requestAnimationFrame(sample);
        });
        return samples;
      });
      check(new Set(motion.map((sample) => sample.position)).size > 5, 'The rendered ball did not move continuously');
      check(motion.some((sample) => sample.distance > 0 && sample.distance < shot.distance), 'No intermediate flight rendered');
      for (const sample of motion) {
        const reached = shot.points.filter((point) => point.target && point.distance <= sample.distance - 30).length;
        check(sample.live <= room.targets.length - reached, 'Ring collections lag behind visible contact');
      }
      if (!phone) {
        await page.getByRole('button', { name: 'Pause flight', exact: true }).click();
        const frozen = await page.locator('[data-flight]').getAttribute('data-distance');
        await page.waitForTimeout(180);
        check(await page.locator('[data-flight]').getAttribute('data-distance') === frozen, 'Pause did not freeze the ball');
        check((await audioStats(page)).currentRms < 0.0001, 'Paused voices did not stop');
        await fit(page, viewport.height);
        await page.screenshot({ path: `${output}/review-${viewport.width}-paused.png` });
        await page.getByRole('button', { name: 'Resume flight', exact: true }).first().click();
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.getByText('Flight paused', { exact: true }).waitFor();
        await page.evaluate(() => { Reflect.deleteProperty(document, 'hidden'); });
        await page.getByRole('button', { name: 'Resume flight', exact: true }).first().click();
      }
      await page.screenshot({ path: `${output}/review-${viewport.width}-flight.png` });
      await waitForShot(page);
      const contacts = await page.evaluate(() => {
        const state = Reflect.get(window, '__ricochetContacts') as { events: { id: string; distance: number }[]; observer: MutationObserver };
        state.observer.disconnect();
        return state.events;
      });
      check(contacts.map((event) => event.id).join(',') === shot.hits.join(','), 'Live ring events do not match the production contact order');
      for (const event of contacts) {
        const expected = shot.points.find((point) => point.target === event.id)!.distance;
        check(event.distance >= expected && event.distance - expected < 90, 'A ring was collected before contact or long after the ball passed');
      }
      await setAim(page, quality.solution[1]!);
      await fireButton.click();
      await page.getByRole('button', { name: 'Next room ↗', exact: true }).waitFor({ timeout: 20000 });
      await fit(page, viewport.height);
      await page.screenshot({ path: `${output}/review-${viewport.width}-clear.png` });
      const audio = await audioStats(page);
      check(audio.contexts === 1 && audio.voices.length >= 8, 'Launch/contact/outcome voices were not scheduled');
      check(audio.maxRms > 0.001, 'The actual audio graph produced no nonzero samples');
      check(audio.voices.some((frequency) => frequency > 530), 'Collection tones are missing');
      check(audio.voices.some((frequency) => frequency >= 230 && frequency <= 250), 'Wall impact tones are missing');
      check(audio.voices.some((frequency) => frequency >= 380 && frequency <= 400), 'Bumper impact tones are missing');
      check(audio.voices.includes(210) && audio.voices.includes(880), 'Launch or success sound is missing');

      await page.getByRole('button', { name: 'Undo shot', exact: false }).click();
      check((await page.locator('[role=status]').innerText()).includes('taken back'), 'Undo failed');
      const aim = page.getByLabel('Aim', { exact: true });
      const before = Number(await aim.inputValue());
      await aim.focus(); await aim.press('ArrowRight');
      check(Number(await aim.inputValue()) === before + 0.25, 'Keyboard quarter-degree aim failed');
      await page.getByRole('button', { name: 'Aim left a quarter degree', exact: true }).click();
      check(Number(await aim.inputValue()) === before, 'Touch-friendly fine aim failed');
      await page.getByRole('button', { name: 'Restart', exact: false }).click();
      const miss = quality.patterns.find((pattern) => pattern.mask === 0)!;
      await setAim(page, miss.angle);
      for (let index = 0; index < room.shots; index++) { await fireButton.click(); await waitForShot(page); }
      await page.getByRole('button', { name: 'Try again ↻', exact: true }).waitFor();
      const failedAudio = await audioStats(page);
      check(failedAudio.voices.includes(170) && failedAudio.voices.includes(250) && failedAudio.voices.includes(320), 'Miss, failure or reset sound is missing');
      await fit(page, viewport.height);
      await page.screenshot({ path: `${output}/review-${viewport.width}-failed.png` });
      await page.getByRole('button', { name: 'Try again ↻', exact: true }).click();
      await page.getByRole('img', { name: /Drag to aim/ }).click({ position: { x: 45, y: 60 } });
      check(Number(await aim.inputValue()) !== miss.angle, 'Pointer aim failed');
      await fireButton.click();
      await page.waitForTimeout(100);
      await page.getByRole('button', { name: 'Restart', exact: false }).click();
      await page.waitForTimeout(150);
      check(await page.locator('[data-flight]').count() === 0, 'Restart left a stale flight');
      check(await page.locator('[data-live=true]').count() === room.targets.length, 'Restart did not restore rings');

      await page.getByRole('button', { name: 'Mute sound', exact: true }).click();
      const voiceCount = (await audioStats(page)).voices.length;
      await fireButton.click(); await waitForShot(page);
      check((await audioStats(page)).voices.length === voiceCount, 'Muted gameplay scheduled sound');
      await page.getByRole('button', { name: 'New room', exact: true }).click();
      await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
      check(new URL(page.url()).searchParams.get('seed') === String(standardSeed + 1), 'New-room URL did not update');
      check(await page.getByRole('button', { name: 'Unmute sound', exact: true }).count() === 1, 'Mute did not survive a room change');
      await page.goBack(); await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
      check(new URL(page.url()).searchParams.get('seed') === String(standardSeed), 'Back did not restore the room');
      await page.goForward(); await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
      check(new URL(page.url()).searchParams.get('seed') === String(standardSeed + 1), 'Forward did not restore the room');
      await page.goBack(); await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Expand game', exact: true }).click();
      await page.getByRole('button', { name: 'Exit expanded view', exact: true }).waitFor();
      await fit(page, viewport.height);
      await page.getByRole('button', { name: 'Exit expanded view', exact: true }).click();
      await fit(page, viewport.height);
      await page.getByLabel('Challenge difficulty').selectOption('expert');
      await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
      check(await page.locator('[data-live=true]').count() === 6, 'Expert room did not load');
      await fit(page, viewport.height);
      if (!phone) {
        const seed = Number(new URL(page.url()).searchParams.get('seed'));
        const expert = evaluateRoom(generateRoom({ seed, difficulty: 'expert' }));
        for (const angle of expert.solution) { await setAim(page, angle); await fireButton.click(); await waitForShot(page); }
        await page.getByRole('button', { name: 'Next room ↗', exact: true }).waitFor();
        await page.screenshot({ path: `${output}/review-expert-clear.png` });
      }

      const intervals = motion.slice(1).map((sample, index) => sample.time - motion[index]!.time).sort((a, b) => a - b);
      const environment = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl');
        const debug = gl?.getExtension('WEBGL_debug_renderer_info');
        return { pixelRatio: devicePixelRatio, renderer: debug && gl ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : 'unavailable' };
      });
      evidence.push({ viewport, ...environment, sampleLengthMs: motion.at(-1)!.time - motion[0]!.time, samples: motion.length, changedPositions: new Set(motion.map((sample) => sample.position)).size, medianMs: intervals[Math.floor(intervals.length / 2)], p95Ms: intervals[Math.floor(intervals.length * 0.95)], over32ms: intervals.filter((value) => value > 32).length, contacts, audio, scenarios: 'continuous flight, contact collection, win, undo, keyboard/pointer aim, failure, restart during flight, mute, room URL/back/forward, expert, expanded view' });
      console.log(`Passed ${viewport.width}×${viewport.height} production scenarios.`);
    } finally { await context.close(); }
  }
  const recovery = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await recovery.newPage();
    await page.route('**/room.worker-*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Deliberate builder failure");' }));
    await page.goto(url);
    await page.getByText('The room builder stopped. Try a new room.', { exact: true }).waitFor();
    await fit(page, 844);
    await page.screenshot({ path: `${output}/review-builder-error.png` });
    await page.unroute('**/room.worker-*.js');
    await page.getByRole('button', { name: 'New room', exact: true }).click();
    await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
    evidence.push({ recovery: 'Deliberately failed worker showed useful error and New room recovered.' });
  } finally { await recovery.close(); }
  const reflow = await browser.newContext({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  try {
    const page = await reflow.newPage();
    await page.goto(url);
    await page.getByRole('button', { name: 'Fire shot ↗', exact: true }).waitFor();
    const measured = await page.evaluate(() => ({ width: document.querySelector('svg[role=img]')!.getBoundingClientRect().width, overflow: document.documentElement.scrollWidth > innerWidth }));
    check(measured.width >= 240 && !measured.overflow, 'Small-window reflow collapsed the field or overflowed horizontally');
    await page.screenshot({ path: `${output}/review-320-reflow.png`, fullPage: true });
    evidence.push({ reflow: '320×568 retains a readable field and normal vertical scrolling.', ...measured });
  } finally { await reflow.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log(JSON.stringify(evidence, null, 2));
} finally {
  try { await browser?.close(); }
  finally {
    if (server) {
      if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
      await new Promise<void>((resolve, reject) => server!.httpServer.close((error) => error ? reject(error) : resolve()));
    }
  }
}
