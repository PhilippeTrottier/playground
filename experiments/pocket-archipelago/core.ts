export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export const lights = ['morning', 'day', 'evening'] as const;
export type Season = typeof seasons[number];
export type Light = typeof lights[number];
export interface Settings { seed: number; season: Season; light: Light; relief: number; grove: number }
export interface Cell { x: number; z: number; height: number; sand: boolean }
export interface Tree { x: number; z: number; y: number; size: number; variant: number }
export interface Site { x: number; z: number; y: number; rotation: number }
export interface World {
  cells: Cell[]; trees: Tree[]; houses: (Site & { color: number })[];
  lighthouse: Site; dock: Site; paths: Cell[]; flowers: Cell[]; name: string;
}
export const defaults: Settings = { seed: 42, season: 'spring', light: 'day', relief: 55, grove: 65 };

function bounded(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}
export function readSettings(query: string): Settings {
  const params = new URLSearchParams(query);
  return {
    seed: bounded(params.get('seed'), defaults.seed, 1, 999999),
    season: seasons.find((item) => item === params.get('season')) ?? defaults.season,
    light: lights.find((item) => item === params.get('light')) ?? defaults.light,
    relief: bounded(params.get('relief'), defaults.relief, 0, 100),
    grove: bounded(params.get('grove'), defaults.grove, 0, 100),
  };
}
export function settingsQuery(settings: Settings): Record<string, string> {
  return Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, String(value)]));
}
export function randomSource(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const key = (x: number, z: number) => `${x},${z}`;
const directions = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

/** Seeded geography, settlement and planting share one spatial occupancy model. */
export function generateWorld(settings: Settings): World {
  const random = randomSource(settings.seed);
  const phases = Array.from({ length: 5 }, () => random() * Math.PI * 2);
  const angle = random() * .9 - .45;
  const cx = random() * 3 - 3;
  const cz = random() * 2 - 2;
  const rx = 9 + random() * 1.5;
  const rz = 7.4 + random() * 1.3;
  const satelliteX = 7 + random() * 3;
  const satelliteZ = 4 + random() * 4;
  const cells: Cell[] = [];
  const map = new Map<string, Cell>();
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) {
    const dx = (x - cx) * Math.cos(angle) - (z - cz) * Math.sin(angle);
    const dz = (x - cx) * Math.sin(angle) + (z - cz) * Math.cos(angle);
    const main = 1 - Math.hypot(dx / rx, dz / rz);
    const satellite = 1 - Math.hypot((x - satelliteX) / 3.1, (z - satelliteZ) / 3.2);
    const wave = Math.sin(x * .47 + phases[0]!) * .48 + Math.cos(z * .53 + phases[1]!) * .4 + Math.sin((x + z) * .38 + phases[2]!) * .28;
    const elevation = Math.max(main, satellite * .68);
    const height = Math.max(0, Math.floor(elevation * (3.6 + settings.relief * .047) + wave * .6 + .85));
    if (height > 0) {
      const cell = { x, z, height, sand: height === 1 };
      cells.push(cell); map.set(key(x, z), cell);
    }
  }
  const remaining = new Set(map.keys()); const components: Set<string>[] = [];
  while (remaining.size) {
    const component = new Set<string>(); const queue = [remaining.values().next().value!];
    while (queue.length) {
      const current = queue.pop()!; if (!remaining.delete(current)) continue; component.add(current);
      const cell = map.get(current)!;
      for (const [dx, dz] of directions) { const next = key(cell.x + dx, cell.z + dz); if (remaining.has(next)) queue.push(next); }
    }
    components.push(component);
  }
  const mainland = components.sort((a, b) => b.size - a.size)[0]!;
  const candidates = cells.filter((cell) => mainland.has(key(cell.x, cell.z)) && cell.height >= 2 && [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => map.has(key(cell.x + dx, cell.z + dz)))))
    .map((cell) => ({ cell, rank: random() + cell.height * .1 }));
  candidates.sort((a, b) => a.rank - b.rank);
  let chosen: Cell[] = [];
  for (const { cell } of candidates) {
    if (chosen.every((other) => Math.hypot(cell.x - other.x, cell.z - other.z) >= 4.8)) chosen.push(cell);
    if (chosen.length === 4) break;
  }
  // A random greedy packing can crowd a small, low-relief site. Retry from seeded
  // alternatives with farthest-point selection before accepting a composition.
  if (chosen.length !== 4) {
    for (const start of candidates) {
      const trial = [start.cell];
      while (trial.length < 4) {
        const options = candidates.map(({ cell }) => ({ cell, distance: Math.min(...trial.map((other) => Math.hypot(cell.x - other.x, cell.z - other.z))) })).sort((a, b) => b.distance - a.distance);
        if (!options[0] || options[0].distance < 4.8) break;
        trial.push(options[0].cell);
      }
      if (trial.length === 4) { chosen = trial; break; }
    }
  }
  if (chosen.length !== 4) throw new Error('Island generation has no safe settlement sites.');
  const terrace = (cell: Cell): Site => {
    const y = Math.max(2, Math.min(5, cell.height));
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const ground = map.get(key(cell.x + dx, cell.z + dz))!;
      ground.height = y; ground.sand = false;
    }
    return { x: cell.x, z: cell.z, y, rotation: Math.floor(random() * 4) * Math.PI / 2 };
  };
  const houses = chosen.slice(0, 3).map((cell, i) => ({ ...terrace(cell), color: (i + settings.seed) % 3 }));
  const lighthouse = terrace(chosen[3]!);
  const shores = cells.flatMap((cell) => directions.flatMap(([dx, dz], direction) => {
    const open = [1, 2, 3, 4].every((step) => (step === 1 ? [0] : [-2, -1, 0, 1, 2]).every((side) => {
      const x = cell.x + dx * step + dz * side; const z = cell.z + dz * step - dx * side;
      return !map.has(key(x, z)) && Math.abs(x) < 16 && Math.abs(z) < 15;
    }));
    return open && mainland.has(key(cell.x, cell.z)) && cell.height <= 2 && Math.hypot(cell.x - lighthouse.x, cell.z - lighthouse.z) > 3
      ? [{ cell, direction, score: (direction === (settings.seed + 2) % 4 ? 8 : 0) + cell.z * .08 + random() * 2 }] : [];
  })).sort((a, b) => b.score - a.score);
  const shore = shores[0]!;
  const dock = { x: shore.cell.x, z: shore.cell.z, y: shore.cell.height, rotation: shore.direction * Math.PI / 2 };
  const pathKeys = new Set<string>();
  // Dijkstra prefers low, continuous routes and never cuts through another building.
  function connect(from: Site, target: Site) {
    const start = key(from.x, from.z); const end = key(target.x, target.z);
    const cost = new Map([[start, 0]]); const previous = new Map<string, string>();
    const queue = [start];
    while (queue.length) {
      queue.sort((a, b) => cost.get(b)! - cost.get(a)!);
      const current = queue.pop()!;
      if (current === end) break;
      const cell = map.get(current)!;
      for (const [dx, dz] of directions) {
        const next = map.get(key(cell.x + dx, cell.z + dz));
        if (!next) continue;
        const nextKey = key(next.x, next.z);
        const occupied = [...houses, lighthouse].some((site) => site !== from && site !== target && next.x === site.x && next.z === site.z);
        if (occupied) continue;
        const score = cost.get(current)! + 1 + Math.abs(next.height - cell.height) * 4 + (pathKeys.has(nextKey) ? -.35 : 0);
        if (score < (cost.get(nextKey) ?? Infinity)) {
          cost.set(nextKey, score); previous.set(nextKey, current);
          if (!queue.includes(nextKey)) queue.push(nextKey);
        }
      }
    }
    let current: string | undefined = end;
    while (current && current !== start && previous.has(current)) { pathKeys.add(current); current = previous.get(current); }
    pathKeys.add(start);
  }
  for (const house of houses) connect(house, dock);
  connect(lighthouse, houses[0]!);
  const paths = cells.filter((cell) => pathKeys.has(key(cell.x, cell.z)));
  for (const house of houses) {
    const entry = directions.findIndex(([dx, dz]) => pathKeys.has(key(house.x + dx, house.z + dz)));
    if (entry >= 0) house.rotation = entry * Math.PI / 2;
  }
  const trees: Tree[] = [];
  const planting = cells.map((cell) => ({ cell, rank: random() })).sort((a, b) => a.rank - b.rank);
  for (const { cell, rank } of planting) {
    const size = .78 + random() * .22;
    const nearBuilding = [...houses, lighthouse].some((site) => Math.hypot(cell.x - site.x, cell.z - site.z) < 2.8);
    const nearPath = paths.some((path) => Math.hypot(path.x - cell.x, path.z - cell.z) < 1.1);
    const nearTree = trees.some((tree) => Math.hypot(tree.x - cell.x, tree.z - cell.z) < (tree.size + size) * .95 + .15);
    const cliff = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => (map.get(key(cell.x + dx, cell.z + dz))?.height ?? 0) > cell.height + 1));
    if (cell.height > 1 && rank < settings.grove * .009 && !nearBuilding && !nearPath && !nearTree && !cliff) {
      trees.push({ x: cell.x, z: cell.z, y: cell.height, size, variant: Math.floor(random() * 3) });
    }
  }
  const flowers = cells.filter((cell) => cell.height > 1 && !pathKeys.has(key(cell.x, cell.z)) && random() < .16 && ![...houses, lighthouse].some((site) => Math.hypot(cell.x - site.x, cell.z - site.z) < 1.9) && !trees.some((tree) => Math.hypot(tree.x - cell.x, tree.z - cell.z) < .9));
  const beginnings = ['Clover', 'Coral', 'Juniper', 'Marmalade', 'Pebble', 'Willow', 'Apricot', 'Cloudberry'];
  const endings = ['Cove', 'Reach', 'Harbor', 'Isles', 'Bay', 'Haven'];
  return { cells, trees, houses, lighthouse, dock, paths, flowers,
    name: `${beginnings[settings.seed % beginnings.length]} ${endings[Math.floor(settings.seed / 8) % endings.length]}` };
}

/** Clamp interruptions: a resumed tab never fast-forwards its miniature world. */
export function advanceTime(time: number, elapsed: number, playing: boolean, hidden: boolean): number {
  return playing && !hidden ? time + Math.max(0, Math.min(.05, Number.isFinite(elapsed) ? elapsed : 0)) : time;
}
export function seasonalDescription(settings: Settings, world: World): string {
  return `${world.name}, island ${settings.seed}. ${settings.season} in the ${settings.light === 'day' ? 'daylight' : settings.light}. ${world.trees.length} trees, three cottages, a lighthouse, paths and a landing in turquoise water.`;
}
