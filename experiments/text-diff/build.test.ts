import { cp, readFile, readdir, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { build } from 'vite';

let temporary: string | undefined;
afterEach(async () => {
  if (temporary) await rm(temporary, { recursive: true, force: true });
  temporary = undefined;
});

it('bundles comparison into a worker and ships its license', async () => {
  const repository = path.resolve(import.meta.dirname, '../..');
  const base = path.join(repository, '.test-tmp');
  await mkdir(base, { recursive: true });
  temporary = await mkdtemp(path.join(base, 'diff-worker-'));
  await cp(import.meta.dirname, path.join(temporary, 'source'), { recursive: true });
  await writeFile(
    path.join(temporary, 'entry.ts'),
    "import { createComparisonWorker } from './source/worker.ts'; createComparisonWorker().terminate();",
  );
  const dist = path.join(temporary, 'dist');
  await build({
    configFile: false,
    root: temporary,
    logLevel: 'silent',
    build: {
      outDir: dist,
      rolldownOptions: { input: path.join(temporary, 'entry.ts') },
    },
  });
  const assets = await readdir(path.join(dist, 'assets'));
  const worker = assets.find((name) => name.startsWith('compare.worker-'));
  expect(worker).toBeDefined();
  expect(await readFile(path.join(dist, 'assets', worker!), 'utf8')).toContain('maxEditLength');
  for (const asset of assets.filter((name) => name !== worker && name.endsWith('.js'))) {
    expect(await readFile(path.join(dist, 'assets', asset), 'utf8')).not.toContain('maxEditLength');
  }
  expect(await readFile(path.join(import.meta.dirname, 'about.md'), 'utf8')).toContain(
    'Redistribution and use',
  );
});
