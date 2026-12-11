import { describe, expect, it } from 'vitest';
import { levels } from './levels.ts';
import { createSession, readLocation, reduceSession } from './session.ts';
import type { Session } from './session.ts';

function complete(session: Session): Session {
  for (const [key, target] of Object.entries(session.game.level.solution)) {
    while (session.game.settings[Number(key)] !== target) session = reduceSession(session, { type: 'game', action: { type: 'turn', cell: Number(key) } });
  }
  session = reduceSession(session, { type: 'game', action: { type: 'start' } });
  while (session.game.status === 'running') session = reduceSession(session, { type: 'game', action: { type: 'tick' } });
  expect(session.game.status).toBe('won');
  return session;
}

describe('Cargo line visit and replay', () => {
  it('completes the six lessons and a series of generated contracts without losing visit progress', () => {
    let session = createSession();
    for (let index = 0; index < levels.length; index++) {
      session = complete(reduceSession(session, { type: 'choose', index }));
      expect(session.solved).toHaveLength(index + 1);
    }
    for (const seed of [1, 2, 3, 4]) session = complete(reduceSession(session, { type: 'contract', seed }));
    expect(session.contractsCleared).toEqual([1, 2, 3, 4]);
    session = complete(reduceSession(session, { type: 'contract', seed: 1 }));
    expect(session.contractsCleared).toHaveLength(4);
    expect(session.solved).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('revises a failed dispatch and resets traffic, phases and events on edit', () => {
    let session = reduceSession(createSession(), { type: 'game', action: { type: 'start' } });
    while (session.game.status === 'running') session = reduceSession(session, { type: 'game', action: { type: 'tick' } });
    expect(session.game.status).toBe('jammed');
    expect(session.sounds).toContain('jam');
    session = reduceSession(session, { type: 'game', action: { type: 'revise' } });
    expect(session.game.status).toBe('ready');
    expect(session.game.transports).toEqual([]);
    session = reduceSession(session, { type: 'game', action: { type: 'step' } });
    expect(session.lastAction).toBe('step');
    expect(session.sounds).toContain('load');
    session = reduceSession(session, { type: 'game', action: { type: 'turn', cell: 23 } });
    expect(session.game.beat).toBe(0);
    expect(session.game.visits).toEqual({});
    expect(session.game.transports).toEqual([]);
    expect(session.sounds).toEqual(['turn']);
  });

  it('restores validated seed/lesson URLs and handles back/forward without resetting the same dispatch', () => {
    expect(readLocation('?contract=4294967295')).toEqual({ index: -1, seed: 4294967295 });
    for (const invalid of ['-1', '1.5', 'NaN', '4294967296', '1e2', '']) expect(readLocation(`?contract=${invalid}`).seed).toBeNull();
    let session = createSession('?contract=6');
    expect(session.contractSeed).toBe(6);
    session = reduceSession(session, { type: 'game', action: { type: 'step' } });
    expect(reduceSession(session, { type: 'location', query: '?contract=6' })).toBe(session);
    session = reduceSession(session, { type: 'location', query: '?lesson=3' });
    expect(session.levelIndex).toBe(2);
    expect(session.contractSeed).toBeNull();
    session = reduceSession(session, { type: 'location', query: '?contract=6' });
    expect(session.game.beat).toBe(0);
    expect(session.contractSeed).toBe(6);
  });

  it('ignores invalid choices and retains progress when resetting arrows', () => {
    const session = complete(createSession());
    for (const index of [-1, 99]) expect(reduceSession(session, { type: 'choose', index })).toBe(session);
    for (const seed of [-1, NaN, 1.5, 0x100000000]) expect(reduceSession(session, { type: 'contract', seed })).toBe(session);
    const reset = reduceSession(session, { type: 'game', action: { type: 'reset' } });
    expect(reset.solved).toEqual([0]);
    expect(reset.game.status).toBe('ready');
    expect(reset.revision).toBe(session.revision + 1);
  });
});
