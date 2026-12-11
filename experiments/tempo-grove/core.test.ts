import { describe, expect, it } from 'vitest';
import { advance, exportScene, importScene, preset, presetNames, strikesBetween, swing } from './core.ts';

describe('deterministic mechanical score', () => {
  it('crosses exactly at the visible center and repeats after sixteen beats', () => {
    for (const name of presetNames) {
      const settings = preset(name);
      const events = strikesBetween(settings, 0, 16);
      expect(events).toHaveLength(settings.voices.reduce((sum, voice) => sum + voice.cycles * 2, 0));
      for (const event of events) expect(Math.abs(swing(settings, event.voice, event.beat))).toBeLessThan(1e-9);
      for (let voice = 0; voice < 5; voice++) expect(swing(settings, voice, 17.3)).toBeCloseTo(swing(settings, voice, 1.3), 10);
    }
  });
  it('has the same score across frame rates and boundary splits', () => {
    const settings = preset('Weave');
    const expected = strikesBetween(settings, 0, 160);
    let beat = 0;
    const actual = [];
    for (let frame = 0; frame < 6000; frame++) {
      const step = advance(settings, beat, 160 * 60 / settings.tempo / 6000);
      beat = step.beat;
      actual.push(...step.strikes);
    }
    expect(actual.map((event) => event.voice)).toEqual(expected.map((event) => event.voice));
    expect(actual.map((event) => event.beat)).toEqual(expected.map((event) => event.beat));
    const boundary = expected[0]!.beat;
    expect([...strikesBetween(settings, 0, boundary), ...strikesBetween(settings, boundary, 16)]).toEqual(strikesBetween(settings, 0, 16));
  });
  it('mutes only strikes; muted pendulums continue the mechanical pattern', () => {
    const settings = preset('Tide');
    const before = swing(settings, 2, 3);
    settings.voices[2]!.enabled = false;
    expect(strikesBetween(settings, 0, 16).some((event) => event.voice === 2)).toBe(false);
    expect(swing(settings, 2, 3)).toBe(before);
    expect(advance(settings, 4, 0)).toEqual({ beat: 4, strikes: [] });
    expect(() => advance(settings, 0, -1)).toThrow();
  });
  it('round-trips a complete edited scene and rejects corrupt or future formats', () => {
    const settings = preset('Spark');
    settings.voices[1]!.enabled = false;
    expect(importScene(exportScene(settings))).toEqual(settings);
    expect(() => importScene('{')).toThrow('valid JSON');
    expect(() => importScene(exportScene(settings).replace('"version": 1', '"version": 2'))).toThrow('version 1');
    expect(() => importScene(exportScene(settings).replace('"cycles": 4', '"cycles": 99'))).toThrow('invalid');
    expect(() => importScene(exportScene(settings).replace('"tempo": 116', '"tempo": null'))).toThrow('invalid');
    expect(() => importScene(' '.repeat(17_000))).toThrow('16 KB');
  });
});
