import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { generate } from '../scripts/generator.ts';
import { discoverExperiments } from '../scripts/catalog.ts';
import { cleanFixture, fixture, writeExperiment } from './helpers.ts';

let root: string | undefined;
afterEach(async () => { if (root) await cleanFixture(root); root = undefined; });

describe('static page generation', () => {
  it('renders crawlable links, dates, per-page metadata, and safe collapsed instructions', async () => {
    root = await fixture();
    await writeExperiment(root, 'older', '2026-10-01');
    await writeExperiment(root, 'newer');
    await generate(root, 'https://example.com');
    const gallery = await readFile(path.join(root, '.generated/index.html'), 'utf8');
    expect(gallery.indexOf('href="/experiments/newer/"')).toBeLessThan(gallery.indexOf('href="/experiments/older/"'));
    const page = await readFile(path.join(root, '.generated/experiments/newer/index.html'), 'utf8');
    expect(page).toContain('rel="canonical" href="https://example.com/experiments/newer/"');
    expect(page).toContain('<h1 class="pg-experiment-title" id="experiment-title">Title newer</h1>');
    expect(page).toContain('<main id="main" aria-labelledby="experiment-title">');
    expect(page.match(/<h1\b/g)).toHaveLength(1);
    expect(gallery).not.toContain('id="experiment-title"');
    expect(page).toContain('How to use newer');
    expect(page).toContain('<details class=');
    expect(page).not.toMatch(/<details[^>]*\bopen\b/);
    expect(page).not.toContain("alert('bad')");
    expect(page).toContain('property="og:image"');
    expect(await readFile(path.join(root, '.generated/public/sitemap.xml'), 'utf8')).toContain('https://example.com/experiments/newer/');
  });
  it('orders gallery titles alphabetically regardless of added date', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha', '2026-10-01');
    await writeExperiment(root, 'zulu');
    await generate(root);
    const gallery = await readFile(path.join(root, '.generated/index.html'), 'utf8');
    expect(gallery.indexOf('href="/experiments/alpha/"')).toBeLessThan(gallery.indexOf('href="/experiments/zulu/"'));
    expect(gallery).toContain('A–Z by title');
    expect(gallery.match(/<h1\b/g)).toHaveLength(1);
  });
  it('removes stale generated pages and production SEO when configuration changes', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    await writeExperiment(root, 'beta');
    await generate(root, 'https://example.com');
    await rm(path.join(root, 'experiments/alpha'), { recursive: true });
    await generate(root);
    await expect(readFile(path.join(root, '.generated/experiments/alpha/index.html'))).rejects.toThrow();
    expect(await readFile(path.join(root, '.generated/experiments/beta/index.html'), 'utf8')).toContain('Title beta');
    expect(await readFile(path.join(root, '.generated/index.html'), 'utf8')).toContain('noindex, nofollow');
    await expect(readFile(path.join(root, '.generated/public/sitemap.xml'))).rejects.toThrow();
  });
  it('rejects incomplete folders and mismatched IDs', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    const file = path.join(root, 'experiments/alpha/meta.json');
    const content = await readFile(file, 'utf8');
    await writeFile(file, content.replace('"slug":"alpha"', '"slug":"beta"'));
    await expect(discoverExperiments(root)).rejects.toThrow(/Folder name/);
  });
});
