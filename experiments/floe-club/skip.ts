import { aimAt, brush, distance, Flight, random, rink, sideFor, tally } from './core.ts';
import type { Match, Point, Rink, Shot, Side, Stone } from './core.ts';

export function play(r: Rink, m: Match, shot: Shot, sweepSnow = false) {
  const flight = new Flight(r, m.stones, m.turn, sideFor(m), shot);
  while (!flight.done) flight.tick(sweepSnow && flight.snowy && flight.swept < brush);
  return flight;
}

function position(r: Rink, stones: Stone[], side: Side, last: boolean) {
  const { score } = tally(r, stones);
  let result = (score[side] - score[1 - side]!) * 5;
  if (last) return result;
  for (const s of stones) {
    const proximity = Math.max(0, 1 - distance(s, r.house) / 96);
    const star = r.star ? Math.max(0, 1 - distance(s, r.star) / 53) : 0;
    const guard = Math.abs(s.x - r.house.x) < 36 && s.y > r.house.y && s.y < r.house.y + 135;
    result += (s.side === side ? 1 : -1) * (2 * proximity ** 2 + star + (guard ? .4 : 0));
  }
  return result;
}

// Evaluate public positions before committing to a line. Execution error is sampled
// only after the decision, never picked from the results of simulated misses.
export function choose(m: Match, error = 14, sweepSnow = false, salt = 0): Shot {
  const r = rink(m.seed, m.end);
  const side = sideFor(m);
  const roll = random(m.seed ^ Math.imul(1 + m.end * 10 + m.turn, 0x45d9f3b) ^ salt);
  const candidates: Shot[] = [];
  function draw(p: Point) {
    for (const curl of [0, 1, -1]) {
      candidates.push(aimAt(p, curl));
      candidates.push(aimAt({ x: p.x + (roll() - .5) * 56, y: p.y + (roll() - .5) * 50 }, curl));
    }
  }
  draw(r.house);
  if (r.star) draw(r.star);
  for (const s of m.stones) {
    if (s.side === side || s.y > 305) continue;
    for (const curl of [0, -1, 1]) candidates.push(aimAt(s, curl, true));
  }
  let best = -Infinity;
  let shot = candidates[0]!;
  for (const option of candidates) {
    const flight = play(r, m, option, sweepSnow);
    const value = position(r, flight.result(), side, m.turn === 9) + roll() * .32;
    if (value > best) {
      best = value;
      shot = option;
    }
  }
  return aimAt({ x: shot.x + (roll() * 2 - 1) * error, y: shot.y + (roll() * 2 - 1) * error },
    shot.curl, shot.drive);
}
