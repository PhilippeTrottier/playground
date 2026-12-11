import { describe, expect, it } from 'vitest';
import { act, createGame } from './core.ts';
import { actionCues } from './audio.ts';
import { actionPose } from './motion.ts';

describe('Mosslight action presentation', () => {
  it('travels into contact, returns, then retaliates; a finishing blow never retaliates', () => {
    expect(actionPose(0, 'strike', true, false).strike).toBe(0);
    expect(actionPose(.17, 'strike', true, false).strike).toBeCloseTo(1);
    expect(actionPose(.17, 'strike', true, false).reply).toBe(0);
    expect(actionPose(.46, 'strike', true, false).strike).toBe(0);
    expect(actionPose(.46, 'strike', true, false).reply).toBeCloseTo(1);
    expect(actionPose(.46, 'strike', true, true).reply).toBe(0);
    expect(actionPose(.7, 'strike', true, true).fall).toBe(1);
    expect(actionPose(.7, 'strike', true, false).reply).toBe(0);
  });
  it('keeps a thrown jar visible at intermediate positions and clears it after impact', () => {
    expect(actionPose(0, 'bomb', false, false).jar).toBe(0);
    expect(actionPose(.125, 'bomb', false, false).jar).toBe(.5);
    expect(actionPose(.24, 'bomb', false, false).impact).toBeGreaterThan(0);
    expect(actionPose(.26, 'bomb', false, false).jar).toBeNull();
    expect(actionPose(1, 'bomb', false, false).impact).toBe(0);
  });
  it('sounds the action and its actual consequences even when an outcome replaces the event', () => {
    const ready = createGame(731);
    const combat = act(ready, { type: 'start' });
    expect(actionCues(ready, combat, { type: 'start' })).toEqual(['enter']);
    const hit = act(combat, { type: 'strike' });
    expect(actionCues(combat, hit, { type: 'strike' })).toEqual(['strike', 'hurt']);
    const guarded = act(combat, { type: 'guard' });
    expect(actionCues(combat, guarded, { type: 'guard' })).toEqual(['guard']);
    const last = { ...combat, room: 6, enemy: { ...combat.enemy!, health: 1 } };
    expect(actionCues(last, act(last, { type: 'strike' }), { type: 'strike' })).toEqual(['strike', 'win']);
    const bomb = { ...combat, pack: [...combat.pack, { id: 4, kind: 'bomb' as const, x: 3, y: 1, rotated: false }], enemy: { ...combat.enemy!, health: 5 } };
    expect(actionCues(bomb, act(bomb, { type: 'use', kind: 'bomb' }), { type: 'use', kind: 'bomb' })).toEqual(['bomb', 'clear']);
    expect(actionCues(ready, ready, { type: 'strike' })).toEqual(['reject']);
  });
});
