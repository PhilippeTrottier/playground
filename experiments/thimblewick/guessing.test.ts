import { expect, it } from 'vitest';
import { change, inspect } from './core.ts';
import type { Quilt } from './core.ts';
import { boardAt, total } from './journey.ts';

// Both players try without replacement and backtrack. Only one counts spaces
// before trying. Neither looks at a solution. The budget is solely for comparison.
function attempt(b: Quilt, seed: number, countSpaces: boolean, oldWarning: boolean) {
  let budget = b.size * b.count * 3;
  function play(state: string): boolean {
    const view = inspect(b, state);
    if (view.won) return true;
    if (view.problem) return false;
    const open = b.cells.filter(i => state[i] === '.' && !view.block.has(i));
    if (!open.length) return false;
    let choices = open.filter(i => Math.floor(i / b.size) === Math.floor(open[0]! / b.size));
    let margin = Infinity;
    if (oldWarning || countSpaces) {
      for (const group of b.groups) {
        const left = group.need - group.cells.filter(i => state[i] === 'o').length;
        if (!left) continue;
        const cells = group.cells.filter(i => state[i] === '.' && !view.block.has(i));
        const room = cells.length - left;
        if (oldWarning && room < 0) return false;
        if (countSpaces && room < margin) {
          margin = room;
          choices = cells;
        }
      }
    }
    while (choices.length && budget-- > 0) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const cell = choices.splice(Math.floor(seed * choices.length / 4294967296), 1);
      if (play(change(state, cell, 'o'))) return true;
    }
    return false;
  }
  return play(b.start);
}

it('makes probing for shortage warnings ineffective while rewarding counting', () => {
  const boards = Array.from({ length: total }, (_, i) => boardAt(i));
  function clears(countSpaces: boolean, oldWarning: boolean) {
    let wins = 0;
    for (const [i, b] of boards.entries()) {
      for (let n = 1; n <= 4; n++) {
        if (attempt(b, n * 4234919 + i * 1249, countSpaces, oldWarning)) wins++;
      }
    }
    return wins;
  }
  const blind = clears(false, false);
  const counting = clears(true, false);
  expect(blind * 5).toBeLessThan(clears(false, true));
  expect(counting).toBeGreaterThan(clears(true, true) * .9);
  expect(counting).toBeGreaterThan(boards.length * 2);
});
