import { laneAt, type Course, type Row } from './course.ts';

export const racers = [
  { name: 'You', coat: '#fb4841', trim: '#771632' },
  { name: 'Pip', coat: '#ffd42f', trim: '#aa5324' },
  { name: 'Reed', coat: '#40efb7', trim: '#006762' },
  { name: 'Plum', coat: '#ce85ff', trim: '#6c319d' },
  { name: 'Blue', coat: '#56c7ff', trim: '#234ca6' },
];
export const points = [8, 5, 3, 2, 1];
export const places = ['1st', '2nd', '3rd', '4th', '5th'];
export const dt = 1 / 60;
export const flight = 1.55;
export const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

export interface Rider {
  lane: number;
  x: number;
  d: number;
  speed: number;
  charges: number;
  air: number;
  touchdown: number;
  skips: number;
  rush: number;
  stun: number;
  row: number;
  plan: number;
  finish: number;
  atThreeQuarters?: number;
  hits: number;
  flights: number;
  pickups: number;
  hoops: number;
  leaves: number;
}
export interface Race { time: number; riders: Rider[]; splits: number[] }
export interface Result { times: number[]; hits: number; flights: number; pickups: number; hoops: number; leaves: number; skips: number; closing?: number }
export type Cue = 'steer' | 'edge' | 'launch' | 'empty' | 'flying' | 'land' | 'skip' | 'pollen' | 'full' | 'burr' | 'leaf' | 'hoop' | 'snail' | 'clear';
export type Signal = (cue: Cue) => void;

export function start(): Race {
  return { time: 0, splits: [], riders: [0, -1, 1, -2, 2].map(x => ({
    x, lane: x, d: 0, speed: 16, air: 0, touchdown: 0, skips: 0, charges: 1, rush: 0, row: 0, stun: 0, plan: -1, finish: 0,
    hits: 0, flights: 0, pickups: 0, hoops: 0, leaves: 0,
  })) };
}

export function steer(rider: Rider, lane: number): Cue {
  if (lane === rider.lane || Math.abs(lane) > 2) return 'edge';
  rider.lane = lane;
  return 'steer';
}

export function launch(rider: Rider): Cue {
  if (rider.air > 0) return 'flying';
  if (!rider.charges) return 'empty';
  rider.charges--;
  rider.flights++;
  rider.touchdown = 0;
  rider.air = flight;
  rider.stun = 0;
  return 'launch';
}

function cross(rider: Rider, row: Row, time: number): Cue | undefined {
  const near = row.items.filter(item => Math.abs(laneAt(item, time) - rider.x) < (item.kind === 'snail' ? .63 : .51));
  const danger = near.find(item => item.kind === 'burr' || item.kind === 'snail');
  if (rider.air > 0) {
    if (near.some(item => item.kind === 'hoop')) {
      rider.hoops++;
      rider.charges = Math.min(2, rider.charges + 1);
      rider.rush = 1.7;
      return 'hoop';
    }
    return danger ? 'clear' : undefined;
  }
  if (danger) {
    rider.hits++;
    rider.touchdown = 0;
    rider.speed = 7;
    rider.stun = 1.4;
    rider.rush = 0;
    return danger.kind;
  }
  if (near.some(item => item.kind === 'leaf')) {
    rider.leaves++;
    if (rider.touchdown > 0) {
      rider.skips++;
      rider.rush = 2.25;
      rider.charges = Math.min(2, rider.charges + 1);
      return 'skip';
    }
    rider.rush = 1.45;
    rider.stun = 0;
    return 'leaf';
  }
  if (near.some(item => item.kind === 'pollen')) {
    rider.pickups++;
    if (rider.charges === 2) {
      rider.rush = .6;
      return 'full';
    }
    rider.charges++;
    return 'pollen';
  }
  return undefined;
}

// Rivals make one decision per visible row; each keeps a preferred
// line and improves over the cup. No catch-up or player-dependent speed.
function pilot(track: Course, race: Race, rider: Rider, id: number) {
  const row = track.rows[rider.row];
  if (!row) {
    if (track.length - rider.d < 43 && rider.charges && !rider.air) launch(rider);
    return;
  }
  const gap = row.d - rider.d;
  if (gap > 25 || rider.plan === rider.row) return;
  const style = (id - 1 + track.seed) % 4;
  const roll = (Math.imul(rider.row + 41 * id + track.seed, 2654435761) >>> 0) / 4294967296;
  const air = row.items.find(item => item.kind === 'hoop');
  const ground = row.items.find(item => item.kind === 'pollen' || item.kind === 'leaf')!;
  const blocked = row.items.some(item => (item.kind === 'burr' || item.kind === 'snail') && Math.abs(rider.lane - laneAt(item, race.time + gap / rider.speed)) < .6);
  if (roll < [.71, .55, .36, .13][style]! + track.stage * .032) {
    const hoop = air && (rider.charges || rider.air > 1) && style !== 1;
    steer(rider, hoop ? air.lane : ground.lane);
    if (hoop || (rider.charges === 2 && (style === 0 || roll < .45))) launch(rider);
  } else if (blocked && roll < .91) launch(rider);
  rider.plan = rider.row;
}

