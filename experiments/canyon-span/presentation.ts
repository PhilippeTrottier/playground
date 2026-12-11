import { approachSeconds, collapseSeconds, crossingSeconds, currentFrame, joints, members, siteFor } from './core.ts';
import type { Game, Joint } from './core.ts';
import type { SoundEvent } from './audio.ts';

export function soundEvents(before: Game, after: Game): SoundEvent[] {
  const events: SoundEvent[] = [];
  if ((after.mode === 'collapsing' || after.mode === 'lost') && before.mode === 'running') events.push('snap');
  if (after.mode === 'won' && before.mode !== 'won') events.push('success');
  for (const [time, event] of [[.65, 'impact'], [1.4, 'splash']] as const) if (after.collapse >= time && before.collapse < time) events.push(event);
  return events;
}
export type Pose = { nodes: Joint[]; truck: Joint; truckAngle: number; broken: number; fracture: Joint; fall: number; splash: number };
// Presentation uses continuous time; structural loads remain independently inspectable.
export function bridgePose(game: Game, reduced = false): Pose {
  const site = siteFor(game.site); const base = joints(site); const bars = members(site);
  const position = Math.max(0, game.elapsed - approachSeconds) / crossingSeconds * 80; const index = Math.min(80, Math.floor(position)); const alpha = position - index;
  const a = game.trial?.frames[index]; const b = game.trial?.frames[Math.min(80, index + 1)];
  const loading = Math.min(1, game.elapsed / approachSeconds);
  const nodes = base.map((node, i) => ({ x: node.x + (a ? a.displacement[i]!.x * (1 - alpha) + b!.displacement[i]!.x * alpha : 0) * 3 * loading, y: node.y + (a ? a.displacement[i]!.y * (1 - alpha) + b!.displacement[i]!.y * alpha : 0) * 3 * loading }));
  const elastic = nodes.map((node) => ({ ...node }));
  const frame = currentFrame(game); const falling = game.mode === 'collapsing' || game.mode === 'lost';
  const broken = falling && frame?.failureKind === 'member' ? frame.weak : -1;
  const failureX = broken >= 0 ? (base[bars[broken]!.a]!.x + base[bars[broken]!.b]!.x) / 2 : (frame?.failureJoint ?? 1) * 2;
  const fracture = { x: failureX, y: broken >= 0 ? (nodes[bars[broken]!.a]!.y + nodes[bars[broken]!.b]!.y) / 2 : nodes[frame?.failureJoint ?? 1]!.y };
  const fall = falling ? Math.max(0, game.collapse - .12) : 0;
  for (let i = 1; i < nodes.length; i++) {
    if (i === site.panels) continue;
    const delay = Math.abs(base[i]!.x - failureX) * .045; const t = Math.max(0, fall - delay);
    nodes[i]!.y -= reduced ? Math.min(4.5, t * 3) : Math.min(6, t * t * 3.4);
    nodes[i]!.x += Math.sin(i * 3) * Math.min(.65, t * t * .3);
  }
  const x = game.mode === 'build' ? -.95 : game.elapsed < approachSeconds ? -.95 * (1 - game.elapsed / approachSeconds) : position / 80 * site.panels * 2;
  const roadPosition = Math.max(0, Math.min(site.panels - .0001, x / 2)); const left = Math.floor(roadPosition); const fraction = roadPosition - left;
  let y = x < 0 ? .03 : nodes[left]!.y * (1 - fraction) + nodes[left + 1]!.y * fraction + .03;
  let angle = x < 0 ? 0 : Math.atan2(nodes[left + 1]!.y - nodes[left]!.y, 2);
  if (falling) { y = elastic[left]!.y * (1 - fraction) + elastic[left + 1]!.y * fraction + .03 - Math.min(6.5, Math.max(0, fall - .12) ** 2 * 4.5); angle = Math.atan2(elastic[left + 1]!.y - elastic[left]!.y, 2) - (reduced ? Math.min(.18, fall) : Math.min(1.7, fall * 1.6)); }
  return { nodes, truck: { x, y }, truckAngle: angle, broken, fracture, fall, splash: falling ? Math.max(0, Math.min(1, (game.collapse - 1.4) / (collapseSeconds - 1.4))) : 0 };
}
