export interface Weather {
  hour: number;
  cloud: number;
  rain: number;
  wind: number;
}

export const defaults: Weather = { hour: 16.5, cloud: 60, rain: 48, wind: 35 };
export const moods = [
  { id: 'sunbreak', name: 'Sunbreak', icon: '☀', note: 'Warm light, unhurried air', weather: { hour: 7.5, cloud: 18, rain: 0, wind: 15 } },
  { id: 'shower', name: 'Passing rain', icon: '☂', note: 'A shower across the bay', weather: defaults },
  { id: 'storm', name: 'Squall', icon: '≋', note: 'Heavy rain and bending trees', weather: { hour: 18.5, cloud: 100, rain: 95, wind: 90 } },
  { id: 'clear-night', name: 'Clear night', icon: '✧', note: 'Stars, lamplight and calm water', weather: { hour: 23, cloud: 5, rain: 0, wind: 8 } },
  { id: 'blue-hour', name: 'Blue hour', icon: '☾', note: 'The last light in the windows', weather: { hour: 20.5, cloud: 32, rain: 8, wind: 28 } },
] as const;

function readNumber(params: URLSearchParams, key: string, fallback: number, max: number, step = 1): number {
  const value = params.get(key);
  if (value === null || value.trim() === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(Math.min(max, Math.max(0, number)) / step) * step : fallback;
}

export function readWeather(query: string): Weather {
  const params = new URLSearchParams(query);
  return {
    hour: readNumber(params, 'hour', defaults.hour, 24, 0.5),
    cloud: readNumber(params, 'cloud', defaults.cloud, 100),
    rain: readNumber(params, 'rain', defaults.rain, 100),
    wind: readNumber(params, 'wind', defaults.wind, 100),
  };
}

export function weatherQuery(weather: Weather): Record<string, string> {
  return Object.fromEntries(Object.entries(weather).map(([key, value]) => [key, String(value)]));
}

export function activeMood(weather: Weather): string | undefined {
  return moods.find((mood) => Object.entries(weather).every(([key, value]) => mood.weather[key as keyof Weather] === value))?.id;
}

export function clockLabel(hour: number): string {
  const minutes = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function weatherDescription(weather: Weather): string {
  const light = weather.hour >= 6 && weather.hour < 10 ? 'Morning' : weather.hour >= 10 && weather.hour < 18 ? 'Afternoon' : weather.hour >= 18 && weather.hour < 21 ? 'Evening' : 'Night';
  const rain = weather.rain > 65 ? 'steady rain' : weather.rain > 15 ? 'passing rain' : weather.rain > 0 ? 'a little drizzle' : weather.cloud > 65 ? 'cloudy skies' : 'clear spells';
  const wind = weather.wind > 65 ? 'a lively wind' : weather.wind > 20 ? 'a soft breeze' : 'quiet air';
  return `${light}, ${rain}, ${wind}.`;
}

export function randomAt(index: number, salt = 0): number {
  const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function wrap(value: number, span: number): number {
  return ((value % span) + span) % span;
}

export function rainDrop(index: number, time: number, wind: number): { x: number; y: number; dx: number; length: number } {
  return {
    x: wrap(randomAt(index, 2) * 1200 + time * (wind * 1.6 + 10), 1200) - 100,
    y: wrap(randomAt(index, 3) * 800 + time * (380 + randomAt(index, 5) * 180), 800) - 80,
    dx: 2 + wind * 0.18,
    length: 13 + randomAt(index, 6) * 16,
  };
}

export interface Ripple { x: number; y: number; age: number }

export interface Motion {
  time: number;
  gust: number;
  ripples?: Ripple[];
}

/** Bounded frame time avoids a jump after returning from a hidden tab. */
export function advanceMotion(motion: Motion, seconds: number, playing: boolean): Motion {
  if (!playing || !Number.isFinite(seconds) || seconds <= 0) return motion;
  const delta = Math.min(0.05, seconds);
  return {
    ...motion,
    time: motion.time + delta,
    gust: Math.max(0, motion.gust - delta / 2.2),
    ...(motion.ripples ? {
      ripples: motion.ripples.map((ripple) => ({ ...ripple, age: ripple.age + delta })).filter((ripple) => ripple.age < 2.8),
    } : {}),
  };
}

export interface Palette {
  skyTop: string;
  skyBottom: string;
  mountain: string;
  farMountain: string;
  sea: string;
  seaLight: string;
  land: string;
  landLight: string;
  leaves: string;
  leavesLight: string;
  cloud: string;
  night: number;
  twilight: number;
}

/** Exponential approach is independent of refresh rate and safe during rapid edits. */
export function approachWeather(current: Weather, target: Weather, seconds: number): Weather {
  const amount = Number.isFinite(seconds) ? 1 - Math.exp(-Math.min(0.05, Math.max(0, seconds)) * 5) : 0;
  return {
    hour: current.hour + (target.hour - current.hour) * amount,
    cloud: current.cloud + (target.cloud - current.cloud) * amount,
    rain: current.rain + (target.rain - current.rain) * amount,
    wind: current.wind + (target.wind - current.wind) * amount,
  };
}

type Color = readonly [number, number, number];
function mix(a: Color, b: Color, amount: number): string {
  return `rgb(${a.map((value, index) => Math.round(value + ((b[index] ?? value) - value) * amount)).join(',')})`;
}

export function paletteAt(weather: Weather): Palette {
  const night = weather.hour < 5 ? 1 : weather.hour < 8 ? (8 - weather.hour) / 3 : weather.hour < 18 ? 0 : Math.min(1, (weather.hour - 18) / 3.5);
  const twilight = Math.max(0, 1 - Math.min(Math.abs(weather.hour - 7), Math.abs(weather.hour - 18.5)) / 2.5);
  const overcast = weather.cloud / 100 * (0.4 + weather.rain / 100 * 0.6);
  return {
    skyTop: mix([106 - 20 * overcast, 192 - 38 * overcast, 199 - 12 * overcast], [30, 40, 82], night),
    skyBottom: mix([255, 222 - 25 * overcast, 166 - 5 * overcast], [101, 104, 146], night),
    mountain: mix([112, 150, 158], [57, 67, 109], night),
    farMountain: mix([153, 174, 173], [78, 82, 124], night),
    sea: mix([46, 137, 155], [37, 65, 102], night),
    seaLight: mix([113, 191, 187], [92, 114, 153], night),
    land: mix([73, 119, 98], [37, 62, 75], night),
    landLight: mix([136, 169, 101], [65, 91, 91], night),
    leaves: mix([38, 102, 88], [31, 55, 68], night),
    leavesLight: mix([103, 151, 96], [55, 81, 87], night),
    cloud: mix([244 - overcast * 65, 237 - overcast * 50, 216 - overcast * 25], [121, 127, 157], night),
    night,
    twilight,
  };
}
