import { describe, expect, it } from 'vitest';
import { fly, key, readBoard, replay, start } from './core.ts';
import { boardAt, chapters, perChapter, total } from './journey.ts';
import { groves } from './groves.ts';
import { route } from './solver.ts';
import { blank, decode, load, record, save, slot, unavailable, visit } from './save.ts';

describe('gliding', () => {
  it('does not light on a flyover, but a second moth provides a stop', () => {
    const b = readBoard('Aa./.B./...');
    expect(fly(b, start(b), 1)).toMatchObject({ moths: [2,4], lit: 0 });
    expect(replay(b,[5,4,1])?.at(-1)).toMatchObject({ moths: [1,2], lit: 1 });
    expect(replay(b,[5,4,1,3])).toBeUndefined();
    expect(fly(b, start(b), 3)).toMatch(/hedge/);
    expect(replay(b,[4,1])).toBeUndefined();
  });

  it('preserves light after departure and respects the order of numbered flowers', () => {
    const b = readBoard('!a.a/.../A..');
    expect(replay(b,[1,0])?.at(-1)?.lit).toBe(0);
    expect(replay(b,[1,0,3,1])?.at(-1)?.lit).toBe(3);
    expect(replay(b,[0,2])?.at(-1)?.lit).toBe(1);
    expect(replay(readBoard('Ab./.#B/a..'),[4,7])?.at(-1)?.lit).toBe(1);
  });

  it('traces both wells and the turn, refusing endless currents', () => {
    const b = readBoard('AO../..../.Ov./..a.');
    const trail: number[] = [];
    expect(fly(b, start(b),1,trail)).toMatchObject({ lit: 1 });
    expect(trail).toEqual([1,9,10,14]);
    const loop = readBoard('A.v/a../..^');
    expect(fly(loop,start(loop),1)).toMatch(/Endless/);
  });

  it('toggles on successful flights, even with a moth on a shutter', () => {
    const b = readBoard('A-#/.+./..a');
    expect(replay(b,[1])?.at(-1)).toMatchObject({ phase: 1, moths: [1] });
    expect(replay(b,[1,2])?.at(-1)).toMatchObject({ phase: 0, moths: [7] });
    expect(replay(b,[1,2,0])).toBeUndefined();
  });

  it('requires runway to break a shell and never breaks one through a blocked crossing', () => {
    const b = readBoard('A.*a/..../..../....');
    expect(replay(b,[1])?.at(-1)).toMatchObject({ broken: 1, moths: [1] });
    expect(replay(b,[1,1])?.at(-1)?.lit).toBe(1);
    const near = readBoard('A*a/.../...');
    expect(fly(near,start(near),1)).toMatch(/space/);
    const wells = readBoard('A.O./.O*a/..../....');
    expect(replay(wells,[1])?.at(-1)).toMatchObject({ broken: 0, moths: [1] });
  });

  it('requires a keeper for every ring and remembers whose turn follows a reload', () => {
    const watch = readBoard('A.x/.../B.y');
    expect(replay(watch,[1,3])?.at(-1)?.lit).toBe(0);
    expect(replay(watch,[1,5])?.at(-1)?.lit).toBe(3);
    const relay = readBoard('~A.a/.../B.b');
    const landing = replay(relay,[1])!.at(-1)!;
    expect(fly(relay,landing,3)).toMatch(/turn/);
    expect(replay(relay,decode('15'))?.at(-1)?.lit).toBe(3);
    expect(route(relay,landing)).toMatchObject({ steps: [5] });
  });

  it('distinguishes a dead end from a bounded search', () => {
    const stuck = readBoard('A#./#a#/..#');
    expect(route(stuck,start(stuck))).toBe('stuck');
    expect(route(boardAt(0),start(boardAt(0)),1)).toBe('limit');
  });
});

describe('journey', () => {
  it('plays through every garden and recovers at each chapter break', () => {
    expect(new Set(groves.flat()).size).toBe(total);
    expect(groves).toHaveLength(chapters.length);
    let log = blank();
    const lengths = [];
    const intervals = [0,0,0,0];
    for (let index = 0; index < total; index++) {
      expect(log.index).toBe(index);
      const b = boardAt(index);
      const result = route(b,start(b));
      if (typeof result === 'string') throw Error(`Garden ${index}: ${result}`);
      const { steps } = result;
      const path = replay(b, steps)!;
      expect(path.at(-1)?.lit).toBe(b.all);
      // Reproduce the pacing sample. Each flower contributes only its first light.
      let seen = 0, last = 0;
      path.forEach((state, step) => {
        if (!(state.lit & ~seen)) return;
        const bin = Math.min(3,Math.floor((step - last - 1)/2));
        intervals[bin] = intervals[bin]! + 1;
        last = step;
        seen |= state.lit;
      });
      expect(new Set(path.map(key)).size).toBe(path.length);
      expect(new Set(steps.map(m => m >> 2)).size).toBe(b.starts.length);
      const code = steps.map(m => m.toString(12)).join('');
      log = record(log,code,true);
      expect(log.best).toHaveLength(index+1);
      lengths.push(steps.length);
      if ((index+1) % perChapter === 0) {
        const storage = memory();
        save(log,false,() => storage);
        log = load(() => storage).data;
        expect(replay(b,decode(log.moves))?.at(-1)?.lit).toBe(b.all);
      }
      if (index+1 < total) log = visit(log,index+1);
    }
    expect(lengths.reduce((sum,n) => sum+n,0)).toBe(2475);
    expect(intervals).toEqual([105,102,95,164]);
    expect(log.best).toEqual(lengths);
  }, 20_000);

  it('keeps the unfinished garden when replaying an earlier one', () => {
    const first = record(blank(),'12',true);
    const partial = record(visit(first,1),'32',false);
    expect(visit(partial,3)).toEqual(partial);
    const revisit = record(visit(partial,0),'0312',true);
    expect(revisit.best).toEqual([2]);
    expect(visit(revisit,1)).toEqual(partial);
  });

  it('restores the backup, rejects impossible records and handles denied storage', () => {
    const storage = memory();
    const get = () => storage;
    const partial = record(blank(),'1',false);
    expect(save(partial,false,get)).toBe(true);
    expect(save(record(partial,'12',true),false,get)).toBe(true);
    storage.setItem(slot,'{');
    expect(load(get).data).toEqual(partial);
    save(blank(),true,get);
    for (const patch of [{moves:'a'}, {moves:'12x'}, {moves:'12'}, {index:total}, {best:['bad']}, {version:2}]) {
      storage.setItem(slot,JSON.stringify({ ...blank(), ...patch }));
      expect(load(get).warning).toContain('Damaged');
    }
    const denied = () => { throw Error('denied'); };
    expect(save(partial,false,denied)).toBe(false);
    expect(load(denied).warning).toBe(unavailable);
  });
});

function memory(): Storage {
  const data = new Map<string,string>();
  return {
    setItem: (k,v) => { data.set(k,v); },
    getItem: k => data.get(k) ?? null,
    removeItem: k => { data.delete(k); },
    key: n => [...data.keys()][n] ?? null,
    get length() { return data.size; },
    clear: () => data.clear(),
  };
}
