import { describe, expect, it } from 'vitest';
import { activeMood, advanceMotion, approachWeather, clockLabel, defaults, moods, paletteAt, rainDrop, readWeather, weatherDescription, weatherQuery, wrap } from './core.ts';

describe('portable weather', () => {
  it('round-trips every composed mood and identifies custom weather', () => {
    for (const mood of moods) {
      const restored = readWeather(new URLSearchParams(weatherQuery(mood.weather)).toString());
      expect(restored).toEqual(mood.weather);
      expect(activeMood(restored)).toBe(mood.id);
    }
    expect(activeMood({ ...defaults, wind: 87 })).toBeUndefined();
  });

  it('rejects absent and malformed values, clamps bounds, and quantizes time', () => {
    expect(readWeather('')).toEqual(defaults);
    expect(readWeather('?hour=&rain=NaN&cloud=Infinity&wind=bad')).toEqual(defaults);
    expect(readWeather('?hour=30&cloud=-7&rain=120&wind=33.4')).toEqual({ hour: 24, cloud: 0, rain: 100, wind: 33 });
    expect(readWeather('?hour=7.26')).toEqual({ ...defaults, hour: 7.5 });
    expect(readWeather('?hour=-3')).toEqual({ ...defaults, hour: 0 });
  });

  it('labels midnight and half-hour steps correctly', () => {
    expect(clockLabel(0)).toBe('00:00');
    expect(clockLabel(24)).toBe('00:00');
    expect(clockLabel(16.5)).toBe('16:30');
    expect(weatherDescription({ hour: 21, cloud: 100, rain: 80, wind: 90 })).toBe('Night, steady rain, a lively wind.');
    expect(weatherDescription({ hour: 7.5, cloud: 18, rain: 0, wind: 15 })).toBe('Morning, clear spells, quiet air.');
  });
});

describe('bounded animation', () => {
  it('freezes time and a gust while paused, and decays a complete gust when played', () => {
    const start = { time: 12, gust: 1 };
    expect(advanceMotion(start, 0.03, false)).toBe(start);
    let motion = start;
    for (let index = 0; index < 100; index++) motion = advanceMotion(motion, 0.03, true);
    expect(motion.time).toBeCloseTo(15);
    expect(motion.gust).toBe(0);
  });

  it('does not jump on resume or accept invalid elapsed time', () => {
    const start = { time: 12, gust: 1 };
    expect(advanceMotion(start, 600, true).time).toBeCloseTo(12.05);
    expect(advanceMotion(start, NaN, true)).toBe(start);
    expect(advanceMotion(start, -2, true)).toBe(start);
    expect(advanceMotion(start, 0, true)).toBe(start);
  });

  it('keeps deterministic rain within the render envelope across extreme conditions', () => {
    expect(wrap(-1, 10)).toBe(9);
    for (const wind of [0, 35, 100, 130]) {
      for (const time of [0, 0.5, 50, 10000]) {
        for (let index = 0; index < 210; index++) {
          const drop = rainDrop(index, time, wind);
          expect(drop).toEqual(rainDrop(index, time, wind));
          expect(drop.x).toBeGreaterThanOrEqual(-100);
          expect(drop.x).toBeLessThan(1100);
          expect(drop.y).toBeGreaterThanOrEqual(-80);
          expect(drop.y).toBeLessThan(720);
          expect(drop.length).toBeGreaterThanOrEqual(13);
          expect(drop.length).toBeLessThan(29);
          expect(drop.dx).toBeGreaterThanOrEqual(2);
        }
      }
    }
    expect(rainDrop(3, 0, 0).dx).toBeLessThan(rainDrop(3, 0, 100).dx);
  });
});

describe('light across a complete day', () => {
  it('has full night at midnight, daylight at noon, and intermediate twilight', () => {
    expect(paletteAt({ ...defaults, hour: 0 }).night).toBe(1);
    expect(paletteAt({ ...defaults, hour: 12 }).night).toBe(0);
    expect(paletteAt({ ...defaults, hour: 19.5 }).night).toBeGreaterThan(0);
    expect(paletteAt({ ...defaults, hour: 19.5 }).night).toBeLessThan(1);
    expect(paletteAt({ ...defaults, hour: 24 })).toEqual(paletteAt({ ...defaults, hour: 0 }));
  });

  it('produces valid finite colors for every supported time and sky extreme', () => {
    for (let hour = 0; hour <= 24; hour += 0.5) {
      for (const cloud of [0, 100]) {
        const palette = paletteAt({ ...defaults, hour, cloud });
        for (const value of Object.values(palette)) {
          if (typeof value === 'number') {
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(1);
          } else if (typeof value === 'string') {
            expect(value).toMatch(/^rgb\(\d+,\d+,\d+\)$/);
            for (const channel of value.match(/\d+/g) ?? []) {
              expect(Number(channel)).toBeGreaterThanOrEqual(0);
              expect(Number(channel)).toBeLessThanOrEqual(255);
            }
          }
        }
      }
    }
  });
});

describe('continuous weather and touch responses', () => {
  it('approaches a new weather front equally at 60 Hz and 120 Hz without overshooting', () => {
    const target = { hour: 23, cloud: 5, rain: 0, wind: 8 };
    const run = (rate: number) => {
      let weather = defaults;
      for (let index = 0; index < rate; index++) weather = approachWeather(weather, target, 1 / rate);
      return weather;
    };
    const sixty = run(60);
    const faster = run(120);
    for (const key of ['hour', 'cloud', 'rain', 'wind'] as const) {
      expect(sixty[key]).toBeCloseTo(faster[key], 8);
      expect(sixty[key]).toBeGreaterThanOrEqual(Math.min(defaults[key], target[key]));
      expect(sixty[key]).toBeLessThanOrEqual(Math.max(defaults[key], target[key]));
    }
    expect(approachWeather(defaults, target, NaN)).toEqual(defaults);
  });

  it('shows intermediate ripple growth, freezes it on pause, and removes expired rings', () => {
    const start = { time: 10, gust: 0, ripples: [{ x: 870, y: 530, age: 0 }] };
    expect(advanceMotion(start, 0.03, false)).toBe(start);
    const next = advanceMotion(start, 0.03, true);
    expect(next.ripples?.[0]?.age).toBeCloseTo(0.03);
    expect(next.ripples?.[0]?.x).toBe(870);
    let end = next;
    for (let index = 0; index < 100; index++) end = advanceMotion(end, 0.03, true);
    expect(end.ripples).toEqual([]);
  });
});