import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deal, familiar, spell, traceWord } from './board.ts';
import { duration, pause, points, problem, restore, resume, score, start, submit, tick, value } from './core.ts';

const words = new Set(readFileSync(new URL('./assets/words.txt', import.meta.url), 'utf8').trim().split(/\r?\n/));
const letters = 'pearl' + 'otcas' + 'panin' + 'abjor' + 'zooes';

describe('90-second word hunt', () => {
  it('uses a varied and generous playable vocabulary, including ordinary noun plurals and base verbs', () => {
    const accepted = 'pearl sea water sun air tree tea inn fan jump run read write see swim eat fly listen find grow laugh play hide children feet mice geese men boxes books cats colour color ocean reef whale shark ship jellyfish otter octopus flower guitar pizza computer cold red saw';
    const rejected = 'nasa fbi cia atm usa dna html usb asap nyc ufo jpg radar scuba laser sonar wifi gps nfl nato london paris elizabeth tuesday monday jumped ran ate slept went swam written wrote did was are had is and but the she them this very happy tall loud slowly bright';
    for (const w of accepted.split(' ')) expect(words.has(w), w).toBe(true);
    for (const w of rejected.split(' ')) expect(words.has(w), w).toBe(false);
    expect(words.size).toBeGreaterThan(45_000);
    expect([...words].every(w => /^[a-z]{3,25}$/.test(w))).toBe(true);
  });

  it('pays the tile values and +2 for each letter after the third', () => {
    expect([...'abcdefghijklmnopqrstuvwxyz'].map(value)).toEqual([
      1, 3, 3, 2, 1, 4, 2, 4, 1, 8, 5, 1, 3, 1, 1, 3, 10, 1, 1, 1, 1, 4, 4, 8, 4, 10,
    ]);
    expect(points('tea')).toBe(3);
    expect(points('quiz')).toBe(24);
    expect(points('pearl')).toBe(11);
    expect(points('jacket')).toBe(25);
  });

  it('keeps all 25 letters and permits no word or tile reuse within its scope', () => {
    const round = start(letters, 0);
    expect(problem(round, [0, 1], words)).toMatch(/3/);
    expect(problem(round, [0, 1, 0], words)).toMatch(/once/);
    expect(problem(round, [4, 5, 6], words)).toMatch(/neighbor/);
    expect(problem(round, [0, 1, 7], words)).toMatch(/noun/);
    expect(problem(round, [20, 21, 22], words)).toBe('');
    const pearl = submit(round, [0, 1, 2, 3, 4], words, 5_000).round;
    const duplicate = submit(pearl, [0, 1, 2, 3, 4], words, 10_000);
    expect(duplicate.error).toMatch(/Already/);
    expect(duplicate.round.words).toEqual(['pearl']);
    const pear = submit(duplicate.round, [0, 1, 2, 3], words, 15_000).round;
    expect(pear.letters).toBe(letters);
    expect(score(pear)).toBe(19);
    expect(pear.remaining).toBe(75_000);
  });

  it('stops exactly at the deadline even if a timer callback has not fired', () => {
    const round = start(letters, 7_000);
    const path = [0, 1, 2, 3, 4];
    expect(submit(round, path, words, 96_999).round.words).toEqual(['pearl']);
    const late = submit(round, path, words, 97_000).round;
    expect(late.remaining).toBe(0);
    expect(late.words).toEqual([]);
    expect(resume(late, 108_000)).toEqual(late);
    expect(tick(round, 1_000_000)).toEqual(late);
    expect(start(letters, 108_000).remaining).toBe(duration);
  });

  it('freezes interrupted play and restores only valid saves, with no running clock', () => {
    const played = submit(start(letters, 10), [0, 1, 2, 3], words, 1_010).round;
    const r = pause(played, 5_010);
    expect(submit(r, [0, 1, 2, 3, 4], words, 20_000).round).toEqual(r);
    expect(tick(resume(r, 55_010), 60_010).remaining).toBe(80_000);
    const load = (patch = {}) => restore(JSON.stringify({
      version: 2, round: { ...played, ...patch }, best: 80, most: 7, muted: true,
    }), words);
    expect(load().round).toEqual({ ...played, since: null });
    for (const patch of [{ remaining: 100_000 }, { letters: 'zzz' }, { words: ['pear', 'pear'] }, { words: ['rocket'] }]) {
      expect(() => load(patch)).toThrow();
    }
  });

  it('finds paths with alternate starting letters and no illegal turns', () => {
    const board = 'apear' + 'axxxx' + 'xxxxx'.repeat(3);
    expect(traceWord(board, 'pear')).toEqual([1, 2, 3, 4]);
    expect(traceWord(board, 'ape')).toEqual([0, 1, 2]);
    expect(traceWord(board, 'peep')).toBeUndefined();
    expect(traceWord('axaab' + 'xxxxx'.repeat(4), 'aab')).toEqual([2, 3, 4]);
  });

  it('deals repeatable, varied boards with enough accessible words and a useful rare letter', () => {
    const grids = new Set<string>();
    for (let i = 1; i <= 50; i++) {
      const board = deal(i);
      expect(board).toHaveLength(25);
      expect(board).toBe(deal(i));
      grids.add(board);
      const options = familiar(board);
      expect(options.length).toBeGreaterThanOrEqual(15);
      expect(options.some(w => /[jqxz]/.test(w))).toBe(true);
      let round = start(board, 0);
      for (const word of options) {
        const path = traceWord(board, word)!;
        expect(spell(board, path)).toBe(word);
        const result = submit(round, path, words, round.words.length * 1000);
        expect(result.error, word).toBe('');
        round = result.round;
      }
      expect(round.letters).toBe(board);
      expect(round.words).toEqual(options);
    }
    expect(grids.size).toBe(50);
  });
});
