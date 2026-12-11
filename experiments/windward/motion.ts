import { gustSeconds, positions, siteFor } from './core.ts';
import type { Game } from './core.ts';

export interface BayPose { x: number; y: number; angle: number; bend: number }
export const impactSeconds = 1.05;

// Presentation follows the same elapsed trial clock as the rules. A paused trial
// therefore freezes at exactly the same deformation, independent of frame rate.
export function towerPose(game: Game, aftermath: number, reduced: boolean): BayPose[] {
  const site = siteFor(game);
  const x = positions(game.floors);
  const active = game.mode === 'test' || game.mode === 'lost';
  const gust = site.gusts[Math.min(site.gusts.length - 1, Math.floor(game.elapsed / gustSeconds))]!;
  const phase = game.elapsed % gustSeconds;
  const envelope = Math.min(1, phase / .55) * Math.min(1, (gustSeconds - phase) / .3);
  const sway = active ? gust * envelope * (reduced ? .012 : .05 + Math.sin(game.elapsed * 8) * .026) : 0;
  const bends = x.map((value, i) => value + sway * (i + 1) ** 2 / x.length);
  const poses = bends.map((value, i) => ({
    x: i === 0 ? 0 : bends[i - 1]!, y: .34 + i, angle: 0,
    bend: value - (i === 0 ? 0 : bends[i - 1]!),
  }));
  if (game.mode !== 'lost' || !game.report) return poses;
  const weak = game.report.weakFloor;
  const direction = game.report.loads[weak]!.direction || Math.sign(gust) || 1;
  const t = Math.max(0, aftermath);
  const fall = Math.min(1, t / (reduced ? .65 : impactSeconds));
  const angle = -direction * fall * fall * 1.48;
  const pivot = poses[weak]!;
  const px = pivot.x;
  const py = pivot.y;
  for (let i = weak; i < poses.length; i++) {
    const pose = poses[i]!;
    const dx = pose.x - px;
    const dy = pose.y - py;
    const slide = direction * .45 * (1 - Math.exp(-Math.max(0, t - .6) * 3));
    const drop = Math.max(0, t - .35) ** 2 * 3.6;
    pose.x = px + dx * Math.cos(angle) - dy * Math.sin(angle) + slide;
    // Each bay lands rather than passing through the island. Upper sections
    // spread on contact; the crown follows the actual top deck transform.
    pose.y = Math.max(.12 + Math.abs(Math.sin(angle)) * .72 + (i - weak) * .045, py + dx * Math.sin(angle) + dy * Math.cos(angle) - drop);
    pose.angle = angle + direction * Math.sin(t * 22 + i) * .04 * Math.exp(-t * 2) * fall;
  }
  return poses;
}
