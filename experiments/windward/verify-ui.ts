// Focused experience check after npm run check. Uses only an owned loopback
// preview and fresh headless contexts. Run: node --import tsx experiments/windward/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const output = '.visual-checks/windward';
const errors: string[] = [];
let browser: Browser | undefined;
let server: PreviewServer | undefined;
interface AudioProbe { context: AudioContext; analyser: AnalyserNode }
type ProbeWindow = Window & { windwardAudio?: AudioProbe[] };

async function bounds(page: Page, label: string) {
  const result = await page.locator('#experiment-root > div').evaluate((root) => {
    const box = root.getBoundingClientRect();
    const outside = [...root.querySelectorAll('button, select, [role="status"]')].filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width && (rect.bottom > innerHeight + 1 || rect.right > innerWidth + 1 || rect.left < 0);
    }).map((node) => node.textContent?.trim());
    return { bottom: box.bottom, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, outside };
  });
  console.log(label, JSON.stringify(result));
  check(!result.overflow && !result.outside.length && result.bottom <= result.height + 1, `${label}: controls outside viewport`);
}
async function ready(page: Page) { await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 3); }
async function floor(page: Page, number: number) { await page.getByRole('button', { name: new RegExp(`^Floor ${number}(,|$)`) }).click(); }
async function build(page: Page, pieces: string[], shifts: number[]) {
  for (let i = 0; i < pieces.length; i++) {
    await floor(page, i + 1);
    await page.getByRole('button', { name: new RegExp(`^${pieces[i]}`) }).click();
    await page.getByRole('button', { name: shifts[i] === -1 ? '← Left' : shifts[i] === 1 ? 'Right →' : 'Straight', exact: true }).click();
  }
}
async function signal(page: Page, ms: number) {
  return page.evaluate(async (duration) => {
    const probes = (window as ProbeWindow).windwardAudio ?? [];
    let peak = 0; let energy = 0; let samples = 0;
    const phases = { build: 0, wind: 0, fracture: 0, impact: 0, success: 0 };
    const poses: { mode: string | null; top: string | null; fracture: number }[] = [];
    const start = performance.now();
    while (performance.now() - start < duration) {
      for (const { analyser } of probes) {
        const values = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(values);
        const mode = document.querySelector('section[data-mode]')?.getAttribute('data-mode');
        const fracture = Number(document.querySelector('[data-fracture]')?.getAttribute('data-fracture')?.split(',')[1] ?? -1);
        const top = document.querySelector('[data-tower-top]')?.getAttribute('data-tower-top') ?? null;
        if (poses.at(-1)?.top !== top && poses.length < 200) poses.push({ mode: mode ?? null, top, fracture });
        for (const value of values) {
          const magnitude = Math.abs(value); peak = Math.max(peak, magnitude); energy += value * value; samples++;
          if (mode === 'test') phases.wind = Math.max(phases.wind, magnitude);
          if (mode === 'build') phases.build = Math.max(phases.build, magnitude);
          if (mode === 'won') phases.success = Math.max(phases.success, magnitude);
          if (mode === 'lost' && fracture < .4) phases.fracture = Math.max(phases.fracture, magnitude);
          if (mode === 'lost' && fracture >= .85 && fracture < 1.8) phases.impact = Math.max(phases.impact, magnitude);
        }
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    return { peak, rms: Math.sqrt(energy / Math.max(1, samples)), phases, poses, contexts: probes.length, states: probes.map(({ context }) => context.state) };
  }, ms);
}
async function pose(page: Page) { return page.locator('[data-tower-top]').getAttribute('data-tower-top'); }
async function canvasCapture(page: Page, name: string) { const clip = await page.locator('canvas').boundingBox(); check(clip, 'Missing canvas bounds'); await page.screenshot({ path: `${output}/${name}.png`, clip }); }

try {
  browser = await chromium.launch({ headless: true });
  server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'No preview port');
  const url = `http://127.0.0.1:${address.port}/experiments/windward/`;
  const sizes = process.argv.includes('--motion-only') ? [] : [{ name: 'desktop', width: 1366, height: 768, touch: false }, { name: 'phone', width: 390, height: 844, touch: true }, { name: 'small-phone', width: 360, height: 740, touch: true }];
  for (const size of sizes) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, reducedMotion: size.touch ? 'reduce' : 'no-preference', isMobile: size.touch, hasTouch: size.touch });
    try {
      await context.addInitScript(() => {
        const Native = window.AudioContext; const observed = new WeakSet<AudioContext>();
        (window as ProbeWindow).windwardAudio = [];
        window.AudioContext = class extends Native {
          override createGain(): GainNode {
            const gain = super.createGain();
            if (!observed.has(this)) { observed.add(this); const analyser = this.createAnalyser(); analyser.fftSize = 512; gain.connect(analyser); (window as ProbeWindow).windwardAudio!.push({ context: this, analyser }); }
            return gain;
          }
        };
      });
      const page = await context.newPage(); page.setDefaultTimeout(12000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' }); await ready(page);
      await bounds(page, `${size.name} build`);
      await page.screenshot({ path: `${output}/${size.name}-build.png` });
      check((await signal(page, 80)).contexts === 0, 'Audio initialized before user activation');
      // Pick between the posts, away from the deck, with mouse and touch.
      const canvas = page.locator('canvas');
      const box = await canvas.boundingBox(); check(box, 'Missing build canvas');
      const position = { x: box.width * .5, y: box.height * .53 };
      if (size.touch) await canvas.tap({ position });
      else {
        await canvas.hover({ position });
        check(await canvas.evaluate((element) => getComputedStyle(element).cursor) === 'pointer', 'Floor hover cursor missing');
        await canvas.click({ position });
      }
      check(await page.getByRole('button', { name: 'Floor 2', exact: true }).getAttribute('aria-pressed') === 'true', 'Open frame did not select floor 2');
      await floor(page, 1);

      if (!size.touch) {
        // Capture normal-motion intermediate frames, not only logical endpoints.
        const failureSignal = signal(page, 4300);
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.waitForTimeout(230);
        await canvasCapture(page, 'wobble');
        await page.getByRole('button', { name: 'Revise the tower' }).waitFor();
        const breaking = await pose(page); await canvasCapture(page, 'fracture');
        const falling = await pose(page); await canvasCapture(page, 'falling');
        await page.waitForTimeout(650);
        await page.waitForTimeout(300); const fallen = await pose(page); await canvasCapture(page, 'fallen');
        check(breaking !== falling && falling !== fallen, 'Fall skipped intermediate poses');
        check(Number(fallen!.split(',')[1]) < 2, 'Crown never fell to the ground');
        const failureAudio = await failureSignal;
        console.log('Motion/audio failure', JSON.stringify({ breaking, falling, fallen, failureAudio: { ...failureAudio, poses: failureAudio.poses.length } }));
        check(failureAudio.poses.filter((item) => item.mode === 'test').length > 3, 'Tower did not bend through intermediate rendered positions');
        check(failureAudio.phases.wind > .01, 'Trial wind produced no audio signal');
        check(failureAudio.phases.fracture > .01 && failureAudio.phases.impact > .01, 'Fracture/impact produced no audio output');
        await page.getByRole('button', { name: 'Revise the tower' }).click();
        const buildSignal = signal(page, 900);
        await page.getByRole('button', { name: 'Cross truss' }).click();
        const buildAudio = await buildSignal; check(buildAudio.phases.build > .01, 'Construction produced no audio output');
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        await page.waitForTimeout(350); await page.getByRole('button', { name: 'Pause sea trial' }).click();
        await page.waitForTimeout(300);
        const paused = await page.locator('canvas').screenshot(); const pausedPose = await pose(page);
        await page.waitForTimeout(180);
        check(paused.equals(await page.locator('canvas').screenshot()) && pausedPose === await pose(page), 'Pause left rendered motion running');
        check((await signal(page, 100)).states.every((state) => state === 'suspended'), 'Pause left audio running');
        const winSignal = signal(page, 6000);
        await page.getByRole('button', { name: 'Resume sea trial' }).click();
        await page.getByRole('button', { name: 'Next coastal site' }).waitFor();
        const winAudio = await winSignal; check(winAudio.phases.success > .01, 'Beacon lighting produced no audio output');
        await bounds(page, 'desktop win');
        console.log('Action/audio success', JSON.stringify({ buildAudio: { ...buildAudio, poses: buildAudio.poses.length }, winAudio: { ...winAudio, poses: winAudio.poses.length } }));
        await page.getByRole('button', { name: 'Revise', exact: true }).click();
        await page.getByRole('button', { name: 'Sound', exact: true }).click();
        await page.waitForTimeout(900); await page.getByRole('button', { name: 'Test the forecast' }).click();
        check((await signal(page, 350)).peak < .0001, 'Muted trial still produced audio');
        await page.getByRole('button', { name: 'Revise', exact: true }).click();
        await page.getByRole('button', { name: 'Enter fullscreen' }).click(); await bounds(page, 'desktop fullscreen');
        await page.getByRole('button', { name: 'Exit fullscreen' }).click();
      }
      // Distinct geometry/palettes and longer briefs are reviewed at all sizes.
      for (let site = 1; site < 5; site++) {
        await page.getByRole('combobox', { name: 'Coastal site' }).selectOption(String(site)); await ready(page);
        await bounds(page, `${size.name} coast ${site + 1}`);
        await page.screenshot({ path: `${output}/${size.name}-coast-${site + 1}.png` });
      }
      await build(page, ['Stone collar', 'Stone collar', 'Cross truss', 'Stone collar', 'Cross truss', 'Open frame', 'Open frame'], [1, -1, 0, -1, 1, 1, 1]);
      await bounds(page, `${size.name} seven-floor blueprint`);
      if (!size.touch) {
        await page.getByRole('button', { name: 'Test the forecast' }).click();
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!; const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const times: number[] = []; const poses = new Set<string>();
          const observer = new MutationObserver(() => { times.push(performance.now()); poses.add(document.querySelector('[data-tower-top]')!.getAttribute('data-tower-top')!); });
          observer.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          await new Promise<void>((resolve) => setTimeout(resolve, 2600)); observer.disconnect();
          const intervals = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => a - b);
          return { gpu: String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], frames: times.length, uniquePoses: poses.size, sampleMs: times.at(-1)! - times[0]!, median: intervals[Math.floor(intervals.length * .5)], p95: intervals[Math.floor(intervals.length * .95)], max: intervals.at(-1) };
        });
        console.log('Rendered motion diagnostics', JSON.stringify(metrics)); check(metrics.uniquePoses > 10, 'Rendered tower motion did not change during diagnostic');
      } else await page.getByRole('button', { name: 'Test the forecast' }).click();
      await page.getByRole('button', { name: 'Return to first site' }).waitFor({ timeout: 20000 });
      await bounds(page, `${size.name} final win`); await page.screenshot({ path: `${output}/${size.name}-final-win.png` });
      await page.getByRole('button', { name: 'New weather' }).click(); await ready(page);
      if (!size.touch) check(await page.getByRole('button', { name: 'Sound', exact: true }).getAttribute('aria-pressed') === 'false', 'Mute preference did not survive a new brief');
      const nextQuery = page.url(); check(nextQuery.includes('weather='), 'New weather was not shareable');
      await page.goBack(); await ready(page); check(!page.url().includes('weather='), 'Back did not restore previous brief');
      await page.goForward(); await ready(page); check(page.url() === nextQuery, 'Forward did not restore weather');
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  // Controlled browser time preserves diagnostic images at exact intermediate
  // poses even when software-GPU screenshot readback itself takes a long time.
  const controlled = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
  try {
    const page = await controlled.newPage();
    const clockTime = new Date('2026-12-11T12:00:00Z');
    await page.clock.install({ time: clockTime });
    await page.clock.pauseAt(new Date(clockTime.getTime() + 1000));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.clock.runFor(500); await ready(page);
    await page.getByRole('button', { name: 'Floor 4, crown' }).click({ force: true });
    const sceneBox = await page.locator('canvas').boundingBox(); check(sceneBox, 'Missing raycast scene');
    await page.locator('canvas').click({ force: true, position: { x: sceneBox.width * .5, y: sceneBox.height * .59 } });
    check(await page.getByRole('button', { name: 'Floor 4, crown' }).getAttribute('aria-pressed') === 'false', 'Tower raycast did not select the lower floor');
    await page.getByRole('img', { name: /Interactive three-dimensional/ }).focus();
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Home');
    await page.getByRole('button', { name: 'Test the forecast' }).click({ force: true });
    await page.clock.runFor(500); const bending = await pose(page); await canvasCapture(page, 'controlled-wobble');
    await page.clock.runFor(1050); const fracture = await pose(page); await canvasCapture(page, 'controlled-fracture');
    await page.clock.runFor(450); const falling = await pose(page); await canvasCapture(page, 'controlled-falling');
    await page.clock.runFor(900); const fallen = await pose(page); await canvasCapture(page, 'controlled-fallen');
    check(bending !== fracture && fracture !== falling && falling !== fallen, 'Controlled browser motion skipped a phase');
    check(Number(falling!.split(',')[1]) > Number(fallen!.split(',')[1]) + 1, 'Intermediate fall was not above its landing');
    console.log('Controlled browser poses', JSON.stringify({ bending, fracture, falling, fallen }));
    await page.getByRole('combobox', { name: 'Coastal site' }).selectOption('4');
    await page.clock.runFor(500); await ready(page);
    await page.getByRole('button', { name: 'Stone collar' }).click({ force: true });
    for (const number of [6, 7]) {
      await page.getByRole('button', { name: new RegExp(`^Floor ${number}(,|$)`) }).click({ force: true });
      await page.getByRole('button', { name: 'Right →', exact: true }).click({ force: true });
    }
    await page.clock.runFor(300);
    await page.getByRole('button', { name: 'Test the forecast' }).click({ force: true });
    await page.clock.runFor(1600);
    const higherBreak = await page.locator('[data-fracture]').getAttribute('data-fracture');
    check(Number(higherBreak!.split(',')[0]) > 0, 'Higher connection failure fixture did not fracture above the base');
    await canvasCapture(page, 'higher-fracture'); await page.clock.runFor(450); await canvasCapture(page, 'higher-falling');
    console.log('Higher connection fracture', higherBreak);
  } finally { await controlled.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await unsupported.addInitScript(() => {
      const native = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof native>) { return String(args[0]).startsWith('webgl') ? null : native.apply(this, args); } as typeof native;
    });
    const page = await unsupported.newPage();
    await page.goto(`${url}?site=999&weather=bad`, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL' }).waitFor();
    check(await page.getByRole('combobox').inputValue() === '0', 'Invalid site query did not fall back');
    await page.screenshot({ path: `${output}/unsupported.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log(sizes.length ? 'Passed layout, construction, wobble, fracture, fall, audio output, mute, pause, wins, immersion, and URL history checks.' : 'Passed focused controlled motion, raycast, keyboard, and graphics fallback checks.');
} finally {
  try { await browser?.close(); } finally { if (server) { if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections(); await new Promise<void>((resolve, reject) => server?.httpServer.close((error) => error ? reject(error) : resolve())); } }
}
