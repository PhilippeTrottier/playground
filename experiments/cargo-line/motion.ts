import type { Level, Transport } from './core.ts';

export const BEAT_MS = 560;

/** Percent translations use a one-cell sized carrier, so resizing never invalidates its path. */
export function transportFrames(item: Transport, level: Level, reduced: boolean, impact = 0): Keyframe[] {
  const at = (cell: number, scale = 1, angle = 0, shift = 0) =>
    `translate(${cell % level.width * 100}%, ${Math.floor(cell / level.width) * 100}%) translateX(${shift}px) scale(${scale}) rotate(${angle}deg)`;
  if (reduced) {
    return [{ transform: at(item.cell, 1, 0, impact), opacity: 1 }, { transform: at(item.cell, 1, 0, impact), opacity: item.outcome === 'deliver' ? 0 : 1 }];
  }
  if (item.outcome === 'load') return [
    { transform: at(item.cell, .6), opacity: 0, offset: 0 },
    { transform: at(item.cell), opacity: 1, offset: .3 },
    { transform: at(item.cell), opacity: 1, offset: 1 },
  ];
  if (item.outcome === 'deliver') return [
    { transform: at(item.previous), opacity: 1, offset: 0 },
    { transform: at(item.cell), opacity: 1, offset: .84 },
    { transform: at(item.cell, .35), opacity: 0, offset: 1 },
  ];
  if (item.outcome === 'fault') return [
    { transform: at(item.previous), offset: 0 },
    { transform: at(item.cell), offset: .84 },
    { transform: at(item.cell, 1, -10, impact), offset: .9 },
    { transform: at(item.cell, 1, 8, impact), offset: .96 },
    { transform: at(item.cell, 1, 0, impact), offset: 1 },
  ];
  return [{ transform: at(item.previous) }, { transform: at(item.cell) }];
}
