import { describe, expect, it } from 'vitest';
import { act, canPlace, createGame, equipment, firstFit, intent, MAX_HEALTH, snapshot } from './core.ts';
import { measure, simulate } from './simulate.ts';

describe('Mosslight Pack production rules', () => {
  it('starts a reproducible route with a valid pack and validates seeds', () => {
    const game = createGame(42);
    expect(game).toEqual(createGame(42));
    expect(game.route).toHaveLength(7);
    expect(game.route.filter((room) => room.kind === 'camp')).toHaveLength(2);
    expect(game.health).toBe(MAX_HEALTH);
    for (const item of game.pack) expect(canPlace(game.pack, item.kind, item.x, item.y, item.rotated, item.id)).toBe(true);
    expect(createGame(Number.NaN).seed).toBe(731);
    expect(createGame(-1).seed).toBe(4_294_967_295);
    expect(act(game, { type: 'strike' })).toBe(game);
    expect(act(game, { type: 'next' })).toBe(game);
  });

  it('validates rotation, collision, grid bounds, and atomic movement', () => {
    const game = createGame(1);
    expect(canPlace(game.pack, 'relic', 2, 2)).toBe(true);
    expect(canPlace(game.pack, 'relic', 3, 2)).toBe(false);
    expect(canPlace(game.pack, 'blade', 1, 2, true)).toBe(true);
    expect(canPlace(game.pack, 'blade', 1.5, 2, true)).toBe(false);
    expect(canPlace(game.pack, 'blade', -1, 0)).toBe(false);
    expect(canPlace(game.pack, 'blade', 0, 0)).toBe(false);
    expect(act(game, { type: 'move', id: 2, x: 3, y: 2, rotated: false })).toBe(game);
    const moved = act(game, { type: 'move', id: 1, x: 1, y: 2, rotated: true });
    expect(moved.pack[0]).toMatchObject({ x: 1, y: 2, rotated: true });
    expect(game.pack[0]).toMatchObject({ x: 0, y: 0, rotated: false });
    expect(moved.turns).toBe(0);
    expect(firstFit(game.pack, 'relic')).toEqual({ x: 1, y: 2, rotated: false });
  });

  it('uses only the best packed weapon and shield, with safe unarmed defaults', () => {
    const game = createGame(1);
    const duplicated = { ...game, pack: [...game.pack, { id: 4, kind: 'blade' as const, x: 3, y: 0, rotated: false }] };
    expect(equipment(duplicated)).toEqual({ attack: 4, block: 4, treasure: 0 });
    expect(equipment({ ...game, pack: [] })).toEqual({ attack: 2, block: 1, treasure: 0 });
  });

  it('shows retaliation accurately and spends focus on a strike, with a cap', () => {
    const start = act(createGame(2), { type: 'start' });
    expect(intent(start)).toMatchObject({ damage: 4, armor: 0 });
    const guarded = act(start, { type: 'guard' });
    expect(guarded.health).toBe(MAX_HEALTH);
    expect(guarded.focus).toBe(2);
    const hit = act(guarded, { type: 'strike' });
    expect(hit.dealt).toBe(6);
    expect(hit.hurt).toBe(0);
    expect(hit.focus).toBe(0);
    const focused = act({ ...guarded, focus: 4 }, { type: 'guard' });
    expect(focused.focus).toBe(4);
    expect(start.enemy?.turn).toBe(0);
  });

  it('prevents retaliation on a finishing blow and rejects forged finds', () => {
    const start = act(createGame(2), { type: 'start' });
    const poised = { ...start, enemy: { ...start.enemy!, health: 3, turn: 2 } };
    const victory = act(poised, { type: 'strike' });
    expect(victory.phase).toBe('loot');
    expect(victory.hurt).toBe(0);
    expect(victory.health).toBe(MAX_HEALTH);
    expect(victory.offers).toHaveLength(3);
    expect(act(victory, { type: 'take', kind: 'blade', x: 1, y: 2, rotated: true })).toBe(victory);
    const fit = firstFit(victory.pack, 'relic')!;
    const next = act(victory, { type: 'take', kind: 'relic', ...fit });
    expect(next.room).toBe(1);
    expect(next.phase).toBe('combat');
    expect(equipment(next).treasure).toBe(25);
    expect(act(next, { type: 'take', kind: 'relic', x: 0, y: 0, rotated: false })).toBe(next);
  });

  it('consumes tonics, clamps healing, and still takes the telegraphed hit', () => {
    const start = act(createGame(4), { type: 'start' });
    expect(act(start, { type: 'use', kind: 'tonic' })).toBe(start);
    const healed = act({ ...start, health: 23 }, { type: 'use', kind: 'tonic' });
    expect(healed.health).toBe(21);
    expect(healed.pack.some((item) => item.kind === 'tonic')).toBe(false);
    expect(healed.turns).toBe(1);
    expect(act(healed, { type: 'use', kind: 'tonic' })).toBe(healed);
    expect(act(start, { type: 'use', kind: 'bomb' })).toBe(start);
  });

  it('ignores armor with a spark jar and applies it to ordinary strikes', () => {
    const base = act(createGame(2), { type: 'start' });
    const game = { ...base, enemy: { kind: 'warden' as const, health: 34, maxHealth: 34, turn: 1 }, pack: [...base.pack, { id: 4, kind: 'bomb' as const, x: 3, y: 1, rotated: false }] };
    expect(act(game, { type: 'strike' }).dealt).toBe(0);
    const bombed = act(game, { type: 'use', kind: 'bomb' });
    expect(bombed.dealt).toBe(11);
    expect(bombed.enemy?.health).toBe(23);
    expect(bombed.pack.some((item) => item.kind === 'bomb')).toBe(false);
  });

  it('restores health at refuges, resets focus, and advances without collecting', () => {
    const base = act(createGame(3), { type: 'start' });
    const refuge = act({ ...base, phase: 'loot', room: 1, health: 12, focus: 4 }, { type: 'skip' });
    expect(refuge).toMatchObject({ phase: 'camp', room: 2, health: 18, focus: 0, enemy: null });
    expect(act(refuge, { type: 'next' })).toMatchObject({ phase: 'combat', room: 3, focus: 0 });
  });

  it('finishes winning and losing routes and preserves terminal outcomes', () => {
    const won = simulate(731, 'careful');
    expect(won.game.phase).toBe('won');
    let replay = createGame(731);
    for (const action of won.trace) replay = act(replay, action);
    expect(snapshot(replay)).toEqual(snapshot(won.game));
    expect(act(won.game, { type: 'skip' })).toBe(won.game);
    expect(act(won.game, { type: 'discard', id: 1 })).toBe(won.game);
    let lost = act(createGame(731), { type: 'start' });
    for (let n = 0; n < 200 && lost.phase === 'combat'; n++) lost = act(lost, { type: 'guard' });
    expect(lost.phase).toBe('lost');
    expect(lost.health).toBe(0);
    expect(act(lost, { type: 'strike' })).toBe(lost);
    const restarted = createGame(lost.seed);
    expect(restarted.phase).toBe('ready');
    expect(restarted.health).toBe(MAX_HEALTH);
    expect(restarted.turns).toBe(0);
  });

  it('terminates across varied complete routes without invalid packing', () => {
    for (const policy of ['reckless', 'careful', 'collector'] as const) for (let seed = 1000; seed < 1100; seed++) {
      const { game } = simulate(seed, policy);
      expect(['won', 'lost']).toContain(game.phase);
      for (const item of game.pack) expect(canPlace(game.pack, item.kind, item.x, item.y, item.rotated, item.id)).toBe(true);
    }
    expect(measure(1000, 100, 'careful').winRate).toBeGreaterThan(measure(1000, 100, 'reckless').winRate);
  });
});
