import { GATES, random, shuffled, type Gate } from './board.ts';
import { FINAL } from './catalog.ts';

export const TYPES = {
  cookie: { title: 'Gingerbread', speed: 1.38, hp: 1, leak: 1, tip: 'Tight rows.' },
  deer: { title: 'Reindeer', speed: 2.24, hp: .79, leak: 2, tip: 'Fast.' },
  drum: { title: 'Drummers', speed: 1.16, hp: 1.75, leak: 3, tip: 'Armor nearby toys. Marks bypass it.' },
  snow: { title: 'Snowfolk', speed: .94, hp: 2.95, leak: 4, tip: 'Slow. Drop extra ice on you.' },
  bauble: { title: 'Baubles', speed: 1.52, hp: 1.37, leak: 2, tip: 'Armored above half health.' },
  santa: { title: 'Santa Claus', speed: .38, hp: 1, leak: 24, tip: 'Lethal. Skate to his gold stars to break two spells.' },
} as const;
export type Toy = keyof typeof TYPES;
export interface Spawn { at: number; gate: Gate; toy: Toy }
export interface Wave {
  spawns: Spawn[];
  gates: Gate[];
  types: Toy[];
  strength: number;
  blizzard: number;
  name: string;
}
export const ARRIVAL = 4.5;
export const santaGate = (seed: number) => shuffled(GATES, random(seed ^ 0x727fa))[0]!;

const parades: { name: string; toys: Toy[]; gap: number; count: number }[] = [
  { name: 'Cookie tray', toys: ['cookie', 'cookie', 'cookie'], gap: .85, count: 7 },
  { name: 'Sleigh race', toys: ['deer', 'deer', 'deer'], gap: .57, count: 7 },
  { name: 'Tin soldiers', toys: ['drum', 'cookie', 'cookie', 'cookie'], gap: .95, count: 6 },
  { name: 'Snowbound', toys: ['snow', 'cookie', 'deer'], gap: 1.52, count: 4 },
  { name: 'Crystal ball', toys: ['bauble', 'bauble', 'deer'], gap: .82, count: 5 },
  { name: 'Red & gold', toys: ['bauble', 'deer', 'drum', 'cookie'], gap: .97, count: 6 },
  { name: 'Big chill', toys: ['snow', 'snow', 'deer'], gap: 2.18, count: 3 },
  { name: 'Flying start', toys: ['deer', 'cookie', 'drum', 'bauble'], gap: .79, count: 6 },
];

export function forecast(seed: number, wave: number): Wave {
  const rand = random(seed ^ (wave * 0x8e27d2));
  const lanes = shuffled(GATES, random(seed ^ 0xc07076)).slice(0, Math.min(4, wave < 3 ? wave : Math.floor((wave + 1) / 4) + 1));
  const spawns: Spawn[] = [];
  const add = (at: number, gate: Gate, toy: Toy) => spawns.push({ at, gate, toy });
  const unlock = Math.min(parades.length, wave);
  const theme = wave === 1 ? 0 : wave <= 5 ? wave - 1 : Math.floor(rand() * unlock);
  const parade = parades[theme]!;
  const final = wave === FINAL;
  if (final) {
    const santa = santaGate(seed);
    add(ARRIVAL, santa, 'santa');
    const other = shuffled(GATES.filter(g => g !== santa), rand);
    for (let i = 0; i < 6; i++) {
      const gate = other[i % 3]!;
      for (let j = 0; j < 4; j++) add(8.5 + i * 9.6 + j * 1.25, gate, j === 0 ? 'drum' : i % 2 ? 'deer' : 'bauble');
    }
  } else {
    // Show the first and last lanes early enough for the skater to plan a rotation.
    const order = shuffled(lanes, rand);
    const packets = wave <= 2 ? 5 : 6;
    for (let i = 0; i < packets; i++) {
      const gate = order[i % order.length]!;
      const p = i % 2 === 0 || wave < 3 || rand() < .3 ? parade : parades[Math.floor(rand() * unlock)]!;
      const start = 1.5 + i * (wave < 3 ? 10 : 9.25);
      const count = p.count - (wave < 3 ? 2 : 0);
      for (let j = 0; j < count; j++) add(start + j * p.gap, gate, p.toys[j % p.toys.length]!);
      if (wave >= 6 && (i % 2 === 1 || wave >= 14)) {
        const side = order[(i + 1) % order.length]!;
        const secondary = rand() < .5 ? 'cookie' : 'deer';
        for (let j = 0; j < (wave >= 11 ? 3 : 2); j++) add(start + 1.6 + j * .91, side, secondary);
      }
    }
  }
  spawns.sort((a, b) => a.at - b.at);
  return {
    spawns,
    gates: Array.from(new Set(spawns.map(s => s.gate))),
    types: Array.from(new Set(spawns.map(s => s.toy))),
    strength: Math.round(45 + (wave - 1) * 19 + (wave - 1) ** 2 * 3.15),
    blizzard: final ? 3.4 : 7 - wave * .16,
    name: final ? 'Midnight' : parade.name,
  };
}

export function health(wave: Wave, toy: Toy) {
  return toy === 'santa' ? 48000 : Math.round(wave.strength * TYPES[toy].hp);
}
