import { describe, expect, it } from "vitest";
import { DURATION, readScene, settingsQuery, studies } from "./core.ts";
import {
  createPlayback,
  playbackForQuery,
  transitionPlayback,
} from "./playback.ts";

describe("production playback transitions with a controlled millisecond clock", () => {
  it("starts still, draws again from a finished study, and stops at the exact end", () => {
    const initial = createPlayback("", DURATION);
    expect(initial).toMatchObject({ time: 120, speed: 8, playing: false });
    const running = transitionPlayback(initial, { type: "play" }, 1_000);
    expect(running).toMatchObject({ time: 0, playing: true, startedAt: 1_000 });
    const halfway = transitionPlayback(running, { type: "tick" }, 8_500);
    expect(halfway).toMatchObject({ time: 60, playing: true });
    const finished = transitionPlayback(halfway, { type: "tick" }, 16_000);
    expect(finished).toMatchObject({ time: 120, playing: false });
    expect(transitionPlayback(finished, { type: "tick" }, 100_000).time).toBe(
      120,
    );
    expect(
      transitionPlayback(finished, { type: "play" }, 100_000),
    ).toMatchObject({ time: 0, playing: true });
  });

  it("pauses at the supplied clock, remains frozen, and resumes without counting the pause", () => {
    let state = transitionPlayback(
      createPlayback("?t=20", 20),
      { type: "play" },
      5_000,
    );
    state = transitionPlayback(state, { type: "pause" }, 6_250);
    expect(state).toMatchObject({ time: 30, playing: false });
    state = transitionPlayback(state, { type: "tick" }, 60_000);
    expect(state.time).toBe(30);
    state = transitionPlayback(state, { type: "play" }, 70_000);
    state = transitionPlayback(state, { type: "tick" }, 71_000);
    expect(state).toMatchObject({ time: 38, playing: true });
  });

  it("scrubs to the requested time, stops a moving pen, and continues from that point", () => {
    const running = transitionPlayback(
      createPlayback("", 0),
      { type: "play" },
      0,
    );
    const scrubbed = transitionPlayback(
      running,
      { type: "scrub", time: 72.3 },
      2_000,
    );
    expect(scrubbed).toMatchObject({ time: 72.3, playing: false });
    const resumed = transitionPlayback(scrubbed, { type: "play" }, 10_000);
    expect(
      transitionPlayback(resumed, { type: "tick" }, 11_000).time,
    ).toBeCloseTo(80.3);
    expect(
      transitionPlayback(running, { type: "scrub", time: -2 }, 0).time,
    ).toBe(0);
    expect(
      transitionPlayback(running, { type: "scrub", time: 900 }, 0).time,
    ).toBe(120);
    expect(
      transitionPlayback(running, { type: "scrub", time: NaN }, 0).time,
    ).toBe(0);
  });

  it("shows the complete drawing and stops for presets, reset, and individual setting changes", () => {
    for (const study of studies) {
      const source = new URLSearchParams(
        settingsQuery(study.settings),
      ).toString();
      const running = transitionPlayback(
        createPlayback(source, 120, 4),
        { type: "play" },
        0,
      );
      const reset = transitionPlayback(running, { type: "settings" }, 500);
      expect(reset).toMatchObject({
        source,
        time: 120,
        playing: false,
        speed: 4,
      });
      // The same selected preset must reset even when its URL does not change.
      expect(playbackForQuery(reset, source, 120)).toBe(reset);
      const changedQuery = new URLSearchParams(source);
      changedQuery.set("phase", "13");
      changedQuery.set("t", "120");
      const changedSource = changedQuery.toString();
      expect(readScene(changedSource).settings.phase).toBe(13);
      expect(playbackForQuery(reset, changedSource, 120)).toMatchObject({
        source: changedSource,
        time: 120,
        playing: false,
        speed: 4,
      });
    }
  });

  it("restores paused history snapshots in both directions, including an identical query", () => {
    const a = "?t=42.123";
    const b = "?t=78.5&ink=blue";
    let state = transitionPlayback(
      createPlayback(a, 42.123, 4),
      { type: "play" },
      0,
    );
    state = transitionPlayback(
      state,
      { type: "restore", source: b, time: readScene(b).time },
      1_000,
    );
    expect(state).toMatchObject({
      source: b,
      time: 78.5,
      playing: false,
      speed: 4,
    });
    state = transitionPlayback(
      state,
      { type: "restore", source: a, time: readScene(a).time },
      2_000,
    );
    expect(state).toMatchObject({ source: a, time: 42.123, playing: false });
    state = transitionPlayback(state, { type: "play" }, 3_000);
    state = transitionPlayback(
      state,
      { type: "restore", source: a, time: 42.123 },
      3_500,
    );
    expect(state).toMatchObject({ source: a, time: 42.123, playing: false });
    expect(transitionPlayback(state, { type: "tick" }, 100_000).time).toBe(
      42.123,
    );
  });

  it("presents a changed URL as its own paused snapshot before event synchronization", () => {
    const original = transitionPlayback(
      createPlayback("?t=0", 0, 1),
      { type: "play" },
      0,
    );
    expect(playbackForQuery(original, "?t=0", 0)).toBe(original);
    const query = "?x=6&y=2&phase=13&t=55.678&ink=plum";
    const scene = readScene(query);
    const restored = playbackForQuery(original, query, scene.time);
    expect(restored).toMatchObject({
      source: query,
      time: 55.678,
      playing: false,
      speed: 1,
    });
    expect(original).toMatchObject({ source: "?t=0", time: 0, playing: true });
    const shared = new URLSearchParams({
      ...settingsQuery(scene.settings),
      ink: scene.ink,
      t: restored.time.toFixed(3),
    });
    expect(readScene(shared.toString())).toEqual(scene);
  });

  it("pauses when hidden and does not advance or automatically resume during a long absence", () => {
    let state = transitionPlayback(
      createPlayback("", 0),
      { type: "play" },
      1_000,
    );
    state = transitionPlayback(state, { type: "hidden" }, 1_750);
    expect(state).toMatchObject({ time: 6, playing: false });
    state = transitionPlayback(state, { type: "hidden" }, 3_601_750);
    state = transitionPlayback(state, { type: "tick" }, 3_602_750);
    expect(state).toMatchObject({ time: 6, playing: false });
    state = transitionPlayback(state, { type: "play" }, 3_603_750);
    expect(transitionPlayback(state, { type: "tick" }, 3_604_750).time).toBe(
      14,
    );
  });

  it("changes playback speed without a jump and uses the new rate only after that instant", () => {
    let state = transitionPlayback(createPlayback("", 0), { type: "play" }, 0);
    state = transitionPlayback(state, { type: "speed", speed: 1 }, 500);
    expect(state).toMatchObject({ time: 4, speed: 1, playing: true });
    state = transitionPlayback(state, { type: "tick" }, 2_500);
    expect(state.time).toBe(6);
    state = transitionPlayback(state, { type: "speed", speed: 4 }, 3_000);
    expect(state.time).toBe(6.5);
    expect(transitionPlayback(state, { type: "tick" }, 4_000).time).toBe(10.5);
    state = transitionPlayback(state, { type: "pause" }, 4_000);
    state = transitionPlayback(state, { type: "speed", speed: 8 }, 10_000);
    expect(state).toMatchObject({ time: 10.5, speed: 8, playing: false });
  });

  it("does not revive a finished run on speed changes or rewind on stale clock samples", () => {
    let state = transitionPlayback(
      createPlayback("", 119),
      { type: "play" },
      1_000,
    );
    state = transitionPlayback(state, { type: "speed", speed: 1 }, 2_000);
    expect(state).toMatchObject({ time: 120, speed: 1, playing: false });
    state = transitionPlayback(state, { type: "play" }, 3_000);
    state = transitionPlayback(state, { type: "tick" }, 4_000);
    expect(transitionPlayback(state, { type: "tick" }, 3_500).time).toBe(1);
    expect(transitionPlayback(state, { type: "pause" }, NaN)).toMatchObject({
      time: 1,
      playing: false,
    });
  });
});
