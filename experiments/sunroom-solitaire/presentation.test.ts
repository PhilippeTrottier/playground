import { describe, expect, it } from 'vitest';
import { cardPose } from './motion.ts';
import { actionSounds } from './audio.ts';
import { act, createGame, legalColumns } from './core.ts';

describe('card-table presentation', () => {
  it('travels through intermediate positions and can retarget without snapping', () => {
    const start = { x: -3, y: .2, z: -2, rotation: Math.PI };
    const end = { x: 1, y: .3, z: 2, rotation: 0 };
    expect(cardPose(start, end, 0)).toEqual(start);
    expect(cardPose(start, end, 1).x).toBe(end.x);
    const samples = [.15, .3, .5, .7, .85].map((t) => cardPose(start, end, t));
    expect(samples.every((pose) => pose.x > start.x && pose.x < end.x && pose.y > .3)).toBe(true);
    expect(samples.map((pose) => pose.x)).toEqual([...samples.map((pose) => pose.x)].sort((a, b) => a - b));
    expect(cardPose(samples[2]!, start, 0)).toEqual(samples[2]);
    expect(cardPose(start, end, .5).x).toBe(-1);
  });

  it('wires every action, rejection, undo and both outcomes to distinct sound events', () => {
    let game = createGame(2);
    const invalid = game.columns.findIndex((_, col) => !legalColumns(game).includes(col));
    expect(actionSounds(game, game, { type: 'play', column: invalid })).toEqual(['reject']);
    const drawn = act(game, { type: 'draw' });
    expect(actionSounds(game, drawn, { type: 'draw' })).toEqual(['draw']);
    expect(actionSounds(drawn, game, { type: 'undo' })).toEqual(['undo']);
    for (let index = 0; index < 52 && game.status === 'playing'; index++) {
      const column = legalColumns(game)[0];
      const action = column === undefined ? { type: 'draw' as const } : { type: 'play' as const, column };
      const next = act(game, action);
      expect(actionSounds(game, next, action)).toEqual(next.status === 'playing' ? [action.type] : [action.type, next.status]);
      game = next;
    }
    expect(game.status).toBe('won');
    let stuck = createGame(2);
    while (stuck.stock.length) stuck = act(stuck, { type: 'draw' });
    while (stuck.status === 'playing') {
      const action = { type: 'play' as const, column: legalColumns(stuck)[0]! };
      const next = act(stuck, action);
      if (next.status === 'stuck') expect(actionSounds(stuck, next, action)).toEqual(['play', 'stuck']);
      stuck = next;
    }
    expect(stuck.status).toBe('stuck');
  });
});
