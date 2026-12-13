import { describe, expect, it } from 'vitest';
import { Battle, IDLE, STEP, landing } from './battle.ts';
import { canStand, cell, distance2, GATES, makeBoard, SIZE, TREE, trace, type Board } from './board.ts';
import { Campaign, checkpoint, restore } from './campaign.ts';
import { attack, CAPITAL, FINAL, harmony, interest, LIFE, offers, PLAN_WAVES, price, stamp, tint, wage,
  type Perk, type Plan } from './catalog.ts';
import { trial } from './playtest.ts';
import { forecast, health, santaGate, type Toy, type Wave } from './waves.ts';

const empty: Board = { rocks: [], gates: [{ x: 11, z: 0 }, { x: 22, z: 11 }, { x: 11, z: 22 }, { x: 0, z: 11 }] };

function quiet(toy: Toy = 'cookie', wave = 1) {
  const game = new Campaign(17);
  game.book.wave = wave;
  const schedule: Wave = { ...forecast(17, wave), gates: [0], types: [toy],
    spawns: [{ at: 0, gate: 0, toy }] };
  return new Battle(game.book, trace(empty, [])!, schedule);
}

describe('paths and placement', () => {
  it('rejects a final wall even with an open tree, keeps a single-cell turn and never cuts a diagonal', () => {
    const walls = [{ x: 10, z: 9 }, { x: 9, z: 11 }, { x: 12, z: 10 }];
    const paths = trace(empty, walls)!;
    expect(paths.blocked.reduce((n, x) => n + x, 0)).toBe(12);
    for (const lane of paths.lanes) {
      expect(lane.at(-2)).toEqual({ x: 11, z: 12 });
      expect(lane.at(-1)).toEqual(TREE);
    }
    expect(trace(empty, [...walls, { x: 11, z: 12 }])).toBeNull();
    expect(trace(empty, [{ x: 10, z: 0 }])).toBeNull();
    expect(trace(empty, [{ x: 10, z: 11 }])).toBeNull();
    expect(trace(empty, [{ x: 22, z: 10 }])).toBeNull();
    expect(trace(empty, [...walls, { x: 11, z: 9 }])).toBeNull();
  });

  it('generates four connected routes and different gate offsets across maps', () => {
    const offsets = new Set<number>();
    for (let i = 1; i <= 64; i++) {
      const board = makeBoard(i);
      const { lanes, blocked } = trace(board, [])!;
      expect(board.rocks).toHaveLength(11);
      offsets.add(board.gates[0]!.x);
      for (const gate of GATES) {
        const lane = lanes[gate]!;
        expect(lane[0]).toEqual(board.gates[gate]);
        expect(lane.every((p, j) => !blocked[cell(p)] && (!j || distance2(p, lane[j - 1]!) === 1))).toBe(true);
        expect(lane.at(-1)).toEqual(TREE);
      }
    }
    expect(offsets.size).toBeGreaterThan(6);
  });

  it('funnels simultaneous gates into a single-file queue without crossing walls or passing', () => {
    const paths = trace(empty, [{ x: 10, z: 9 }, { x: 9, z: 11 }, { x: 12, z: 10 }])!;
    const schedule = quiet().wave;
    schedule.spawns = GATES.flatMap(gate => Array.from({ length: 4 }, () => ({ gate, at: 0, toy: 'cookie' as const })));
    const fight = new Battle(new Campaign(52).book, paths, schedule);
    fight.hero.castCd = 60; // Isolate movement and leakage from automatic shooting.
    let entries = 0;
    let queued = false;
    while (!fight.done && fight.time < 52) {
      fight.tick(IDLE);
      if (!entries) {
        expect(fight.pending).toBe(12);
        expect(fight.nextSpawn?.at).toBe(0);
      }
      const occupied = new Set<number>();
      entries += fight.events.filter(e => e.type === 'entry').length;
      for (const e of fight.enemies) {
        const tile = cell({ x: Math.round(e.x), z: Math.round(e.z) });
        if (paths.blocked[tile] || occupied.has(tile)) throw new Error('Overlap at cell ' + tile);
        occupied.add(tile);
        const travel = Math.abs(e.x - e.px) + Math.abs(e.z - e.pz);
        if (!travel) queued = true;
        if (travel > e.pace * STEP + .00001 && e.step < 18) throw new Error('Discontinuous march');
      }
    }
    expect(entries).toBe(16);
    expect(queued).toBe(true);
    expect(fight.life).toBe(LIFE - 16);
  });

  it('slides on the ground, vaults a two-cell wall and lands only on a legal tile', () => {
    const paths = trace(empty, [{ x: 12, z: 3 }])!;
    const f = new Battle(new Campaign(1).book, paths, quiet().wave);
    for (let i = 0; i < 14; i++) f.tick({ ...IDLE, x: 1 });
    expect(f.hero.x).toBeLessThan(11.22);
    expect(landing(f.hero, 1, 0, paths.blocked)?.x).toBeGreaterThan(14);
    f.tick({ ...IDLE, vault: true, x: 1 });
    for (let i = 0; i < 5; i++) f.tick(IDLE);
    expect(f.hero.y).toBeGreaterThan(2);
    expect(f.hero.x).toBeGreaterThan(12);
    for (let i = 0; i < 9; i++) f.tick(IDLE);
    expect(f.hero.air).toBeNull();
    expect(f.hero.vaultCd).toBeGreaterThan(2);
    expect(canStand(f.hero, paths.blocked)).toBe(true);
    expect(canStand({ x: SIZE - .5, z: 4 }, paths.blocked)).toBe(false);
    expect(canStand(TREE, paths.blocked)).toBe(false);
  });
});

