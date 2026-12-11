// Optional production UI smoke check: node --import tsx experiments/private-envelope/verify-ui.ts
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function focused(page: Page, selector: string, name: string): Promise<void> {
  await page.locator(selector).waitFor({ state: 'visible' });
  check(await page.locator(selector).evaluate((element) => element === document.activeElement), `${name}: keyboard focus was lost.`);
}

async function bounds(page: Page, name: string): Promise<void> {
  await page.evaluate(() => scrollTo(0, 0));
  const report = await page.locator('#experiment-root').evaluate((root) => {
    const rect = root.getBoundingClientRect();
    return { bottom: rect.bottom, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  console.log(`${name}: primary bottom ${Math.round(report.bottom)} / ${report.height}`);
  check(report.bottom <= report.height + 1, `${name}: primary interface is below the fold.`);
  check(!report.overflow, `${name}: horizontal page overflow.`);
}

let server: PreviewServer | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
const password = 'cobalt meadow lantern apricot';
const message = 'Meet me by the old oak.\n\nBring the blue notebook. 🦊';
try {
  server = await preview({
    configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
    build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
  });
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview port.');
  const url = `http://127.0.0.1:${address.port}/experiments/private-envelope/`;
  for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 1280, height: 720 }, { width: 360, height: 780 }]) {
    const name = `${size.width}x${size.height}`;
    const context = await browser.newContext({
      viewport: size, isMobile: size.width < 700, hasTouch: size.width < 700,
      reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (event) => { if (event.type() === 'error') errors.push(event.text()); });
      const requests: string[] = [];
      page.on('request', (request) => requests.push(request.url()));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Seal message', exact: true }).waitFor();
      await bounds(page, `${name} initial`);
      await page.getByRole('button', { name: 'Open an envelope', exact: true }).click();
      await focused(page, '#envelope-input', `${name} switch to open`);
      await page.getByLabel('Import envelope file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
      await page.getByRole('alert').filter({ hasText: 'not a Private message envelope' }).waitFor();
      await page.getByRole('button', { name: 'Seal a message', exact: true }).click();
      await focused(page, '#envelope-input', `${name} switch to seal`);
      const loadedRequests = requests.length;
      await page.getByLabel('Your message', { exact: false }).fill(message);
      await page.getByLabel('Passphrase', { exact: true }).fill(password);
      await page.getByLabel('Repeat passphrase').fill('not the same passphrase');
      await page.getByRole('button', { name: 'Seal message', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'do not match' }).waitFor();
      await bounds(page, `${name} mismatch`);
      await page.getByLabel('Repeat passphrase').fill(password);
      await page.getByRole('button', { name: 'Show', exact: true }).click();
      check(await page.getByLabel('Passphrase', { exact: true }).getAttribute('type') === 'text', 'Show passphrase is not wired.');
      await page.getByRole('button', { name: 'Seal message', exact: true }).click();
      await page.getByRole('heading', { name: 'Ready to send' }).waitFor();
      await focused(page, '#envelope-result-heading', `${name} sealed result`);
      await page.keyboard.press('Tab');
      await focused(page, '#envelope-result', `${name} manual result selection`);
      await page.keyboard.press('Tab');
      check(await page.getByRole('button', { name: 'Copy envelope', exact: true }).evaluate((element) => element === document.activeElement), 'The result is not followed by its copy action in keyboard order.');
      const envelope = await page.getByLabel('Encrypted envelope · copy the whole result').inputValue();
      check((await page.getByLabel('Your message', { exact: false }).inputValue()) === '', 'Plaintext was retained after sealing.');
      check((await page.getByLabel('Passphrase', { exact: true }).inputValue()) === '', 'Passphrase was retained after sealing.');
      await bounds(page, `${name} sealed`);
      if (size.width === 390 || size.width === 1366) {
        await page.screenshot({ path: `.visual-checks/private-envelope-${name}-sealed.png`, fullPage: false });
      }
      await page.keyboard.press('Enter');
      await page.getByText('Envelope copied. Send the passphrase separately.', { exact: true }).waitFor();
      const clipboard = await page.evaluate(() => navigator.clipboard.readText());
      // The Windows clipboard converts line endings to CRLF.
      check(clipboard.replace(/\r\n/g, '\n') === envelope, 'Clipboard did not receive the envelope.');
      const [download] = await Promise.all([
        page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: false }).click(),
      ]);
      check(download.suggestedFilename() === 'private-message.pme.json', 'Wrong envelope download name.');
      const stream = await download.createReadStream();
      check(!!stream, 'No envelope download stream.');
      const chunks: Uint8Array[] = [];
      if (stream) for await (const chunk of stream) chunks.push(chunk as Uint8Array);
      check(Buffer.concat(chunks).toString('utf8') === envelope, 'Download contents do not match the envelope.');
      await page.getByRole('button', { name: 'Open to check', exact: false }).click();
      await focused(page, '#envelope-input', `${name} open to check`);
      await page.getByLabel('Passphrase', { exact: true }).fill('an incorrect passphrase');
      await page.getByRole('button', { name: 'Open envelope', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Could not open' }).waitFor();
      await bounds(page, `${name} wrong passphrase`);
      await page.getByLabel('Import envelope file').setInputFiles({ name: 'note.pme.json', mimeType: 'application/json', buffer: Buffer.from(envelope) });
      await page.getByText('Envelope imported.', { exact: false }).waitFor();
      await focused(page, '#envelope-passphrase', `${name} imported envelope`);
      await page.getByLabel('Passphrase', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Open envelope', exact: true }).click();
      await page.getByRole('heading', { name: 'Opened message', exact: true }).waitFor();
      await focused(page, '#envelope-result-heading', `${name} opened result`);
      check(await page.getByLabel('Opened message · unencrypted text').inputValue() === message, 'Opened text changed.');
      await bounds(page, `${name} opened`);
      if (size.width === 390 || size.width === 1366) await page.screenshot({ path: `.visual-checks/private-envelope-${name}-opened.png`, fullPage: false });
      await page.getByRole('button', { name: 'Copy message', exact: true }).click();
      await page.getByText('Message copied to your clipboard.', { exact: true }).waitFor();
      const copiedMessage = await page.evaluate(() => navigator.clipboard.readText());
      check(copiedMessage.replace(/\r\n/g, '\n') === message, 'Clipboard did not receive the exact opened message.');
      const [plaintextDownload] = await Promise.all([
        page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: false }).click(),
      ]);
      check(plaintextDownload.suggestedFilename() === 'opened-message.txt', 'Wrong plaintext download name.');
      const plaintextStream = await plaintextDownload.createReadStream();
      check(!!plaintextStream, 'No plaintext download stream.');
      const plaintextChunks: Uint8Array[] = [];
      if (plaintextStream) for await (const chunk of plaintextStream) plaintextChunks.push(chunk as Uint8Array);
      check(Buffer.concat(plaintextChunks).toString('utf8') === message, 'Plaintext download contents changed.');
      await page.getByRole('button', { name: 'Clear desk' }).click();
      await focused(page, '#envelope-input', `${name} clear result`);
      check(await page.locator('#envelope-result').count() === 0, 'Clear desk retained the opened result.');
      await page.getByLabel('Encrypted envelope', { exact: false }).fill(envelope);
      await page.getByLabel('Passphrase', { exact: true }).fill(password);
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: 'Opened message', exact: true }).waitFor();
      await focused(page, '#envelope-result-heading', `${name} second opened result`);
      await page.getByRole('button', { name: 'Open another envelope', exact: false }).click();
      await focused(page, '#envelope-input', `${name} open another`);
      check(await page.locator('#envelope-result').count() === 0, 'Open another retained the result.');
      await page.getByRole('button', { name: 'Clear desk' }).click();
      await focused(page, '#envelope-input', `${name} clear desk`);
      check(await page.locator('#envelope-result').count() === 0, 'Clear desk kept plaintext result.');
      check(await page.getByLabel('Passphrase', { exact: true }).inputValue() === '', 'Clear desk kept the passphrase.');
      check(page.url() === url, 'Private input changed the URL.');
      check(await page.evaluate(() => localStorage.length + sessionStorage.length) === 0, 'The experiment saved browser state.');
      check(requests.length === loadedRequests, 'Using the tool made a network request.');
      await bounds(page, `${name} cleared`);
      if (size.width === 1366) {
        // Keep native encryption, but hold its completion to exercise privacy-sensitive cleanup.
        await page.getByLabel('Encrypted envelope', { exact: false }).fill(envelope);
        await page.getByLabel('Passphrase', { exact: true }).fill(password);
        // A source string keeps tsx's function-name helpers out of the browser realm.
        await page.evaluate(`(() => {
          const original = crypto.subtle.decrypt.bind(crypto.subtle);
          let release = () => {};
          let entered = () => {};
          const gate = new Promise((resolve) => { release = resolve; });
          const started = new Promise((resolve) => { entered = resolve; });
          let pending;
          crypto.subtle.decrypt = (...args) => {
            entered();
            pending = gate.then(() => original(...args));
            return pending;
          };
          window.envelopeCrypto = {
            started,
            finish: async () => {
              release();
              await pending;
              crypto.subtle.decrypt = original;
              await new Promise((resolve) => requestAnimationFrame(() => resolve()));
            },
          };
        })()`);
        await page.getByRole('button', { name: 'Open envelope', exact: true }).click();
        await page.evaluate(() => (window as unknown as { envelopeCrypto: { started: Promise<void> } }).envelopeCrypto.started);
        await page.getByRole('button', { name: 'Clear desk' }).click();
        await page.evaluate(() => (window as unknown as { envelopeCrypto: { finish: () => Promise<void> } }).envelopeCrypto.finish());
        check(await page.locator('#envelope-result').count() === 0, 'A stale decryption exposed a message after clearing the desk.');
        await focused(page, '#envelope-input', 'clear during decryption');
        console.log('Clear during native asynchronous decryption discards the obsolete plaintext.');
      }
    } finally {
      await context.close();
    }
  }
  check(errors.length === 0, errors.join('\n'));
  console.log('Production seal, copy, download, import, failed open, successful open, clear, privacy and viewport checks passed.');
} finally {
  try { await browser?.close(); }
  finally {
    if (server) {
      if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
      await new Promise<void>((resolve, reject) => server?.httpServer.close((error) => error ? reject(error) : resolve()));
    }
  }
}
