import { cp, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { build } from 'vite';
import { playgroundConfig } from '../scripts/vite.ts';
import { cleanFixture, fixture, repository } from './helpers.ts';

let root: string | undefined;
afterEach(async () => { if (root) await cleanFixture(root); root = undefined; });

it('keeps the real collection lazy and independently removable, with per-page SEO', async () => {
  root = await fixture();
  await cp(path.join(repository, 'experiments'), path.join(root, 'experiments'), { recursive: true });
  const config = await playgroundConfig(root, 'https://example.com');
  await build({ ...config, configFile: false, logLevel: 'silent' });
  const dist = path.join(root, 'dist');
  interface Chunk { file: string; imports?: string[]; dynamicImports?: string[] }
  const manifest = JSON.parse(await readFile(path.join(dist, '.vite/manifest.json'), 'utf8')) as Record<string, Chunk>;
  async function graph(key: string, seen = new Set<string>()): Promise<string> {
    if (seen.has(key)) return '';
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing entry ${key}`);
    return await readFile(path.join(dist, chunk.file), 'utf8') + (await Promise.all([...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])].map((entry) => graph(entry, seen)))).join('');
  }
  const signatures = {
    'text-diff': 'Comparison cancelled.',
    'liquid-light': 'uniform vec2 u_resolution',
    minesweeper: 'Your first move is always a clear opening.',
  };
  expect(await readFile(path.join(dist, 'licenses.md'), 'utf8')).toContain('MIT License');
  expect(await readFile(path.join(dist, 'experiments/text-diff/index.html'), 'utf8')).toContain('Redistribution and use');
  const gallery = await graph('index.html');
  for (const [slug, signature] of Object.entries(signatures)) {
    expect(gallery).not.toContain(signature);
    const code = await graph(`experiments/${slug}/index.html`);
    expect(code).toContain(signature);
    for (const [other, forbidden] of Object.entries(signatures)) if (other !== slug) expect(code).not.toContain(forbidden);
    const html = await readFile(path.join(dist, 'experiments', slug, 'index.html'), 'utf8');
    expect(html).toContain(`rel="canonical" href="https://example.com/experiments/${slug}/"`);
    expect(html).toContain('property="og:image"');
    expect(html).toContain('<details');
    expect(html).not.toContain('noindex');
  }
  expect(await graph('experiments/text-diff/index.html')).not.toContain('maxEditLength');
  expect((await readdir(path.join(dist, 'assets'))).some((name) => name.startsWith('compare.worker-'))).toBe(true);

  // Remove each actual experiment in a disposable copy, then build the survivors.
  for (const slug of Object.keys(signatures)) {
    const directory = path.join(root, 'experiments', slug);
    await rm(directory, { recursive: true });
    await build({ ...await playgroundConfig(root, 'https://example.com'), configFile: false, logLevel: 'silent' });
    await expect(readFile(path.join(dist, 'experiments', slug, 'index.html'))).rejects.toThrow();
    for (const remaining of Object.keys(signatures).filter((item) => item !== slug)) {
      expect(await readFile(path.join(dist, 'experiments', remaining, 'index.html'), 'utf8')).toContain('<details');
    }
    await cp(path.join(repository, 'experiments', slug), directory, { recursive: true });
  }
}, 30_000);