describe('draft and bank', () => {
  it('offers every tower plan exactly once, with reusable combinations and variable seals', () => {
    const all = PLAN_WAVES.flatMap(wave => offers(23, wave, [])) as Plan[];
    expect(new Set(all).size).toBe(8);
    const colors = new Set(Array.from({ length: 20 }, (_, i) => stamp(i, 'candle')));
    expect(colors.size).toBe(4);
    const perk = offers(23, 2, [all[0]!])[0] as Perk;
    const match = all.find(k => stamp(23, k) === tint(23, perk))!;
    const other = all.find(k => stamp(23, k) !== tint(23, perk))!;
    expect(harmony(23, match, [match, perk])).toBe(2);
    expect(harmony(23, other, [other, perk])).toBe(1);
    expect(attack(23, match, 2, [perk])).toBeGreaterThan(attack(23, match, 1, [perk]) * 2);
  });

  it('reserves trade for planning, undoes in reverse order and pays interest before the wage', () => {
    const game = new Campaign(3);
    expect(game.launch()).toBe(false);
    expect(game.choose(game.choices[0]!)).toBe(true);
    expect(game.choose('bank')).toBe(false);
    const spot = { x: 0, z: 0 };
    expect(game.place('cane', spot)).toBe(true);
    expect(game.place('cane', spot)).toBe(false);
    expect(game.upgrade(0)).toBe(true);
    expect(game.sell(0)).toBe(true);
    expect(game.book.gold).toBeLessThan(CAPITAL);
    expect(game.undo()).toBe(true);
    expect(game.book.towers[0]!.level).toBe(2);
    expect(game.undo()).toBe(true);
    const bank = CAPITAL - price('cane', 1);
    expect(game.book.gold).toBe(bank);
    game.launch();
    expect(game.upgrade(0)).toBe(false);
    expect(game.sell(0)).toBe(false);
    expect(game.undo()).toBe(false);
    expect(game.place('cane', { x: 3, z: 3 })).toBe(false);
    expect(game.settle()).toBe(false);
    const f = game.fight!;
    f.wave.spawns.length = 1;
    while (!f.done && f.time < 80) f.tick(IDLE);
    expect(game.settle()).toBe(true);
    expect(game.book.wave).toBe(2);
    expect(game.book.gold).toBe(bank + Math.floor(bank / 10) + wage(1));
    expect(interest(178, [])).toBe(12);
    expect(interest(178, ['bank'])).toBe(20);
    expect(interest(99, ['bank'])).toBe(15);
    expect(game.phase).toBe('draft');
    const roundTrip = restore(checkpoint(game))!;
    expect(roundTrip.choices).toEqual(game.choices);
    expect(roundTrip.book).toEqual(game.book);
    const receipt = roundTrip.book.receipts[0]!;
    expect(receipt.towerPercent).toBe(0);
    receipt.towerPercent = 101;
    expect(restore(checkpoint(roundTrip))).toBeNull();
    delete receipt.towerPercent; // A saved game from before tower summaries.
    expect(restore(checkpoint(roundTrip))!.book).toEqual(roundTrip.book);
    game.choose(game.choices[0]!);
    game.launch();
    expect(restore(checkpoint(game))!.phase).toBe('plan');
    expect(game.settle()).toBe(false);
  });

  it('rejects corrupt or impossible checkpoints', () => {
    expect(restore('not json')).toBeNull();
    const game = new Campaign(53);
    game.book.picks = ['bank'];
    expect(restore(checkpoint(game))).toBeNull();
    game.book.picks = [];
    game.book.towers.push({ kind: 'cane', level: 2, ...TREE });
    expect(restore(checkpoint(game))).toBeNull();
    game.book.towers = [];
    game.book.life = LIFE + 1;
    expect(restore(checkpoint(game))).toBeNull();
  });
});