// Predict the natural landing in metres. Subsequent hoop boosts can move
// it forward, so the projection follows changes in speed and rush time.
export function landing(rider: Rider) {
  let distance = 0, speed = rider.speed;
  const duration = rider.air || flight;
  for (let i = 0; i * dt < duration; i++) {
    const target = rider.rush > i * dt ? 37 : 31;
    speed += clamp(target - speed, -36 * dt, 42 * dt);
    distance += speed * dt;
  }
  return distance;
}

export function tick(track: Course, race: Race, signal?: Signal) {
  race.time += dt;
  for (const [id, rider] of race.riders.entries()) {
    if (rider.finish) continue;
    if (id) pilot(track, race, rider, id);
    rider.x += clamp(rider.lane - rider.x, -5 * dt, 5 * dt);
    const desired = (rider.air > 0 ? 31 : 20) + (rider.rush > 0 ? 6 : 0) - rider.stun * 8;
    rider.speed += clamp(desired - rider.speed, -36 * dt, 42 * dt);
    rider.d += rider.speed * dt;
    const row = track.rows[rider.row];
    if (row && rider.d >= row.d) {
      const cue = cross(rider, row, race.time);
      if (!id && cue) signal?.(cue);
      rider.row++;
    }
    rider.touchdown = Math.max(0, rider.touchdown - dt);
    if (rider.air > 0 && rider.air <= dt) {
      rider.touchdown = .44;
      if (!id) signal?.('land');
    }
    rider.air = Math.max(0, rider.air - dt);
    rider.rush = Math.max(0, rider.rush - dt);
    rider.stun = Math.max(0, rider.stun - dt);
    const split = track.length * .75;
    if (rider.d >= split) rider.atThreeQuarters ??= race.time - (rider.d - split) / rider.speed;
    const mark = track.length * (race.splits.length + 1) / 4;
    if (!id && rider.d >= mark) race.splits.push(race.time - (rider.d - mark) / rider.speed);
    if (rider.d >= track.length) rider.finish = race.time - (rider.d - track.length) / rider.speed;
  }
}

export function order(times: number[]) {
  return times.map((_, i) => i).sort((a, b) => times[a]! - times[b]!);
}
export function result(track: Course, race: Race): Result {
  const copy = structuredClone(race);
  while (copy.riders.some(r => !r.finish)) tick(track, copy);
  const { hits, flights, pickups, hoops, leaves, skips } = copy.riders[0]!;
  const times = copy.riders.map(r => r.finish);
  const me = copy.riders[0]!;
  const rival = copy.riders[order(times).find(id => id !== 0)!]!;
  const score: Result = { times, hits, flights, pickups, hoops, leaves, skips };
  if (me.atThreeQuarters !== undefined && rival.atThreeQuarters !== undefined) {
    score.closing = (rival.finish - rival.atThreeQuarters) - (me.finish - me.atThreeQuarters);
  }
  return score;
}

export function standings(results: Result[]) {
  return racers.map((_, id) => {
    let score = 0, total = 0;
    for (const { times } of results) {
      score += points[order(times).indexOf(id)]!;
      total += times[id]!;
    }
    return { id, score, total };
  }).sort((a, b) => b.score - a.score || a.total - b.total);
}

export function rank(race: Race) {
  return race.riders.filter(r => r.d > race.riders[0]!.d).length;
}

export function clock(seconds: number) {
  const n = Math.round(seconds * 100);
  return Math.floor(n / 6000) + ':' + String(Math.floor(n / 100) % 60).padStart(2, '0') + '.' + String(n % 100).padStart(2, '0');
}


// Rival drives repeat on a retry. Re-score the cup at each pass, including
// the rival's lost points and the combined-time tie-break.
export function retryGoal(results: Result[]) {
  const last = results.at(-1)!;
  const race = order(last.times);
  const place = race.indexOf(0);
  const position = (scores: Result[]) => standings(scores).findIndex(r => !r.id);
  const cup = position(results);
  for (let i = place - 1; i >= 0; i--) {
    const time = Math.floor(last.times[race[i]!]! * 100) / 100;
    const changed = { ...last, times: [time, ...last.times.slice(1)] };
    const next = position([...results.slice(0, -1), changed]);
    if (next < cup) return 'Beat ' + clock(time) + ' for ' + places[next] + ' in the cup.';
  }
  if (!place) return '';
  const rival = race[place - 1]!;
  return 'Beat ' + racers[rival]!.name + ' for ' + places[place - 1] + ' in the race.';
}
