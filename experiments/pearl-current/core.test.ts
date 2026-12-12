import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cascade, findEasy, spell, squares } from './board.ts';
import { canSwitch, casts, current, opening, play, problem, restore, reward, route, start, switchRoute, type Dive } from './core.ts';

const words = new Set(readFileSync(new URL('./assets/words.txt', import.meta.url), 'utf8').trim().split(/\r?\n/));
const path = (text: string) => [...text].map(a => a.charCodeAt(0) - 65);
function sequence(s: Dive, steps: string) {
  for (const trace of steps.split(' ')) {
    const next = play(s, { kind: 'word', path: path(trace) }, words);
    expect(next).not.toBe(s);
    s = next;
  }
  return s;
}

describe('Tracing the reef', () => {
  it('allows identical letters on distinct tiles and rejects repeat tiles, jumps, short paths and repeat words', () => {
    const s = { ...start(1), letters: 'lookqitue' + 'x'.repeat(16) };
    expect(problem(s, [0, 1, 2, 3], words)).toBe('');
    expect(problem(s, [0, 1, 2, 1], words)).toMatch(/once/);
    expect(problem(s, [0, 2, 3], words)).toMatch(/neighbor/);
    expect(problem(s, [1, 2], words)).toMatch(/3 tiles/);
    expect(problem({ ...s, words: ['look'] }, [0, 1, 2, 3], words)).toMatch(/Already/);
    expect(spell(s.letters, [4, 8, 13])).toBe('quex');
    expect(problem(s, [12, 13, 14], words)).toMatch(/list/);
  });
  it('combines star starts, rare letters and reef bonuses while taking at most one pearl per site', () => {
    const s = { ...start(1), letters: 'qiz' + 'e'.repeat(22), star: 0, pearls: [1, 2, 2] };
    expect(reward(s, [0, 1, 2])).toMatchObject({ total: 10, word: 'quiz', pearls: 2, special: true, star: true });
    const next = play(s, { kind: 'word', path: [0, 1, 2] }, words);
    expect(next.pearls).toEqual([2]);
    expect(next.star).toBe(2);
    expect(next.score).toBe(10);
  });
  it('preserves upstream ordering in all directions and turns after reef five', () => {
    expect(cascade([12], 0)[12]).toBe(7);
    expect(cascade([12], 1)[12]).toBe(13);
    expect(cascade([12], 2)[12]).toBe(17);
    expect(cascade([12], 3)[12]).toBe(11);
    expect(cascade([12, 7], 0)[12]).toBe(2);
    const s = { ...start(1), reef: 5 };
    expect(current(sequence(s, 'OSMQLRV'))).toBe(1);
  });
  it('offers varied, playable openings and two distinct routes', () => {
    const boards = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const s = start(i);
      boards.add(s.letters);
      const easy = findEasy(s.letters, []);
      expect([...easy].filter(w => words.has(w)).length).toBeGreaterThanOrEqual(8);
      expect(s.letters).toHaveLength(squares.length);
      const depth = 1 + i % 9;
      expect(route(i, depth, true).bonus).not.toBe(route(i, depth, false).bonus);
    }
    expect(boards.size).toBe(100);
  });
  it('spends tools only for successful actions and keeps pearls anchored', () => {
    const s = start(1);
    expect(play(s, { kind: 'swap', a: 0, b: 0 }, words)).toBe(s);
    const next = play(s, { kind: 'swap', a: 0, b: 1 }, words);
    expect(next.letters.slice(0, 2)).toBe('ir');
    expect(next.pearls).toEqual(s.pearls);
    const stirred = play(next, { kind: 'stir' }, words);
    expect(stirred.tools).toBe(1);
    expect(stirred.letters).not.toBe(next.letters);
    const empty = play(stirred, { kind: 'stir' }, words);
    expect(play(empty, { kind: 'stir' }, words)).toBe(empty);
    expect(empty.words).toHaveLength(0);
  });
});