describe('combat and finale', () => {
  it('moves in between cells and stars hit after travel, mark, charge and cue impact', () => {
    const f = quiet('bauble');
    f.tick(IDLE);
    const toy = f.enemies[0]!;
    expect(toy.guard).toBe(true);
    expect(toy.z).toBeCloseTo(toy.pace * STEP);
    expect(f.events.map(e => e.type)).toContain('fire');
    expect(f.shots[0]!.z).toBeGreaterThan(toy.z);
    expect(f.shots[0]!.z).toBeLessThan(f.hero.z);
    expect(toy.hp).toBe(toy.max);
    while (f.shots.length && f.time < 1) f.tick(IDLE);
    expect(f.events.some(e => e.type === 'impact')).toBe(true);
    expect(toy.mark).toBeGreaterThan(3);
    expect(f.hero.bell).toBe(1);
    expect(toy.hp).toBeLessThan(toy.max);
    f.hero.bell = f.chargeMax;
    f.tick(IDLE);
    expect(f.hero.bell).toBe(f.chargeMax);
    while (f.hero.bell && f.time < 1) f.tick(IDLE);
    expect(f.events.some(e => e.type === 'bell')).toBe(true);
    expect(f.damage.bell).toBeGreaterThan(0);
    expect(f.hero.bell).toBe(0);
  });

  it('honors manual focus, falls back to a reachable toy and keeps the vault heading', () => {
    const f = quiet();
    f.tick(IDLE);
    const first = f.enemies[0]!;
    const near = { ...first, id: 2, z: 3, left: 8 };
    f.enemies.push(near);
    expect(f.target()).toBe(near);
    f.hero.castCd = 0;
    f.tick({ ...IDLE, x: 1, target: first.id });
    expect(f.shots.at(-1)!.target).toBe(first);
    expect(f.hero.yaw).toBeCloseTo(Math.PI / 2);
    first.x = 20;
    expect(f.target(first.id)).toBe(near);
  });

  it('turns a vault through a toy into one doubled tower hit and a visible combo event', () => {
    const book = new Campaign(1).book;
    book.towers.push({ kind: 'cane', x: 9, z: 1, level: 1 });
    const battle = new Battle(book, trace(empty, book.towers)!, quiet('snow').wave);
    battle.towers[0]!.ready = .5;
    battle.tick({ ...IDLE, vault: true, z: -1 });
    const toy = battle.enemies[0]!;
    while (!toy.doubled && battle.time < .5) battle.tick(IDLE);
    expect(toy.doubled).toBeGreaterThan(3);
    expect(battle.damage.vault).toBeGreaterThan(0);
    while (!battle.damage.towerDamage && battle.time < 1) battle.tick(IDLE);
    expect(battle.events.find(e => e.type === 'combo')?.source).toBe('cane');
    expect(toy.doubled).toBe(0);
    const marked = attack(1, 'cane', 1, []) * 1.45;
    expect(battle.damage.towerDamage).toBeCloseTo(marked * 2);
    while (battle.damage.towerDamage < marked * 2.1 && battle.time < 2) battle.tick(IDLE);
    expect(battle.damage.towerDamage).toBeCloseTo(marked * 3);
  });

  it('counts only the tower share of mixed burns and caps the final hit at remaining health', () => {
    const b = quiet();
    b.tick(IDLE);
    const toy = b.enemies[0]!;
    Object.assign(toy, { hp: 2, burn: STEP, scorch: 12, foxScorch: 3 });
    b.tick(IDLE);
    expect(b.damage.total).toBe(2);
    expect(b.damage.towerDamage).toBe(1.5);
    expect(b.damage.towerKills).toBe(1);
    expect(b.towerPercent).toBe(75);
  });

  it('a red warning precedes ice and an airborne skater avoids its impact', () => {
    for (const dodge of [false, true]) {
      const f = quiet('snow');
      f.tick(IDLE);
      expect(f.events.some(e => e.type === 'danger')).toBe(true);
      while (f.storms[0]!.delay > .2) f.tick(IDLE);
      expect(f.hero.stun).toBe(0);
      f.tick({ ...IDLE, vault: dodge, x: 1 });
      while (f.storms.length) f.tick(IDLE);
      expect(f.hero.stun > 0).toBe(!dodge);
      expect(f.events.some(e => e.type === 'fall')).toBe(true);
    }
  });

  it('marks and ribbon bypass armor and change the damage of actual tower shots', () => {
    for (const [marked, ribbon, multiplier] of [[false, false, .55], [true, false, 1.45], [true, true, 1.9]] as const) {
      const book = new Campaign(1).book;
      const tower = { kind: 'cane' as const, x: 9, z: 1, level: 1 };
      book.towers.push(tower);
      if (ribbon) book.picks.push('ribbon');
      const f = new Battle(book, trace(empty, book.towers)!, quiet('bauble').wave);
      f.hero.x = 0; // Keep the skater out of range while measuring tower shots.
      f.tick(IDLE);
      const target = f.enemies[0]!;
      if (marked) target.mark = 3;
      expect(f.shots).toHaveLength(1);
      while (f.shots.length && f.time < .75) f.tick(IDLE);
      expect(target.max - target.hp).toBeCloseTo(attack(1, 'cane', 1, []) * multiplier);
    }
  });

  it('warns before Santa’s shock wave, which drains charge unless dodged', () => {
    for (const dodge of [false, true]) {
      const f = quiet('santa', FINAL);
      f.hero.castCd = 10;
      while (!f.toll && f.time < 6) f.tick(IDLE);
      expect(f.toll!.age).toBeLessThan(-1.2);
      expect(f.events.some(e => e.type === 'toll')).toBe(true);
      f.hero.bell = 4;
      while (f.toll!.age < .21) f.tick(IDLE);
      expect(f.hero.stun).toBe(0);
      f.tick({ ...IDLE, vault: dodge, x: 1 });
      for (let i = 0; i < 9; i++) f.tick(IDLE);
      expect(f.hero.stun > 0).toBe(!dodge);
      expect(f.hero.bell).toBe(dodge ? 4 : 1);
    }
  });

  it('Santa shields at each threshold and recovers only for uncollected stars', () => {
    const f = quiet('santa', FINAL);
    f.tick(IDLE);
    const boss = f.boss!;
    const full = health(f.wave, 'santa');
    expect(boss.santa.max).toBe(full);
    boss.santa.hp = full * 2 / 3 + 1;
    f.tick(IDLE);
    while (!boss.spell && f.time < 1) f.tick(IDLE);
    expect(boss.phase).toBe(2);
    expect(boss.stars).toHaveLength(3);
    f.hero.bell = f.chargeMax;
    Object.assign(f.hero, { x: boss.santa.x, z: boss.santa.z });
    f.tick(IDLE);
    expect(f.hero.bell).toBe(f.chargeMax);
    expect(f.events.some(e => e.type === 'bell' || e.type === 'fire')).toBe(false);
    const left = boss.santa.left;
    Object.assign(f.hero, boss.stars[0]);
    f.tick(IDLE);
    expect(f.damage.collected).toBe(1);
    expect(boss.santa.left).toBe(left);
    while (boss.spell && f.time < 16) f.tick(IDLE);
    expect(boss.santa.hp).toBeCloseTo(full * (2 / 3 + .15));
    Object.assign(f.hero, { x: 11, z: 3, stun: 0, shield: 5 });
    boss.santa.hp = full / 3 + 1;
    while (boss.phase === 2 && f.time < 18) f.tick(IDLE);
    expect(boss.phase).toBe(3);
    for (const star of [...boss.stars]) {
      Object.assign(f.hero, star);
      f.tick(IDLE);
    }
    expect(boss.spell).toBe(0);
    expect(boss.santa.hp).toBeCloseTo(full / 3);
  });

  it('can win with eight directions, nearest-target casting and ordinary key taps', () => {
    const replay = trial(151, 'expert', { keyboard: true, reaction: 10 });
    expect(replay.won).toBe(true);
    for (const opening of replay.waves.slice(0, 2)) {
      expect(opening.towerKills).toBeGreaterThan(opening.kills / 2);
      expect(opening.towerDamage).toBeGreaterThan(opening.total * .4);
    }
    const solo = trial(151, 'solo', { keyboard: true, reaction: 10 });
    expect(solo.wave).toBeLessThanOrEqual(2);
    expect(solo.waves[0]!.towerDamage).toBe(0);
    expect(replay.seconds).toBeGreaterThan(1050);
    expect(replay.seconds).toBeLessThan(1650);
    expect(replay.waves.some(w => w.bell > 0 && w.vault > 0)).toBe(true);
  });

  it('telegraphs the correct final gate, plays through a complete run and punishes an unattended one', () => {
    expect(forecast(151, FINAL).spawns.find(s => s.toy === 'santa')!.gate).toBe(santaGate(151));
    const victory = trial(151, 'expert');
    expect(victory.won).toBe(true);
    expect(victory.waves).toHaveLength(FINAL);
    expect(victory.seconds).toBeGreaterThan(900);
    expect(victory.interest).toBeGreaterThan(0);
    expect(victory.waves.at(-1)!.collected).toBeGreaterThan(0);
    const defeat = trial(151, 'idle');
    expect(defeat.won).toBe(false);
    expect(defeat.life).toBe(0);
    expect(defeat.wave).toBeLessThan(FINAL);
    expect(new Campaign(151).book.life).toBe(LIFE);
  });
});
