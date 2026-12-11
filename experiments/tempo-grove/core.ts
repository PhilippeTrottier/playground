export const colors = ['#f45b72', '#ffb52e', '#31c6bb', '#6586f6', '#b183e8'];
export const notes = [
  { name: 'C4', hz: 261.6256 }, { name: 'D4', hz: 293.6648 },
  { name: 'E4', hz: 329.6276 }, { name: 'G4', hz: 391.9954 },
  { name: 'A4', hz: 440 }, { name: 'C5', hz: 523.2511 },
  { name: 'D5', hz: 587.3295 }, { name: 'E5', hz: 659.2551 },
];
export interface Voice { note: number; cycles: number; offset: number; enabled: boolean }
export interface Settings { tempo: number; spread: number; voices: Voice[] }
export interface Strike { voice: number; beat: number }
export const presetNames = ['Tide', 'Weave', 'Spark'] as const;
export type PresetName = typeof presetNames[number];
const arrangements: Record<PresetName, { tempo: number; cycles: number[]; offsets: number[]; pitches: number[] }> = {
  Tide: { tempo: 72, cycles: [2, 3, 4, 3, 2], offsets: [0, 1, 2, 3, 4], pitches: [0, 2, 3, 4, 5] },
  Weave: { tempo: 92, cycles: [3, 4, 5, 4, 3], offsets: [0, 0, 2, 0, 4], pitches: [0, 1, 2, 4, 6] },
  Spark: { tempo: 116, cycles: [4, 5, 6, 3, 4], offsets: [0, 2, 4, 6, 1], pitches: [2, 3, 5, 6, 7] },
};
export function preset(name: PresetName): Settings {
  const item = arrangements[name];
  return { tempo: item.tempo, spread: 27, voices: item.cycles.map((cycles, index) => ({ cycles, note: item.pitches[index]!, offset: item.offsets[index]!, enabled: true })) };
}
export function swing(settings: Settings, voice: number, beat: number): number {
  const item = settings.voices[voice]!;
  return Math.cos(Math.PI * 2 * (beat * item.cycles / 16 + item.offset / 8)) * settings.spread * Math.PI / 180;
}
// The interval is open at the start and closed at the end. Splitting time into
// display frames therefore never duplicates a strike at an exact boundary.
export function strikesBetween(settings: Settings, start: number, end: number): Strike[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || end - start > 256) throw new Error('Invalid strike interval.');
  const events: Strike[] = [];
  settings.voices.forEach((voice, index) => {
    if (!voice.enabled) return;
    const first = (start * voice.cycles / 16 + voice.offset / 8 - .25) * 2;
    let crossing = Math.floor(first + 1e-9) + 1;
    for (;;) {
      const beat = ((crossing / 2 + .25) - voice.offset / 8) * 16 / voice.cycles;
      if (beat > end + 1e-9) break;
      events.push({ voice: index, beat });
      crossing++;
    }
  });
  return events.sort((a, b) => a.beat - b.beat || a.voice - b.voice);
}
export function advance(settings: Settings, beat: number, seconds: number): { beat: number; strikes: Strike[] } {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 60) throw new Error('Advance must be between zero and sixty seconds.');
  const next = beat + seconds * settings.tempo / 60;
  return { beat: next, strikes: strikesBetween(settings, beat, next) };
}
export function exportScene(settings: Settings): string {
  return JSON.stringify({ format: 'tempo-grove', version: 1, settings }, null, 2);
}
function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function importScene(text: string): Settings {
  if (text.length > 16_384) throw new Error('Choose a Tempo grove scene smaller than 16 KB.');
  let data: unknown;
  try { data = JSON.parse(text) as unknown; } catch { throw new Error('This file is not valid JSON.'); }
  if (!record(data) || data['format'] !== 'tempo-grove' || data['version'] !== 1) throw new Error('Choose a version 1 Tempo grove scene.');
  const settings = data['settings'];
  if (!record(settings) || !integer(settings['tempo'], 50, 140) || !integer(settings['spread'], 12, 34) || !Array.isArray(settings['voices']) || settings['voices'].length !== 5) throw new Error('The scene has invalid tempo, swing, or pendulums.');
  const voices = settings['voices'].map((item: unknown): Voice => {
    if (!record(item) || !integer(item['note'], 0, notes.length - 1) || !integer(item['cycles'], 1, 6) || !integer(item['offset'], 0, 7) || typeof item['enabled'] !== 'boolean') throw new Error('A pendulum has an invalid note, speed, offset, or mute setting.');
    return { note: item['note'], cycles: item['cycles'], offset: item['offset'], enabled: item['enabled'] };
  });
  return { tempo: settings['tempo'], spread: settings['spread'], voices };
}
