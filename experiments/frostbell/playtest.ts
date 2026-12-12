// Headless players use the same Campaign and Battle commands as the UI.
// They know the map, the current wave, Santa's gate, the offers in hand and the active enemies.
import { canStand, center, distance2, GATES, random, shuffled, SIZE, TREE,
  type Paths, type Point } from './board.ts';
import { IDLE, landing, type Battle, type Controls } from './battle.ts';
import { Campaign, type Tower } from './campaign.ts';
import { harmony, isPlan, price, radius, stamp, tint, type Find, type Kind, type Plan } from './catalog.ts';
import { santaGate } from './waves.ts';

const scripts = {
  ice: ['fir', 'prism', 'chime', 'clock', 'candle', 'stove', 'star', 'carousel'],
  fire: ['stove', 'candle', 'carousel', 'clock', 'fir', 'prism', 'star', 'chime'],
  clock: ['clock', 'star', 'candle', 'prism', 'stove', 'chime', 'fir', 'carousel'],
  candle: ['candle', 'clock', 'prism', 'stove', 'chime', 'star', 'fir', 'carousel'],
  choir: ['chime', 'star', 'fir', 'clock', 'stove', 'prism', 'candle', 'carousel'],
} as const;
export type Policy = keyof typeof scripts | 'adaptive' | 'expert' | 'master' | 'idle' | 'camp' | 'solo' | 'canes';
export interface Options {
  saving?: number;
  reaction?: number;
  search?: number;
  responsiveCharms?: boolean;
  omit?: 'vault' | 'ring' | 'target';
  keyboard?: boolean;
  pilot?: 'good' | 'expert' | 'idle' | 'camp';
}

function priority(g: Campaign, key: Find) {
  const b = g.book;
  const got = (k: Find) => b.picks.includes(k);
  const cold = got('rime') || got('fir');
  const hot = got('stove') || got('flint') || got('candle');
  const mark = got('star') || got('tinsel');
  const stacks = (kind: Kind) => b.towers.reduce((n, t) => n + (t.kind === kind ? t.level : 0), 0);
  const single = got('clock') || got('prism') || got('candle');
  const group = got('chime') || got('stove') || got('carousel');
  const complement = single ? 0 : .8;
  const packs = group ? 0 : .7;
  const crowd = g.schedule.types.includes('cookie') || g.schedule.types.includes('deer');
  switch (key) {
    case 'fir': return (cold ? 3 : 5.3) + (got('crack') || got('prism') ? 1.75 : 0) - stacks(key) * .85;
    case 'prism': return 3.55 + (cold ? 2 : 0) + complement;
    case 'stove': return 4.1 + (got('coal') ? 1.5 : 0) + (got('lantern') ? 1 : 0) + packs + Number(crowd) * .7;
    case 'candle': return 4.4 + (got('coal') ? 2.1 : 0) + (got('lantern') ? 1 : 0) + complement;
    case 'clock': return 5.1 + complement + (b.wave > 12 ? 1.1 : 0);
    case 'chime': return 4 + Number(mark) + Number(crowd) + packs;
    case 'carousel': return 3 + (hot ? 1.55 : 0) + Number(got('lens')) + packs;
    case 'star': return 4.6 + Number(got('braid')) + Number(got('ribbon')) + Number(got('chime')) - stacks(key) * .82;
    case 'rime': return cold ? 3.5 : got('prism') || got('crack') ? 6.4 : 4.8;
    case 'crack': return cold ? 6.2 : got('prism') ? 4.6 : 1.5;
    case 'flint': return hot ? 3.7 : got('coal') || got('carousel') || got('lantern') ? 6 : 4.5;
    case 'coal': return hot ? 6.1 : 1.4;
    case 'lantern': return hot ? 5.8 : 1.5;
    case 'ribbon': return mark ? 6.3 : 4.55;
    case 'boots': return 4.9;
    case 'gong': return 4.7;
    case 'flare': return 5.4;
    case 'tinsel': return 3.2 + .32 * stacks('cane');
    case 'lens': return 5;
    case 'trim': return 4.9;
    case 'cookie': return cold ? 5.1 : 4.9;
    case 'bank': return b.wave <= 7 ? 5.35 : 3.5;
    case 'pocket': return b.life < 18 ? 6.3 : b.wave > 12 ? 4.1 : 5.2;
    case 'aurora': return 5.6;
    case 'midnight': return 5.45;
    case 'braid': return mark || single ? 5.8 : 4.2;
  }
}

