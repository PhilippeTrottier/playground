import { expect, it } from 'vitest';
import { createFileInput } from './file-input.ts';

function pendingFile() {
  let resolve!: (text: string) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  const deferred = { promise, resolve, reject };
  return { ...deferred, file: { size: 100, text: () => deferred.promise } };
}

it('lets the newest file win even when an earlier read finishes later', async () => {
  const reader = createFileInput();
  const old = pendingFile();
  const next = pendingFile();
  const oldResult = reader.read(old.file);
  const nextResult = reader.read(next.file);
  next.resolve('new');
  expect(await nextResult).toBe('new');
  old.resolve('old');
  expect(await oldResult).toBeNull();
});

it('discards pending content and errors after an edit, reset, or unmount', async () => {
  for (const fail of [false, true]) {
    const reader = createFileInput();
    const pending = pendingFile();
    const result = reader.read(pending.file);
    reader.invalidate();
    if (fail) pending.reject(new Error('obsolete error'));
    else pending.resolve('obsolete text');
    expect(await result).toBeNull();
  }
});

it('keeps editors independent and reports current invalid files', async () => {
  const left = createFileInput();
  const right = createFileInput();
  const pending = pendingFile();
  const result = right.read(pending.file);
  left.invalidate();
  pending.resolve('right');
  expect(await result).toBe('right');
  await expect(left.read({ size: 800_001, text: () => Promise.resolve('') })).rejects.toThrow(
    '800 KB',
  );
  await expect(left.read({ size: 4, text: () => Promise.resolve('a\0b') })).rejects.toThrow(
    'binary',
  );
});
