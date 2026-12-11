import type { Action } from './core.ts';

/** Reproducible input recordings, in production 120 Hz simulation ticks. */
export const routes: readonly (readonly [number, Action])[][] = [
  [[0, 'right'], [84, 'jump'], [249, 'jump'], [362, 'jump'], [483, 'reverse']],
  [[0, 'right'], [67, 'jump'], [166, 'right-up'], [189, 'jump'], [189, 'right'], [204, 'reverse'], [324, 'jump'], [430, 'jump'], [532, 'reverse']],
  [[0, 'right'], [65, 'jump'], [151, 'reverse'], [182, 'jump'], [271, 'reverse'], [301, 'jump'], [403, 'jump'], [481, 'reverse'], [515, 'jump'], [579, 'reverse']],
];
