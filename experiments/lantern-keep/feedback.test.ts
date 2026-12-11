import { describe, expect, it } from 'vitest';
import { dissolveSeconds, flightSeconds, notesFor, projectileAt } from './feedback.ts';
import type { Cue } from './feedback.ts';
import type { Shot } from './core.ts';

describe('Lantern Keep presentation timing', () => {
  const shot: Shot = { id: 1, pad: 1, kind: 'prism', target: { x: 0, z: 1 }, age: 0, level: 1, impacts: [] };
  it('travels through an intermediate arc before impact, with a separate dissolve interval', () => {
    const start = projectileAt(shot, 0); const middle = projectileAt(shot, flightSeconds / 2); const end = projectileAt(shot, flightSeconds);
    expect(start.arrived).toBe(false); expect(middle.arrived).toBe(false); expect(end.arrived).toBe(true);
    expect(middle.x).toBeCloseTo((start.x + end.x) / 2);
    expect(middle.z).toBeCloseTo((start.z + end.z) / 2);
    expect(middle.y).toBeGreaterThan(start.y);
    expect(projectileAt(shot, 10)).toEqual(end);
    expect(dissolveSeconds).toBeGreaterThan(flightSeconds);
  });
  it('has restrained, distinct firing, impact, outcome, and control sounds', () => {
    const cues: Cue[] = ['ember', 'tide', 'prism', 'hit', 'death', 'leak', 'select', 'build', 'upgrade', 'sell', 'launch', 'pause', 'resume', 'speed', 'restart', 'view', 'target', 'reject', 'clear', 'win', 'lose'];
    for (const cue of cues) {
      const notes = notesFor(cue);
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.every((note) => note.volume <= .12 && note.hz > 0 && note.duration <= .5)).toBe(true);
    }
    expect(new Set(['ember', 'tide', 'prism', 'hit', 'death', 'speed'].map((cue) => JSON.stringify(notesFor(cue as Cue)))).size).toBe(6);
    expect(notesFor('ember', 0)).not.toEqual(notesFor('ember', 1));
  });
});
