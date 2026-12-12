export const stops = [
  { name: 'Heart', color: '#d42d54' }, { name: 'Star', color: '#ffb512' },
  { name: 'Moon', color: '#5a46ba' }, { name: 'Leaf', color: '#008760' },
  { name: 'Diamond', color: '#0077c6' }, { name: 'Flame', color: '#e95416' },
  { name: 'Flower', color: '#ba369c' }, { name: 'Anchor', color: '#18435a' },
] as const;

export const districts = [
  // Number of branches on the two sides, departures, gap, speed, spring switches, orientation.
  { name: 'Appletree Vale', shape: [2, 2], count: 11, gap: 6.5, speed: 49, springs: 0, turn: 0 },
  { name: 'Cider Quay', shape: [3, 2], count: 14, gap: 5.3, speed: 54, springs: 0, turn: 1 },
  { name: 'Foxglove Hill', shape: [3, 3], count: 15, gap: 5, speed: 57, springs: 1, turn: 0 },
  { name: 'Copper Cliffs', shape: [4, 2], count: 17, gap: 4.5, speed: 61, springs: 1, turn: 3 },
  { name: 'Marigold Bay', shape: [4, 3], count: 18, gap: 4.3, speed: 65, springs: 2, turn: 2 },
  { name: 'Plum Crossing', shape: [4, 4], count: 19, gap: 4.1, speed: 68, springs: 2, turn: 1 },
  { name: 'Rosewater', shape: [4, 4], count: 21, gap: 3.8, speed: 72, springs: 3, turn: 3 },
  { name: 'Bellhaven Central', shape: [4, 4], count: 23, gap: 3.5, speed: 76, springs: 4, turn: 0 },
] as const;

export type Point = { x: number; y: number };
export type Track = { from: number; to: number; points: Point[]; length: number };
export type Fork = Point & { id: number; paths: [Track, Track]; spring: boolean };
export type Station = Point & { id: number; badge: number };
export type Departure = { time: number; badge: number; mail: boolean };
export type Train = { id: number; from: number; to: number; start: number; end: number };
export type MapData = {
  entry: Track; forks: Fork[]; stations: Station[]; schedule: Departure[];
  routes: number[][]; speed: number;
};
export type Game = {
  seed: number; shift: number; express: boolean; map: MapData; time: number;
  right: boolean[]; next: number; trains: Train[]; slowUntil: number; whistles: number;
  lives: number; score: number; delivered: number; lost: number; streak: number; best: number;
  status: 'ready' | 'running' | 'break' | 'lost' | 'won';
};
export type Signal = { kind: 'send' | 'pass' | 'spring' | 'miss' | 'arrive' | 'mail'; train: Train; at: number };
export type Command = 'start' | 'whistle' | 'local' | 'express' | number;