function evaluate(g: Campaign, k: Find) {
  const b = g.book;
  const plans = b.picks.filter(isPlan);
  const score = priority(g, k);
  if (!isPlan(k)) {
    const tintNow = tint(b.seed, k);
    const boosted = plans.filter(p => stamp(b.seed, p) === tintNow);
    if (boosted.length && score >= 3) {
      const existing = b.towers.filter(t => boosted.includes(t.kind as Plan)).length;
      return score + 1.65 + Math.min(2.5, .35 * existing);
    }
  }
  const needs = (family: 'frost' | 'ember') => plans.some(p => stamp(b.seed, p) === family);
  if ((k === 'fir' || k === 'rime' || k === 'cookie') && needs('frost') &&
    !b.picks.includes('fir') && !b.picks.includes('rime')) return score + 2.4;
  if ((k === 'stove' || k === 'flint' || k === 'candle') && needs('ember') &&
    !b.picks.includes('flint') && !b.picks.includes('stove') && !b.picks.includes('candle')) return score + 2.4;
  if (!isPlan(k)) return score;
  const bonus = (harmony(b.seed, k, b.picks) - 1) * 2.35;
  switch (stamp(b.seed, k)) {
    case 'ember': return score + bonus + (k === 'stove' || k === 'candle' || b.picks.includes('flint') ||
      b.picks.includes('stove') || b.picks.includes('candle') ? 1.95 : -2.2);
    case 'frost': return score + bonus + (k === 'fir' || k === 'prism' || b.picks.includes('fir') ||
      b.picks.includes('rime') || b.picks.includes('cookie') ? 1.65 : -1.8);
    case 'fox': return score + bonus + 1;
    default: return score + bonus + .5;
  }
}

const charms: Record<keyof typeof scripts, Find[]> = {
  ice: ['crack', 'rime', 'cookie', 'lens', 'gong', 'trim', 'flare', 'braid', 'boots'],
  fire: ['coal', 'lantern', 'flint', 'lens', 'trim', 'ribbon', 'flare', 'boots', 'bank'],
  clock: ['braid', 'lens', 'ribbon', 'trim', 'aurora', 'midnight', 'flare', 'bank', 'pocket'],
  candle: ['coal', 'lantern', 'trim', 'lens', 'ribbon', 'aurora', 'midnight', 'flare', 'bank'],
  choir: ['ribbon', 'braid', 'lens', 'trim', 'gong', 'flare', 'cookie', 'boots', 'bank'],
};

function draft(g: Campaign, policy: Policy, options: Options) {
  const script = scripts[policy as keyof typeof scripts] as readonly Plan[] | undefined;
  const perks = charms[policy as keyof typeof scripts] as Find[] | undefined;
  if (!g.choices.length) return;
  const rank = (k: Find) => {
    if (script && isPlan(k)) return -script.indexOf(k);
    if (!options.responsiveCharms && perks?.includes(k)) return 20 - perks.indexOf(k);
    return evaluate(g, k);
  };
  g.choose([...g.choices].sort((a, b) => rank(b) - rank(a))[0]!);
}

function targets(g: Campaign, policy: Policy) {
  const b = g.book;
  if (policy === 'canes') return ['cane'] as Kind[];
  const script = scripts[policy as keyof typeof scripts] as readonly Plan[] | undefined;
  const plans = b.picks.filter(isPlan);
  if (script) return script.filter(k => plans.includes(k)).slice(0, 2);
  return plans.sort((a, b) => evaluate(g, b) - evaluate(g, a));
}

function coverage(paths: Paths, weights: number[], p: Point, range: number) {
  let value = 0;
  for (const gate of GATES) {
    const lane = paths.lanes[gate]!;
    let inside = 0;
    for (const cell of lane) if (distance2(p, cell) < range * range) inside++;
    value += weights[gate]! * inside;
  }
  return value;
}

