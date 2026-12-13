export const tracks = [
  { name: 'Daisy Downs', length: 2360, tip: 'Race for points. Collect gold pollen for a short flight over pink burrs.', sky: '#42c6e0', light: '#fff1a1', hill: '#318f76', grass: '#77b839', clay: '#e89b50', bloom: '#fff9d0' },
  { name: 'Fern Falls', length: 2450, tip: 'Blue pads boost speed. Touch down just before a pad for a free flight too.', sky: '#30b1db', light: '#ceffcd', hill: '#187783', grass: '#2da570', clay: '#d68b56', bloom: '#ff9586' },
  { name: 'Lavender Lake', length: 2540, tip: 'Fly through gold hoops for another flight. Land to collect pollen.', sky: '#839ef9', light: '#ffdcda', hill: '#6651ab', grass: '#9284d0', clay: '#f2a174', bloom: '#ffc0f8' },
  { name: 'Copper Canyon', length: 2630, tip: 'Save a flight for tight gaps. Look for pairs of burr walls.', sky: '#ff8969', light: '#ffec92', hill: '#ac424d', grass: '#efa02b', clay: '#bc684e', bloom: '#ffdd56' },
  { name: 'Firefly Fen', length: 2720, tip: 'Choose your line. Chain airborne hoops or time a landing on blue pads.', sky: '#272856', light: '#7293bf', hill: '#3f437b', grass: '#287286', clay: '#92627b', bloom: '#92ffe1' },
  { name: 'Mint Rapids', length: 2810, tip: 'Watch the snails slide. Follow behind them or fly right over.', sky: '#44c9be', light: '#fff895', hill: '#257f79', grass: '#51bc85', clay: '#e09a54', bloom: '#ff735f' },
  { name: 'Sunrise Summit', length: 2900, tip: 'Keep an eye on the next row. Choose your landings before you fly.', sky: '#f58fa0', light: '#fff6b0', hill: '#7960ab', grass: '#a74970', clay: '#da8758', bloom: '#ffe699' },
];

export const lanes = [-2, -1, 0, 1, 2];
export type Kind = 'pollen' | 'burr' | 'leaf' | 'hoop' | 'snail';
export interface Item { kind: Kind; lane: number }
export interface Row { d: number; items: Item[] }
export interface Course {
  stage: number;
  seed: number;
  length: number;
  rows: Row[];
  bends: number[];
}

export function randomSource(seed: number) {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// The route always has an open ground line. Its maximum lateral change
// depends on the distance between rows, including the paired canyon walls.
export function course(seed: number, stage: number): Course {
  const random = randomSource((seed ^ Math.imul(stage + 1, 0x9e3779b9)) >>> 0);
  function pick(list: number[]) { return list[Math.floor(random() * list.length)]!; }
  const length = tracks[stage]!.length;
  const rows: Row[] = [];
  let line = 0;
  const laneNear = (span: number) => pick(lanes.filter(l => Math.abs(l - line) <= span));
  const add = (d: number, ...items: Item[]) => rows.push({ d, items });
  const burr = (lane: number): Item => ({ kind: 'burr', lane });
  const reward = (lane: number, kind: Kind = 'pollen'): Item => ({ kind, lane });
  add(33, reward(0));
  add(67, burr(0), reward(pick([-1, 1]), stage === 1 ? 'leaf' : 'pollen'));
  for (let d = 109; d < length - 44; ) {
    const theme = random();
    const open = laneNear(2);
    const other = lanes.filter(l => l !== open);
    const step = 37 - stage * 1.3 + random() * 7;
    const kind = stage > 0 && random() < .42 ? 'leaf' : 'pollen';
    if ((stage === 1 || stage === 4 || stage === 6) && theme > .78 && d < length - 100) {
      // Pollen, hurdle, landing pad. A boosted approach shifts the takeoff.
      const pad = pick(other.filter(l => Math.abs(l - open) <= 2));
      add(d, reward(open), burr(pad));
      add(d + 27, ...other.map(burr), reward(open));
      add(d + 54, reward(pad, 'leaf'), burr(open));
      d += 54;
      line = pad;
    } else if (stage >= 5 && theme < .21) {
      const side = pick([-1, 1]);
      add(d, reward(side * 2, kind), reward(0, 'hoop'), { kind: 'snail', lane: side });
      line = side * 2;
    } else if (stage >= 3 && theme < (stage === 3 ? .42 : .32) && d < length - 78) {
      add(d, ...other.map(burr), reward(open, 'leaf'));
      line = open;
      const exit = laneNear(1);
      add(d + 21, ...lanes.filter(l => l !== exit).map(burr), reward(exit));
      line = exit;
      d += 21;
    } else if (stage >= 2 && theme < (stage === 4 ? .81 : .55) && d < length - 85) {
      const air = pick(other.filter(l => Math.abs(l - open) >= 2));
      add(d, reward(air, 'hoop'), burr(air), reward(open, 'leaf'));
      line = open;
      if (stage >= 4) {
        line = laneNear(1);
        add(d + 27, reward(air, 'hoop'), ...lanes.filter(l => l !== line).map(burr), reward(line));
        d += 27;
      }
    } else {
      const count = 1 + Math.floor(random() * (stage > 1 ? 3 : 2));
      const hazards: Item[] = [];
      for (let i = 0; i < count; i++) {
        const lane = pick(other);
        hazards.push(burr(lane));
        other.splice(other.indexOf(lane), 1);
      }
      add(d, ...hazards, reward(open, kind));
      line = open;
      // A mid-course weave teaches reading beyond the closest pickup.
      // A second gold line forks away from the first. The nearer pollen
      // is followed by a burr, with an adjacent escape lane.
      if (stage === 0 && d > 730 && d < 1380 && rows.at(-2)!.d < d - 30) {
        const escape = pick(lanes.filter(l => Math.abs(l - open) === 1));
        add(d + 19, burr(open), reward(escape));
        line = escape;
      }
    }
    d += step;
  }
  const bends = Array.from({ length: Math.ceil(length / 100) + 2 }, () => (random() * 2 - 1) * (.72 + stage * .04));
  return { stage, seed, length, rows, bends };
}

export function bendAt(track: Course, d: number) {
  const t = Math.max(0, d) / 100;
  const i = Math.floor(t);
  return (track.bends[i] ?? 0) * (1 - (t - i)) + (track.bends[i + 1] ?? 0) * (t - i);
}

export function laneAt(item: Item, time: number) {
  return item.kind === 'snail' ? Math.sin(time * 1.45) * 1.52 * item.lane : item.lane;
}
