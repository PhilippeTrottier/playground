import { expect, it } from 'vitest';
import { act, createGame, neighbors } from './core.ts';
import { actionFeedback, inspectNumber, nextCell, resizedOffset } from './feedback.ts';

it('keeps the inspected part of a large field through rotations and expansion', () => {
  // Mountain's bottom-right opening, then a manual pan back to the top.
  expect(resizedOffset(112, 112, 187)).toBe(187);
  expect(resizedOffset(0, 187, 112, 500)).toBe(0);
  expect(resizedOffset(155, 620, 512)).toBe(128);
  // If the whole axis used to fit, follow the selected cell within the new limits.
  expect(resizedOffset(0, 0, 170, 125)).toBe(125);
  expect(resizedOffset(0, 0, 170, 350)).toBe(170);
  expect(resizedOffset(0, 0, 170, -100)).toBe(0);
  expect(resizedOffset(128, 512, 0)).toBe(0);
});

it('keeps directional focus in the same row or column at every edge', () => {
  expect(nextCell(8, 'ArrowRight', 9, 9)).toBe(8);
  expect(nextCell(9, 'ArrowLeft', 9, 9)).toBe(9);
  expect(nextCell(4, 'ArrowUp', 9, 9)).toBe(4);
  expect(nextCell(76, 'ArrowDown', 9, 9)).toBe(76);
  expect(nextCell(40, 'Home', 9, 9)).toBe(36);
  expect(nextCell(40, 'End', 9, 9)).toBe(44);
  expect(nextCell(40, 'ArrowDown', 9, 9)).toBe(49);
  expect(nextCell(40, 'Enter', 9, 9)).toBeNull();
});

it('uses one opening cue for a flood and distinct flag, removal, and rejected-action feedback', () => {
  const ready = createGame('meadow', 42);
  const opening = { type: 'reveal', index: 40 } as const;
  const game = act(ready, opening);
  const flood = actionFeedback(ready, game, opening);
  expect(flood.cue).toBe('open');
  expect(flood.cells.length).toBeGreaterThan(1);
  const index = game.cells.findIndex((cell) => !cell.revealed);
  const flag = { type: 'flag', index } as const;
  const flagged = act(game, flag);
  expect(actionFeedback(game, flagged, flag).cue).toBe('flag');
  expect(actionFeedback(flagged, act(flagged, flag), flag).cue).toBe('unflag');
  expect(actionFeedback(flagged, act(flagged, { type: 'reveal', index }), { type: 'reveal', index }).cue).toBe('reject');
});

it('prioritizes loss and win over the last reveal and ignores exhausted chords', () => {
  let game = act(createGame('meadow', 42), { type: 'reveal', index: 40 });
  const mine = game.cells.findIndex((cell) => cell.mine);
  const action = { type: 'reveal', index: mine } as const;
  expect(actionFeedback(game, act(game, action), action).cue).toBe('loss');
  for (let index = 0; index < game.cells.length; index++) {
    if (game.cells[index]?.mine) continue;
    const action = { type: 'reveal', index } as const;
    const next = act(game, action);
    if (next.status === 'won') expect(actionFeedback(game, next, action).cue).toBe('win');
    game = next;
    if (game.status === 'won') break;
  }
  expect(game.status).toBe('won');

  let active = act(createGame('hillside', 99), { type: 'reveal', index: 136 });
  const target = active.cells.findIndex((cell, index) => cell.revealed && cell.adjacent > 0 &&
    neighbors(index, active.width, active.height).some((other) => !active.cells[other]?.revealed && !active.cells[other]?.mine));
  for (const index of neighbors(target, active.width, active.height))
    if (active.cells[index]?.mine) active = act(active, { type: 'flag', index });
  active = act(active, { type: 'chord', index: target });
  expect(act(active, { type: 'chord', index: target })).toBe(active);
});

it('previews only visible neighbors, including diagonal flags, without wrapping a row', () => {
  const visible = [1, 'covered', 'covered', 'flag', 0, 'covered'] as const;
  expect(inspectNumber([...visible], 3, 0)).toEqual({
    flags: [3], covered: [1], message: 'Opens 1 · Check your flags first.',
  });
  expect(inspectNumber([...visible], 3, 4)).toBeNull();
  expect(inspectNumber([...visible], 3, 1)).toBeNull();
  expect(inspectNumber([2, 'covered', 0, 'flag'], 2, 0)).toEqual({
    flags: [3], covered: [1], message: 'Nearby flags 1/2 · 1 covered',
  });
  expect(inspectNumber([1, 'flag'], 2, 0)?.message).toBe('No covered neighbors remain.');
});