function construct(game: Campaign, policy: Policy, rand: () => number, options: Options) {
  const b = game.book;
  const master = policy === 'master';
  const expert = policy === 'expert' || master;
  draft(game, policy, options);
  if (policy === 'solo') return;
  const saving = options.saving ?? (b.picks.includes('bank') ? 125 : expert ? 100 : 70);
  const shock = master && (b.receipts.at(-1)?.leaks ?? 0) > 2;
  const reserve = b.wave < 3 ? Math.min(b.gold - 30, saving) :
    Math.max(0, Math.min(saving, (16 - b.wave) * 22) - (b.life < 15 || shock ? 50 : 0));
  const final = santaGate(b.seed);
  if (expert && b.wave === 18) {
    // Reclaim dead investments only when doing so preserves the final corridor.
    for (let i = game.book.towers.length - 1; i >= 0; i--) {
      const t = game.book.towers[i]!;
      const range = radius(t.kind, t.level, b.picks);
      const lane = game.paths.lanes[final]!;
      if (lane.some(p => distance2(p, center(t)) <= range * range)) continue;
      game.sell(i);
      if (game.paths.lanes[final]!.length < lane.length) game.undo();
    }
  }
  const weights = GATES.map(g => 1 + (game.schedule.gates.includes(g) ? 1.8 : 0) +
    (g === final ? b.wave < 12 ? 1 : b.wave < 17 ? 2 : 4 : 0) +
    (g === final && master && b.wave >= 15 ? (b.wave - 14) * 1.5 : 0));
  for (let pass = 0; pass < 15; pass++) {
    const { gold, towers } = game.book;
    const available = gold - reserve;
    if (available < 15) break;
    const prefs = targets(game, policy);
    const first = prefs[0]!;
    const fit = new Map<Kind, number>();
    if (master) {
      // Reserve upgrades for useful enablers and plans boosted by the current ornaments.
      for (const kind of prefs) {
        if (kind === 'cane') continue;
        const rank = evaluate(game, kind);
        fit.set(kind, Math.min(1.48, Math.max(.42, rank / 9.2)));
      }
    }
    const chosen = prefs.length > 1 && towers.filter(t => t.kind === first).length > 0 &&
      rand() < .22 && (!master || fit.get(prefs[1]!)! >= .76 * fit.get(first)!) ? prefs[1]! : first;
    const target: Kind = (available >= price(chosen, 1) && rand() > .21) ? chosen : 'cane';
    const quality = (k: Kind) => fit.get(k) ?? (k === first ? 1 : k === 'cane' && b.picks.includes('tinsel') ? .92 :
      k === 'cane' ? .58 : prefs.includes(k) ? .88 : .72);
    const sites = new Map<number, Point>();
    for (const lane of game.paths.lanes) {
      for (const point of lane) {
        for (let x = point.x - 2; x <= point.x + 1; x++) {
          for (let z = point.z - 2; z <= point.z + 1; z++) {
            if (x < 0 || z < 0 || x >= SIZE - 1 || z >= SIZE - 1) continue;
            sites.set(x + z * SIZE, { x, z });
          }
        }
      }
    }
    const score = (t: Tower, paths: Paths) => coverage(paths, weights, center(t), radius(t.kind, t.level, b.picks));
    const existing = towers.map(t => score(t, game.paths));
    const gain = (paths: Paths) => {
      let value = 0;
      towers.forEach((t, i) => { value += (score(t, paths) - existing[i]!) * t.level * quality(t.kind); });
      for (const gate of GATES) value += (paths.lanes[gate]!.length - game.paths.lanes[gate]!.length) * weights[gate]! * 1.6;
      return value;
    };
    let best = -Infinity;
    let site: Point | undefined;
    let index = -1;
    const limit = options.search ?? (master ? 128 : expert ? 84 : 17);
    let valid = 0;
    for (const p of shuffled([...sites.values()], rand)) {
      const v = game.preview(target, p);
      if (!v.paths || v.reason) continue;
      const value = score({ ...p, kind: target, level: 1 }, v.paths) * quality(target)
        + gain(v.paths) * (target === 'cane' ? 1 : .75);
      if (value > best) {
        site = p;
        best = value;
      }
      if (++valid >= limit) break;
    }
    for (const [i, t] of towers.entries()) {
      if (t.level >= 3 || available < price(t.kind, t.level + 1)) continue;
      const value = score({ ...t, level: t.level + 1 }, game.paths) * quality(t.kind)
        * (t.level === 2 ? 1.22 : 1.05) * (b.picks.includes('trim') ? 1.18 : 1);
      if (value > best) {
        index = i;
        best = value;
      }
    }
    if (index >= 0) game.upgrade(index);
    else if (site && (target !== 'cane' || best > 55 || towers.length < 3 || b.wave >= 17 || policy === 'canes')) {
      game.place(target, site);
    } else break;
  }
}

