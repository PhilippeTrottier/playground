import { afterEach, describe, expect, it, vi } from 'vitest';
import { patchQuery, updateQuery } from '../src/shared/query-state.ts';
import { removeExperimentStorage, storageKey } from '../src/shared/storage.ts';

afterEach(() => vi.unstubAllGlobals());

describe('URL state', () => {
  it('preserves unrelated parameters and fragments while removing defaults', () => {
    const original = new URL('https://example.com/?tag=art&seed=12#scene');
    const next = patchQuery(original, { tag: null, mode: 'light & dark' });
    expect(next.searchParams.get('tag')).toBeNull();
    expect(next.searchParams.get('seed')).toBe('12');
    expect(next.searchParams.get('mode')).toBe('light & dark');
    expect(next.hash).toBe('#scene');
    expect(original.searchParams.get('tag')).toBe('art');
  });
  it('uses replacement for edits, pushes deliberate changes, and skips duplicates', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { location: { href: 'https://example.com/?tag=art' }, history: { pushState, replaceState }, dispatchEvent });
    updateQuery({ tag: 'art' });
    expect(dispatchEvent).not.toHaveBeenCalled();
    updateQuery({ tag: 'games' });
    expect(replaceState).toHaveBeenCalledOnce();
    updateQuery({ tag: null }, 'push');
    expect(pushState).toHaveBeenCalledOnce();
    expect(dispatchEvent).toHaveBeenCalledTimes(2);
  });
});

describe('storage isolation', () => {
  it('removes only the exact experiment namespace', () => {
    const values = new Map([['playground:alpha:save', 'a'], ['playground:alpha:settings', 'b'], ['playground:alpha-two:save', 'c'], ['unrelated', 'd']]);
    const storage: Storage = {
      get length() { return values.size; },
      key: (index) => [...values.keys()][index] ?? null,
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => { values.set(key, value); },
      removeItem: (key) => { values.delete(key); },
      clear: () => values.clear(),
    };
    removeExperimentStorage(storage, 'alpha');
    expect([...values.keys()]).toEqual(['playground:alpha-two:save', 'unrelated']);
    expect(() => storageKey('../alpha', 'save')).toThrow();
  });
});
