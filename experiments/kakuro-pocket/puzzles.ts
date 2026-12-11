import { makePuzzle } from './core.ts';

export const puzzles = [
  makePuzzle('Small beginnings', 'Warm-up', [
    [1, 2],
    [3, 1],
  ]),
  makePuzzle('Nine little squares', 'Gentle', [
    [6, 2, 7],
    [2, 1, 4],
    [5, 4, 9],
  ]),
  makePuzzle('The reading corner', 'Steady', [
    [3, 6, 1, 7],
    [2, 8, 5, 9],
    [1, 2, 0, 0],
    [6, 9, 0, 0],
  ]),
  makePuzzle('Stepping stones', 'Steady', [
    [1, 4, 0, 0, 0],
    [6, 2, 9, 4, 0],
    [0, 1, 7, 3, 6],
    [0, 0, 0, 5, 9],
  ]),
  makePuzzle('An hourglass', 'Tricky', [
    [7, 3, 0, 0],
    [1, 4, 8, 9],
    [2, 1, 5, 6],
    [0, 0, 6, 8],
  ]),
  makePuzzle('The woven page', 'Tricky', [
    [8, 9, 6, 0, 0],
    [1, 6, 4, 2, 3],
    [0, 0, 2, 1, 4],
    [8, 5, 1, 3, 9],
    [9, 7, 3, 0, 0],
  ]),
];
