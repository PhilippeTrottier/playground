export const palettes = ['opal', 'lagoon', 'ember'] as const;
export type Palette = (typeof palettes)[number];
export interface Scene {
  palette: Palette;
  seed: number;
  speed: number;
  scale: number;
  time: number;
  still: boolean;
}

export function bounded(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

export function readScene(query: string): Scene {
  const params = new URLSearchParams(query);
  const palette = params.get('palette');
  return {
    palette: palettes.find((item) => item === palette) ?? 'opal',
    seed: Math.floor(bounded(params.get('seed'), 42, 1, 999_999)),
    speed: bounded(params.get('speed'), 0.65, 0.1, 2),
    scale: bounded(params.get('scale'), 1, 0.6, 1.8),
    time: bounded(params.get('t'), 12, 0, 10_000),
    still: params.get('still') === '1',
  };
}

export function drawingSize(width: number, height: number, pixelRatio: number, quality = 1): [number, number] {
  const ratio = Math.min(Math.max(pixelRatio, 1), 1.5) * quality;
  const pixels = Math.max(1, width * height * ratio * ratio);
  const budget = Math.min(1, Math.sqrt(1_400_000 / pixels));
  return [
    Math.max(1, Math.round(width * ratio * budget)),
    Math.max(1, Math.round(height * ratio * budget)),
  ];
}

export function nextQuality(quality: number, averageMs: number): number {
  if (averageMs > 22) return Math.max(0.45, quality * Math.sqrt(17 / averageMs));
  if (averageMs < 17) return Math.min(1, quality + 0.04);
  return quality;
}

export function nextTime(time: number, seconds: number, speed: number): number {
  return (time + Math.max(0, Math.min(seconds, 0.05)) * speed) % 10_000;
}
