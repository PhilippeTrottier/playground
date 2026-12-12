import { change, inspect } from './core.ts';
import type { Group, Quilt } from './core.ts';

export interface Step {
  rule: 'place' | 'space' | 'lock' | 'test';
  group: Group;
  mark: 'o' | 'x';
  targets: number[];
  why: string;
}

// List ways to finish one seam, line or clue without cats touching.
function arrangements(board: Quilt, open: number[], left: number) {
  const ways: number[][] = [];
  function add(from: number, picked: number[]) {
    if (picked.length === left) {
      ways.push(picked);
      return;
    }
    for (let n = from; n < open.length; n++) {
      const cell = open[n]!;
      if (picked.every(i => !board.around[i]!.includes(cell))) add(n + 1, [...picked, cell]);
    }
  }
  add(0, []);
  return ways;
}

interface Choice { group: Group; left: number; ways: number[][] }

export function deduce(board: Quilt, state: string, probe = false): Step | 'done' | 'stuck' | 'error' {
  const { won, problem, block } = inspect(board, state);
  if (won) return 'done';
  if (problem) return 'error';
  const free = board.cells.filter(i => state[i] === '.' && !block.has(i));
  const choices: Choice[] = [];
  for (const group of board.groups) {
    const left = group.need - group.cells.filter(i => state[i] === 'o').length;
    if (!left) continue;
    const open = group.cells.filter(i => state[i] === '.' && !block.has(i));
    const ways = arrangements(board, open, left);
    if (!ways.length) return 'error';
    const forced = ways[0]!.filter(i => ways.every(w => w.includes(i)));
    if (forced.length) return { rule: 'place', mark: 'o', targets: forced, group,
      why: group.name + ' needs ' + left + ' more. Every fit uses the highlighted ' +
        (forced.length === 1 ? 'square.' : 'squares.') };
    choices.push({ group, left, ways });
  }
  choices.sort((a, b) => a.ways.length - b.ways.length);
  for (const { group, ways } of choices) {
    const targets = free.filter(i => ways.every(w => !w.includes(i) && w.some(j => board.around[i]!.includes(j))));
    if (targets.length) return { rule: 'space', mark: 'x', targets, group,
      why: 'Every fit in ' + group.name + ' touches the highlighted ' + (targets.length === 1 ? 'square.' : 'squares.') };
  }
  for (const { group, ways } of choices) {
    for (const other of new Set(ways[0]!.flatMap(i => board.belongs[i]!))) {
      if (other === group) continue;
      const left = other.need - other.cells.filter(i => state[i] === 'o').length;
      if (!left || !ways.every(w => w.filter(i => other.cells.includes(i)).length >= left)) continue;
      const targets = other.cells.filter(i => free.includes(i) && !ways.some(w => w.includes(i)));
      if (targets.length) return { rule: 'lock', mark: 'x', targets, group,
        why: 'Every fit in ' + group.name + ' fills ' + other.name + '. Cross out the rest.' };
    }
  }
  if (probe) {
    const checked = new Set<number>();
    for (const { group, ways } of choices) {
      for (const i of ways.flat()) {
        if (checked.has(i)) continue;
        checked.add(i);
        for (const mark of ['o', 'x'] as const) {
          const trial = solve(board, change(state, [i], mark), false);
          if (trial.result === 'error') return { rule: 'test', targets: [i], mark: mark === 'o' ? 'x' : 'o', group,
            why: (mark === 'o' ? 'A cat' : 'A cross') + ' here leads to a contradiction after ' +
              trial.steps.length + ' deductions.' };
        }
      }
    }
  }
  return 'stuck';
}

export function solve(board: Quilt, state = board.start, probe = true) {
  const steps: Step[] = [];
  for (;;) {
    const next = deduce(board, state, probe);
    if (typeof next === 'string') return { result: next, state, steps };
    steps.push(next);
    state = change(state, next.targets, next.mark);
  }
}
