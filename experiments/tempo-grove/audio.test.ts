import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chimes } from './audio.ts';

afterEach(() => { vi.unstubAllGlobals(); });

describe('user-initiated chime lifecycle', () => {
  it('stays silent until enabled, bounds the note tail, mutes and cleans up', async () => {
    const oscillators: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; onended: (() => void) | null }[] = [];
    const resumed = vi.fn().mockResolvedValue(undefined);
    const closed = vi.fn().mockResolvedValue(undefined);
    const created = vi.fn();
    class AudioStub {
      currentTime = 10;
      state = 'running';
      destination = {};
      resume = resumed;
      close = closed;
      constructor() { created(); }
      createGain() {
        return {
          gain: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(), disconnect: vi.fn(),
        };
      }
      createOscillator() {
        const oscillator = {
          type: 'sine', frequency: { value: 0 }, connect: vi.fn(), disconnect: vi.fn(),
          start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null,
        };
        oscillators.push(oscillator);
        return oscillator;
      }
    }
    vi.stubGlobal('AudioContext', AudioStub);
    const chimes = new Chimes();
    chimes.strike(0);
    expect(created).not.toHaveBeenCalled();
    await chimes.enable();
    expect(resumed).toHaveBeenCalledOnce();
    chimes.strike(0);
    expect(oscillators).toHaveLength(2);
    expect(oscillators[0]!.stop).toHaveBeenCalledWith(11.55);
    chimes.mute();
    expect(oscillators[0]!.stop).toHaveBeenCalledTimes(2);
    chimes.strike(3);
    expect(oscillators).toHaveLength(2);
    oscillators[0]!.onended!();
    expect(oscillators[0]!.disconnect).toHaveBeenCalledOnce();
    await chimes.enable();
    chimes.strike(4);
    expect(oscillators).toHaveLength(4);
    chimes.dispose();
    expect(closed).toHaveBeenCalledOnce();
    await chimes.enable();
    chimes.strike(4);
    expect(oscillators).toHaveLength(4);
  });
});
