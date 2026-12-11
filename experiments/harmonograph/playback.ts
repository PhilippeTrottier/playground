import { advanceTime, boundedTime, DURATION } from "./core.ts";

export const playbackSpeeds = [1, 4, 8] as const;
export type PlaybackSpeed = (typeof playbackSpeeds)[number];

/** Time is a simulated-second anchor; startedAt is its supplied monotonic clock in milliseconds. */
export interface Playback {
  source: string;
  time: number;
  startedAt: number;
  playing: boolean;
  speed: PlaybackSpeed;
}

export type PlaybackAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "tick" }
  | { type: "hidden" }
  | { type: "scrub"; time: number }
  | { type: "settings" }
  | { type: "restore"; source: string; time: number }
  | { type: "speed"; speed: PlaybackSpeed };

export function createPlayback(
  source: string,
  time: number,
  speed: PlaybackSpeed = 8,
): Playback {
  return {
    source,
    time: boundedTime(time),
    startedAt: 0,
    playing: false,
    speed,
  };
}

function sample(state: Playback, now: number): Playback {
  const startedAt = Number.isFinite(now)
    ? Math.max(state.startedAt, now)
    : state.startedAt;
  const time = state.playing
    ? advanceTime(state.time, (startedAt - state.startedAt) / 1000, state.speed)
    : state.time;
  return {
    ...state,
    time,
    startedAt,
    playing: state.playing && time < DURATION,
  };
}

/** The UI and headless tests submit these same actions; no wall clock or animation API is read here. */
export function transitionPlayback(
  state: Playback,
  action: PlaybackAction,
  now: number,
): Playback {
  switch (action.type) {
    case "tick":
      return sample(state, now);
    case "play":
      if (state.playing) return sample(state, now);
      return {
        ...state,
        time: state.time >= DURATION ? 0 : state.time,
        startedAt: Number.isFinite(now) ? Math.max(0, now) : 0,
        playing: true,
      };
    case "pause":
    case "hidden":
      return { ...sample(state, now), playing: false };
    case "scrub":
      return { ...state, time: boundedTime(action.time), playing: false };
    case "settings":
      return { ...state, time: DURATION, playing: false };
    case "restore":
      return createPlayback(action.source, action.time, state.speed);
    case "speed":
      return { ...sample(state, now), speed: action.speed };
  }
}

/** Until the URL event is handled, a different query must present its own paused snapshot. */
export function playbackForQuery(
  state: Playback,
  source: string,
  time: number,
): Playback {
  return state.source === source
    ? state
    : transitionPlayback(state, { type: "restore", source, time }, 0);
}
