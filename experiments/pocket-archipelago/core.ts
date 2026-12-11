export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export const lights = ['morning', 'day', 'evening'] as const;
export type Season = typeof seasons[number];
export type Light = typeof lights[number];
export interface Settings { seed: number; season: Season; light: Light; relief: number; grove: number }
export interface Cell { x: number; z: number; height: number; sand: boolean }
export interface Tree { x: number; z: number; y: number; size: number; variant: number }
export interface World { cells: Cell[]; trees: Tree[]; houses: { x: number; z: number; y: number; color: number }[]; lighthouse: { x: number; z: number; y: number }; name: string }
export const defaults: Settings = { seed: 42, season: 'spring', light: 'day', relief: 55, grove: 65 };

function bounded(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}

export function readSettings(query: string): Settings {
  const params = new URLSearchParams(query);
  const season = params.get('season');
  const light = params.get('light');
  return {
    seed: bounded(params.get('seed'), defaults.seed, 1, 999999),
    season: seasons.find((item) => item === season) ?? defaults.season,
    light: lights.find((item) => item === light) ?? defaults.light,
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

const sites = [{ x: -2, z: 3, color: 0 }, { x: 2, z: 0, color: 1 }, { x: -5, z: 1, color: 2 }];
const lighthouseSite = { x: -5, z: -4 };
export function generateWorld(settings: Settings): World {
  const random = randomSource(settings.seed);
  const phases = Array.from({ length: 3 }, () => random() * Math.PI * 2);
  const cells: Cell[] = [];
  const heights = new Map<string, number>();
  for (let x = -14; x <= 14; x++) {
    for (let z = -14; z <= 14; z++) {
      const wave = Math.sin(x * .48 + phases[0]!) * .6 + Math.cos(z * .43 + phases[1]!) * .6 + Math.sin((x + z) * .32 + phases[2]!) * .45;
      const main = 1 - Math.hypot((x + 2) / 10, (z + 1) / 8.5);
      const satellite = 1 - Math.hypot((x - 8.5) / 3.2, (z - 5.5) / 3.7);
      let height = Math.max(0, Math.floor(Math.max(main, satellite) * (3 + settings.relief * .055) + wave * .75 + .7));
      for (const site of [...sites, lighthouseSite]) {
        if (Math.abs(x - site.x) <= 1 && Math.abs(z - site.z) <= 1) height = Math.max(3, Math.floor(3 + settings.relief / 40));
      }
      if (x === -2 && z >= 5 && z <= 7) height = 1;
      if (height > 0) {
        heights.set(`${x},${z}`, height);
        cells.push({ x, z, height, sand: height === 1 });
      }
    }
  }
  const trees: Tree[] = [];
  for (const cell of cells) {
    const chance = random();
    const nearBuilding = [...sites, lighthouseSite].some((site) => Math.abs(cell.x - site.x) < 2 && Math.abs(cell.z - site.z) < 2);
    const path = cell.x === -2 && cell.z > 3;
    if (cell.height > 1 && !nearBuilding && !path && chance < settings.grove * .0048) {
      trees.push({ x: cell.x, z: cell.z, y: cell.height, size: .7 + random() * .5, variant: Math.floor(random() * 3) });
    }
  }
  const beginnings = ['Clover', 'Coral', 'Juniper', 'Marmalade', 'Pebble', 'Willow', 'Apricot', 'Cloudberry'];
  const endings = ['Cove', 'Reach', 'Harbor', 'Isles', 'Bay', 'Haven'];
  return {
    cells, trees,
    houses: sites.map((site) => ({ ...site, y: heights.get(`${site.x},${site.z}`)! })),
    lighthouse: { ...lighthouseSite, y: heights.get('-5,-4')! },
    name: `${beginnings[settings.seed % beginnings.length]} ${endings[Math.floor(settings.seed / 8) % endings.length]}`,
  };
}

/** Clamp interruptions: a resumed tab never fast-forwards its miniature world. */
export function advanceTime(time: number, elapsed: number, playing: boolean, hidden: boolean): number {
  return playing && !hidden ? time + Math.max(0, Math.min(.05, Number.isFinite(elapsed) ? elapsed : 0)) : time;
}

export function seasonalDescription(settings: Settings, world: World): string {
  return `${world.name}, island ${settings.seed}. ${settings.season} in the ${settings.light === 'day' ? 'daylight' : settings.light}. ${world.trees.length} trees, three cottages, a lighthouse, a landing, and a little sailboat in turquoise water.`;
}