describe('Voyages', () => {
  it('lets players compare openings without farming tools, changing the draw or adding replay steps', () => {
    const initial = start(24);
    expect(switchRoute(initial)).toBe(initial);
    const cleared = sequence(initial, 'MNHB FLMSNH EJN ICBGA IONR GHCID OIJED BGCDJI WQRLFB VUPLK');
    const shallow = play(cleared, { kind: 'next', deep: false }, words);
    const deep = switchRoute(shallow);
    expect(deep).toEqual(play(cleared, { kind: 'next', deep: true }, words));
    expect(deep).toMatchObject({ tools: 4, score: 82, reef: 1, words: [], points: 0 });
    expect(deep.letters).not.toBe(shallow.letters);
    const saved = JSON.stringify({ version: 1, seed: deep.seed, log: deep.log, muted: false });
    expect(switchRoute(restore(saved, words).dive)).toEqual(shallow);
    expect(canSwitch(play(deep, { kind: 'swap', a: 0, b: 0 }, words))).toBe(true);
    for (const locked of [
      sequence(deep, 'PQRNOT'),
      play(deep, { kind: 'swap', a: 0, b: 1 }, words),
      play(deep, { kind: 'stir' }, words),
    ]) {
      expect(canSwitch(locked)).toBe(false);
      expect(switchRoute(locked)).toBe(locked);
    }
  });

  it('finishes ten reefs via the deep routes, including twins, and restores the same board from a versioned replay', () => {
    // One trace per word. A–Y enumerate board squares in reading order.
    const saved = [
      'MNHB FLMSNH EJN ICBGA IONR GHCID OIJED BGCDJI WQRLFB VUPLK',
      'PQRNOT BGHNS TOIDCBA XWRMH UVQM',
      'QMSY FLMIC DCB EJID FLMN XYSNO AFLRX CINT WRLP QVUP',
      'QRVU BGCI QLRX ABFGK IJN SXRMGC AFLM FKGC BGFLPV',
      'XWRSO QRX CHGK OSYT DINTY CHINST XSOID TNHIC IHGF KQLHC QKLP',
      'RVPLH JNHMLR WQLRV CGK DHGKPQ AFLQU TNMLK KGLRMN',
      'PVRNH HMIDJN RSYTO LHC AFKPU TSRN UVQRN ABG EDHGLM IMNR',
      'OJIDH UQWRLFB NSOJ WXSN KGHLFA DEJNH HCIJ HMGFB',
      'JNSWR QMIEJD GMNOSY BGFK ICG DJOSXY BFG PLFAG AGHLQPU',
      'XSONT YTON AGKL AGMQU HDCGA TOIDJ NMRXS UVP FBHD GCIH MINRXY',
    ];
    let s = start(24);
    for (const [i, steps] of saved.entries()) {
      if (i) {
        const preview = opening(s, true);
        s = switchRoute(play(s, { kind: 'next', deep: false }, words));
        expect(s).toMatchObject(preview);
      }
      expect(s.reef).toBe(i);
      expect(s.pearls.length - new Set(s.pearls).size).toBe(Math.floor(i / 3));
      s = sequence(s, steps);
      expect(s.phase).toBe(i === 9 ? 'won' : 'choice');
      expect(s.pearls).toHaveLength(0);
      if (i === 5) {
        const json = JSON.stringify({ version: 1, seed: s.seed, log: s.log, muted: true });
        expect(restore(json, words)).toEqual({ dive: s, muted: true, record: 0 });
      }
    }
    expect(s.score).toBe(1023);
    expect(s.longest).toBe('library');
    const final = JSON.stringify({ version: 1, seed: s.seed, log: s.log, muted: false, record: s.score });
    expect(restore(final, words)).toEqual({ dive: s, muted: false, record: 1023 });
    expect(play(s, { kind: 'next', deep: true }, words)).toBe(s);
    expect(start(24).score).toBe(0);
  });
  it('recovers from a failed reef without keeping its points and rejects corrupt saves', () => {
    const s = start(35);
    const lost = sequence(s, 'BHC DJI CIJ GMI CIJ EDC JOS HCD DCI HMI DHI RMH LHM');
    expect(lost.words).toHaveLength(casts);
    expect(lost.phase).toBe('lost');
    const retry = play(lost, { kind: 'retry' }, words);
    expect(switchRoute(retry)).toBe(retry);
    expect(retry).toMatchObject({ letters: s.letters, points: 0, words: [], retries: 1, score: 0 });
    expect(() => restore('broken', words)).toThrow();
    expect(() => restore(JSON.stringify({ version: 1, seed: 1, log: [{ kind: 'retry' }], muted: false }), words)).toThrow();
  });
});
