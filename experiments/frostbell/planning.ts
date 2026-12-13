import { center, clamp, distance2, GATES, type Point } from './board.ts';
import type { Campaign, Preview, Tower } from './campaign.ts';
import { FINAL, interest, price, radius, type Kind } from './catalog.ts';

export type Comparison = 'inspect' | 'upgrade' | 'sell';
export interface Reach extends Point { radius: number }

// Toys slide along axis-aligned segments. A circle can clip the path between
// two out-of-range cell centers, particularly at a narrow bend.
export function touches(lane: readonly Point[], reach: Reach) {
  return lane.some((to, i) => {
    if (!i) return false;
    const from = lane[i - 1]!;
    const x = clamp(reach.x, Math.min(from.x, to.x), Math.max(from.x, to.x));
    const z = clamp(reach.z, Math.min(from.z, to.z), Math.max(from.z, to.z));
    return distance2(reach, { x, z }) <= reach.radius ** 2;
  });
}

// The forecast reflects committed towers. The site preview separately shows a proposed change.
export function uncovered(game: Campaign) {
  const { towers, picks } = game.book;
  const ranges = towers.map(t => ({ ...center(t), radius: radius(t.kind, t.level, picks) }));
  return game.schedule.gates.filter(g => !ranges.some(r => touches(game.paths.lanes[g]!, r)));
}

function report(game: Campaign, action: Comparison | 'build', preview: Preview, balance: number, tower?: Tower) {
  const { picks, wave } = game.book;
  const { paths, reason } = preview;
  const reach = tower && paths ? { ...center(tower), radius: radius(tower.kind, tower.level, picks) } : null;
  const covered = paths && reach ? game.schedule.gates.filter(g => touches(paths.lanes[g]!, reach)) : [];
  const delta = GATES.map(g => paths ? paths.lanes[g]!.length - game.paths.lanes[g]!.length : 0);
  const dividend = wave === FINAL || balance < 0 ? null : interest(balance, picks);
  return { action, paths, reason, reach, covered, delta, balance, dividend };
}

export type Projection = ReturnType<typeof report>;

export function site(game: Campaign, kind: Kind, p: Point) {
  return report(game, 'build', game.preview(kind, p), game.book.gold - price(kind, 1), { ...p, kind, level: 1 });
}

export function compare(game: Campaign, index: number, action: Comparison) {
  const { towers, gold } = game.book;
  const tower = towers[index];
  if (!tower || game.phase !== 'plan') return null;
  if (action === 'sell') {
    const sale = game.sale(index)!;
    return report(game, action, { paths: sale.paths, reason: '' }, gold + sale.credit);
  }
  const current = { paths: game.paths, reason: '' };
  if (action === 'upgrade' && tower.level < 3) {
    const level = tower.level + 1;
    return report(game, action, current, gold - price(tower.kind, level), { ...tower, level });
  }
  return report(game, 'inspect', current, gold, tower);
}
