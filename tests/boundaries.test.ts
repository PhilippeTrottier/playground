import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { checkReference, validateBoundaries } from '../scripts/boundaries.ts';
import { cleanFixture, fixture, writeExperiment } from './helpers.ts';

let root: string | undefined;
afterEach(async () => { if (root) await cleanFixture(root); root = undefined; });

describe('experiment isolation', () => {
  it('rejects cross-experiment paths and shell imports, permits shared helpers', () => {
    const base = path.resolve('virtual-root');
    const importer = path.join(base, 'experiments/alpha/entry.tsx');
    expect(checkReference(base, importer, '../beta/core')).toMatch(/own files/);
    expect(checkReference(base, importer, '../../src/gallery/Gallery')).toMatch(/own files/);
    expect(checkReference(base, importer, '../../src/shared/storage')).toBeUndefined();
    expect(checkReference(base, importer, './core')).toBeUndefined();
    expect(checkReference(base, path.join(base, 'src/gallery/entry.tsx'), '../../experiments/alpha/App')).toMatch(/never experiments/);
  });
  it.each([
    "export { App } from '../beta/App';",
    "void import('../beta/App');",
    "new URL('../beta/assets/image.png', import.meta.url);",
    "const name = './App'; void import(name);",
    "import.meta.glob('../*/App.tsx');",
  ])('catches hidden coupling: %s', async (source) => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    await writeFile(path.join(root, 'experiments/alpha/entry.tsx'), source);
    await expect(validateBoundaries(root)).rejects.toThrow();
  });
  it('rejects global CSS and CSS references into another experiment', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    await writeFile(path.join(root, 'experiments/alpha/styles.module.css'), "body { color:red; } .title { background: url('../../beta/assets/image.png'); }");
    await expect(validateBoundaries(root)).rejects.toThrow(/global document/);
  });
  it('accepts a self-contained experiment', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    await expect(validateBoundaries(root)).resolves.toBeUndefined();
  });
  it('rejects bare element styles that would leak into navigation', async () => {
    root = await fixture();
    await writeExperiment(root, 'alpha');
    await writeFile(path.join(root, 'experiments/alpha/styles.module.css'), 'a { margin: 10rem; }');
    await expect(validateBoundaries(root)).rejects.toThrow(/Anchor CSS selectors/);
  });
});
