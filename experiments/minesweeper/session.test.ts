import { expect, it, vi } from 'vitest';
import { sessionSeed } from './session.ts';
import { readSettings, startSession } from './core.ts';

it('generates fresh defaults but preserves valid shared seeds including zero', () => {
  const generate = vi.fn().mockReturnValueOnce(42).mockReturnValueOnce(73);
  expect(sessionSeed('', generate)).toBe(42);
  expect(sessionSeed('', generate)).toBe(73);
  for (const seed of [0, 42, 4_294_967_295]) {
    expect(sessionSeed(`?seed=${seed}`, generate)).toBe(seed);
  }
  expect(generate).toHaveBeenCalledTimes(2);
});

it('replaces invalid seeds and reproduces the same opening after reload', () => {
  for (const seed of ['', '-1', '1.5', 'NaN', '4294967296']) {
    expect(sessionSeed(`?seed=${seed}`, () => 17)).toBe(17);
  }
  const params = new URLSearchParams('?level=hillside&open=40');
  params.set('seed', String(sessionSeed(params.toString(), () => 17)));
  const first = startSession(readSettings(params.toString()));
  const restored = sessionSeed(params.toString(), () => 999);
  expect(restored).toBe(17);
  expect(startSession(readSettings(params.toString()))).toEqual(first);
});