function steer(b: Battle, skilled: boolean, rand: () => number): Controls {
  const h = b.hero;
  const threats = b.enemies.filter(e => !(b.boss?.spell && e === b.boss.santa));
  const focus = skilled && b.boss && !b.boss.spell && threats[0] && threats[0].left > 6 &&
    distance2(b.boss.santa, h) < 35;
  const e = focus ? b.boss!.santa : threats[0];
  const next = b.nextSpawn;
  let goal: Point = e ?? (next ? b.paths.lanes[next.gate]![3]! : TREE);
  const stars = b.boss?.stars;
  if (stars?.length) goal = [...stars].sort((a, c) => distance2(h, a) - distance2(h, c))[0]!;
  const risk = b.storms.find(s => s.delay < (skilled ? .95 : .66) && distance2(s, h) < (s.size + .52) ** 2);
  const d = Math.sqrt(distance2(h, goal));
  const ready = threats.filter(t => distance2(t, h) < (b.bellReach - .15) ** 2);
  const ring = ready.length >= 2 || ready.some(t => t.left < 3 || t.hp > b.hit * 6 || t.toy === 'santa');
  const sweep = b.toll ? Math.sqrt(distance2(h, b.toll)) / 5.2 - b.toll.age : 100;
  const evade = sweep > -.04 && sweep < (skilled ? .24 : .39);
  const wantLeap = !h.vaultCd && (evade || (sweep > 1.25 && (risk || d > 4.6 || (d > 1 && d < 4 && e && rand() < (skilled ? .5 : .17)))));
  const angle = Math.atan2(goal.x - h.x, goal.z - h.z);
  let best = -Infinity;
  let move = { x: 0, z: 0, vault: false };
  if ((!h.air && !h.stun) && (d > 1.45 || risk || wantLeap)) {
    const n = skilled ? 12 : 8;
    for (let i = 0; i < n; i++) {
      const a = angle + Math.PI * 2 * i / n;
      const x = Math.sin(a);
      const z = Math.cos(a);
      for (const vault of wantLeap ? [true, false] : [false]) {
        const p = vault ? landing(h, x, z, b.paths.blocked) : { x: h.x + x * .56, z: h.z + z * .56 };
        if (!p || !canStand(p, b.paths.blocked)) continue;
        const leapHit = e && vault && distance2({ x: (h.x + p.x) / 2, z: (h.z + p.z) / 2 }, e) < 2.5;
        const score = -Math.sqrt(distance2(p, goal)) + (leapHit ? 3 : 0) + (risk ? Math.min(2.5, Math.sqrt(distance2(p, risk))) * 3 : 0);
        if (score > best) {
          best = score;
          move = { x, z, vault };
        }
      }
    }
  }
  const input: Controls = { ...move, fire: true, ring };
  if (evade) input.vault = true;
  if (e && (skilled || rand() < .58)) input.target = e.id;
  return input;
}

// Restrict the same strategy to eight directions, nearest-target casting and taps.
// Keep the launch camera fixed, so the skater can't align to arbitrary world directions.
function keyboard(b: Battle, input: Controls, yaw: number): Controls {
  const angle = Math.atan2(input.x, input.z) - yaw;
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  const x = input.x || input.z ? Math.round(Math.sin(snapped)) : 0;
  const z = input.x || input.z ? Math.round(Math.cos(snapped)) : 0;
  return {
    x: x * Math.cos(yaw) + z * Math.sin(yaw),
    z: z * Math.cos(yaw) - x * Math.sin(yaw),
    fire: input.fire,
    vault: input.vault && !b.hero.vaultCd && !b.hero.stun,
    ring: input.ring && b.hero.bell >= b.chargeMax && !b.hero.stun,
  };
}

export function trial(seed: number, policy: Policy, options: Options = {}) {
  const game = new Campaign(seed);
  const build = random(seed ^ 0x71aaef);
  const play = random(seed ^ 0x47b221);
  const pilot = options.pilot ?? (policy === 'master' ? 'expert' :
    policy === 'idle' || policy === 'camp' || policy === 'expert' ? policy : 'good');
  const skilled = pilot === 'expert';
  const interval = options.reaction ?? (skilled ? 4 : 9);
  const waves = [];
  let seconds = 0;
  while (game.phase === 'draft' || game.phase === 'plan') {
    construct(game, policy, build, options);
    game.launch();
    const b = game.fight!;
    const yaw = b.hero.yaw - Math.PI;
    let input = IDLE;
    let i = 0;
    const before = game.book;
    while (!b.done) {
      if (i++ % interval === 0) {
        if (pilot === 'camp') {
          const d = Math.sqrt(distance2(b.hero, TREE));
          input = { x: d > 2 ? TREE.x - b.hero.x : 0, z: d > 2 ? TREE.z - b.hero.z : 0,
            fire: true, ring: true, vault: d > 5 };
        } else if (pilot !== 'idle') {
          input = steer(b, skilled, play);
          if (options.keyboard) input = keyboard(b, input, yaw);
          if (options.omit === 'target') delete input.target;
          else if (options.omit) input[options.omit] = false;
        }
      }
      b.tick(input);
      if (options.keyboard && (input.vault || input.ring)) input = { ...input, vault: false, ring: false };
      if (b.time > 600) throw new Error('Wave stalled');
    }
    seconds += b.time;
    waves.push({
      wave: before.wave, gold: before.gold, towers: before.towers.length, life: b.life, kills: b.kills,
      time: Math.round(b.time), ...b.damage, santa: Math.round((b.boss?.santa.hp ?? 0)),
    });
    game.settle();
  }
  const { wave, life, picks, towers, receipts } = game.book;
  const buildList = towers.map(t => t.kind + t.level);
  return {
    seed, policy, won: game.phase === 'won', wave, life, seconds: Math.round(seconds),
    interest: receipts.reduce((n, r) => n + r.dividend, 0), picks, towers: buildList, waves,
    lengths: game.paths.lanes.map(l => l.length - 1),
  };
}
