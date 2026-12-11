import { describe, expect, it } from 'vitest';
import { levels } from './levels.ts';
import { createSession, reduceSession } from './session.ts';
import type { Session } from './session.ts';

function hints(session: Session): Session {
  const junctions = Object.keys(session.game.level.solution).length;
  for (let index = 0; index < junctions; index++) session = reduceSession(session, { type: 'hint' });
  return session;
}

function complete(session: Session): Session {
  session = hints(session);
  session = reduceSession(session, { type: 'game', action: { type: 'start' } });
  for (let beat = 0; beat < session.game.level.maxBeats && session.game.status === 'running'; beat++) {
    session = reduceSession(session, { type: 'game', action: { type: 'tick' } });
  }
  expect(session.game.status).toBe('won');
  return session;
}

describe('Cargo line session controls', () => {
  it('completes the finite six-shift campaign and retains completed shifts on replay', () => {
    let session = createSession();
    for (let index = 0; index < levels.length; index++) {
      session = reduceSession(session, { type: 'choose', index });
      session = complete(session);
      expect(session.solved).toHaveLength(index + 1);
    }
    const replay = complete(reduceSession(session, { type: 'choose', index: 0 }));
    expect(replay.solved).toEqual([0, 1, 2, 3, 4, 5]);
    expect(replay.levelIndex).toBe(0);
  });

  it('reveals one junction per hint without dispatching or claiming a win', () => {
    const start = createSession();
    const hinted = reduceSession(start, { type: 'hint' });
    expect(Object.keys(hinted.game.settings).filter((cell) => hinted.game.settings[Number(cell)] !== start.game.settings[Number(cell)])).toHaveLength(1);
    expect(hinted.notice).toContain('Hint:');
    expect(hinted.highlight).not.toBeNull();
    expect(hinted.game.status).toBe('ready');
    expect(hinted.solved).toEqual([]);
    const aligned = hints(hinted);
    expect(aligned.game.settings).toEqual(start.game.level.solution);
    expect(aligned.notice).toContain('clear route');
    const running = reduceSession(aligned, { type: 'game', action: { type: 'start' } });
    expect(running.notice).toBe('');
    expect(running.highlight).toBeNull();
    expect(reduceSession(running, { type: 'hint' })).toBe(running);
  });

  it('starts a fresh dispatch when a failed or paused route is edited', () => {
    let session = reduceSession(createSession(), { type: 'game', action: { type: 'start' } });
    while (session.game.status === 'running') session = reduceSession(session, { type: 'game', action: { type: 'tick' } });
    expect(session.game.status).toBe('jammed');
    const hinted = reduceSession(session, { type: 'hint' });
    expect(hinted.game.status).toBe('ready');
    expect(hinted.game.fault).toEqual([]);
    expect(hinted.game.parcels).toEqual([]);
    const paused = reduceSession(hinted, { type: 'game', action: { type: 'step' } });
    const cell = Number(Object.keys(paused.game.settings)[0]);
    const edited = reduceSession(paused, { type: 'game', action: { type: 'turn', cell } });
    expect(edited.game.beat).toBe(0);
    expect(edited.highlight).toBe(cell);
    expect(edited.notice).toBe('');
  });

  it('ignores invalid shifts and keeps progress when reset', () => {
    const session = complete(createSession());
    expect(reduceSession(session, { type: 'choose', index: -1 })).toBe(session);
    expect(reduceSession(session, { type: 'choose', index: 99 })).toBe(session);
    const reset = reduceSession(session, { type: 'game', action: { type: 'reset' } });
    expect(reset.solved).toEqual([0]);
    expect(reset.game.status).toBe('ready');
    expect(reset.revision).toBe(session.revision + 1);
  });
});