export function random(seed: number) {
  let value = seed;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function mix<T>(array: T[], rand: () => number) {
  for (let i = array.length - 1; i > 0; --i) {
    const j = Math.floor(rand() * (i + 1));
    [array[i], array[j]] = [array[j]!, array[i]!];
  }
  return array;
}

// Sample a gently curved line at equal distances, so even sharp turns run at line speed.
function rail(from: number, to: number, a: Point, b: Point, curve: number): Track {
  const dx = b.x - a.x, dy = b.y - a.y;
  const points = [a];
  let length = 0, last = a;
  for (let i = 1; i <= 128; ++i) {
    const t = i / 128, offset = curve * Math.sin(t * Math.PI);
    const next = { x: a.x + dx*t - offset*dy, y: a.y + dy*t + offset*dx };
    const segment = Math.hypot(last.x - next.x, last.y - next.y);
    while (points.length <= length + segment) {
      const fraction = (points.length - length) / segment;
      points.push({ x: last.x + (next.x-last.x)*fraction, y: last.y + (next.y-last.y)*fraction });
    }
    length += segment;
    last = next;
  }
  points.push(b);
  return { from, to, points, length };
}

export function onTrack(track: Track, distance: number) {
  const n = Math.min(track.points.length - 2, Math.max(0, Math.floor(distance)));
  const a = track.points[n]!, b = track.points[n + 1]!;
  const span = n === track.points.length - 2 ? track.length - n : 1;
  const t = Math.max(0, Math.min(1, (distance - n) / (span || 1)));
  return { x: a.x + (b.x-a.x)*t, y: a.y + (b.y-a.y)*t };
}

export function layout(seed: number, shift: number, express: boolean): MapData {
  const spec = districts[shift]!, rand = random(seed ^ Math.imul(shift + 1, 0x91e10da5));
  const mirror = shift > 0 && rand() < .5 ? -1 : 1;
  function pt(x: number, y: number): Point {
    x = 400 + (x - 400) * mirror;
    for (let i = 0; i < spec.turn; ++i) [x, y] = [800 - y, x];
    return { x, y };
  }
  const badges = mix(stops.map((_, i) => i).slice(0, spec.shape[0]+spec.shape[1]), rand);
  const forks: Fork[] = [], stations: Station[] = [];
  const routes: number[][] = [];
  const root = pt(400, 554);
  const entry = rail(0, 1, pt(400, 736), root, 0);
  function branch(id: number, p: Point, children: [Track, Track]) {
    forks.push({ ...p, id, paths: children, spring: false });
  }
  function side(dir: number, count: number, id: number) {
    const pos = (x: number, y: number) => pt(400 + dir * (400 - x), y);
    const hub = pos(218 + rand()*22, 389 + rand()*38);
    const outerSplit = count === 4 || (count === 3 && rand() < .5);
    function arm(outer: boolean): Track {
      const fork = id * 2 + (outer ? 0 : 1);
      const split = outer ? outerSplit : count === 4 || (count === 3 && !outerSplit);
      function stop(p: Point, parent: number, source: Point, curve: number) {
        const badge = badges.pop()!, target = 8 + badge;
        routes[badge] = [1, id, ...(split ? [fork] : []), target];
        stations.push({ ...p, id: target, badge });
        return rail(parent, target, source, p, dir * curve);
      }
      if (!split) {
        return outer ? stop(pos(77, 220), id, hub, .165) : stop(pos(292, 92), id, hub, -.135);
      }
      const pivot = outer ? pos(94, 373) : pos(271, 230);
      branch(fork, pivot, outer ? [
        stop(pos(86, 584), fork, pivot, -.11), stop(pos(72, 157), fork, pivot, .095),
      ] : [
        stop(pos(196, 84), fork, pivot, .1), stop(pos(345, 95), fork, pivot, -.1),
      ]);
      return rail(id, fork, hub, pivot, outer ? -.12 : .105);
    }
    branch(id, hub, [arm(true), arm(false)]);
    return rail(1, id, root, hub, -.1 * dir);
  }
  branch(1, root, [side(-1, spec.shape[0], 2), side(1, spec.shape[1], 3)]);
  mix(forks.slice(), rand).slice(0, spec.springs).forEach(f => { f.spring = true; });
  forks.sort((a, b) => a.id - b.id);
  const schedule: Departure[] = [];
  let time = 0, bag: number[] = [];
  const count = spec.count + (express ? 3 : 0);
  for (let i = 0; i < count; ++i) {
    if (!bag.length) bag = mix(stations.map(s => s.badge), rand);
    const pair = shift >= 1 && i % 5 === 3;
    const spacing = pair ? .54 : shift >= 1 && i % 5 === 4 ? 1.38 : .9 + .2*rand();
    if (i > 0) time += spec.gap * spacing * (express ? .88 : 1);
    schedule.push({ time, badge: bag.pop()!, mail: shift >= 1 && i % 6 === 4 });
  }
  return { entry, forks, stations, schedule, routes, speed: spec.speed };
}

export function create(seed: number): Game {
  const map = layout(seed, 0, false);
  return {
    seed, shift: 0, express: false, map, time: 0, right: Array<boolean>(8).fill(false),
    next: 0, trains: [], slowUntil: 0, whistles: 2, lives: 6, score: 0,
    delivered: 0, lost: 0, streak: 0, best: 0, status: 'ready',
  };
}

export function trackFor(map: MapData, train: Train) {
  if (!train.from) return map.entry;
  const fork = map.forks.find(f => f.id === train.from)!;
  return fork.paths[0].to === train.to ? fork.paths[0] : fork.paths[1];
}

function ride(game: Game, id: number, track: Track) {
  const train = { id, from: track.from, to: track.to, start: game.time, end: game.time + track.length/game.map.speed };
  game.trains.push(train);
  return train;
}

export function command(g: Game, cmd: Command) {
  if (cmd === 'local' || cmd === 'express') {
    if (g.status !== 'break') return false;
    g.shift++;
    g.express = cmd === 'express';
    g.map = layout(g.seed, g.shift, g.express);
    g.time = g.next = g.slowUntil = 0;
    g.right.fill(false);
    if (!g.express) g.lives = Math.min(6, g.lives + 1);
    g.whistles = 2;
    g.status = 'ready';
    return true;
  }
  if (cmd === 'start' && g.status === 'ready') {
    g.status = 'running';
    return true;
  }
  if (cmd === 'whistle' && g.status === 'running' && g.whistles && g.time >= g.slowUntil) {
    g.whistles--;
    g.slowUntil = g.time + 3;
    return true;
  }
  if (typeof cmd === 'number' && (g.status === 'running' || g.status === 'ready') && g.map.forks.some(f => f.id === cmd)) {
    g.right[cmd] = !g.right[cmd];
    return true;
  }
  return false;
}

// Integrate exactly to the next crossing, departure or end of slow time.
// Calls accept wall seconds. Signals carry the scheduled time within the district.
export function advance(g: Game, seconds: number): Signal[] {
  const events: Signal[] = [];
  while (g.status === 'running') {
    const slow = g.time < g.slowUntil;
    const next = g.map.schedule[g.next]?.time ?? Infinity;
    const first = g.trains.reduce<Train | undefined>((a, b) => !a || a.end > b.end ? b : a, undefined);
    const time = Math.min(next, first?.end ?? Infinity, slow ? g.slowUntil : Infinity);
    const cost = (time - g.time) * (slow ? 2 : 1);
    if (cost > seconds) {
      g.time += seconds / (slow ? 2 : 1);
      break;
    }
    g.time = time;
    seconds -= cost;
    if (time === next) {
      events.push({ kind: 'send', train: ride(g, g.next++, g.map.entry), at: time });
    } else if (first && time === first.end) {
      g.trains.splice(g.trains.indexOf(first), 1);
      const job = g.map.schedule[first.id]!;
      const fork = g.map.forks.find(f => f.id === first.to);
      if (fork) {
        const path = fork.paths[g.right[fork.id] ? 1 : 0];
        if (fork.spring) g.right[fork.id] = !g.right[fork.id];
        if (g.map.routes[job.badge]!.includes(path.to)) {
          ride(g, first.id, path);
          events.push({ kind: fork.spring ? 'spring' : 'pass', train: first, at: time });
        } else {
          g.lives--;
          g.streak = 0;
          g.lost++;
          events.push({ kind: 'miss', train: first, at: time });
        }
      } else {
        g.best = Math.max(g.best, ++g.streak);
        g.score += (100 + 10*Math.min(10, g.streak - 1)) * (g.express ? 1.5 : 1) * (job.mail ? 2 : 1);
        if (job.mail) g.whistles = Math.min(2, g.whistles + 1);
        g.delivered++;
        events.push({ kind: job.mail ? 'mail' : 'arrive', train: first, at: time });
      }
      if (!g.lives) g.status = 'lost';
      else if (g.next === g.map.schedule.length && !g.trains.length) g.status = g.shift === districts.length - 1 ? 'won' : 'break';
    }
  }
  return events;
}
