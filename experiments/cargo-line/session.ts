import { act, createGame } from './core.ts';
import type { Action, Game } from './core.ts';
import { generateContract } from './contracts.ts';
import { levels } from './levels.ts';
import { soundEvents } from './audio.ts';
import type { SoundEvent } from './audio.ts';

export interface Session {
  game: Game;
  levelIndex: number;
  contractSeed: number | null;
  contractsCleared: readonly number[];
  solved: readonly number[];
  revision: number;
  lastAction: Action['type'] | 'choose';
  sounds: readonly SoundEvent[];
}
export type SessionAction =
  | { type: 'game'; action: Action }
  | { type: 'choose'; index: number }
  | { type: 'contract'; seed: number }
  | { type: 'location'; query: string };

export function readLocation(query: string): { index: number; seed: number | null } {
  const params = new URLSearchParams(query);
  const raw = params.get('contract');
  const seed = raw !== null && /^\d{1,10}$/.test(raw) && Number(raw) <= 0xffffffff ? Number(raw) : null;
  const lesson = params.get('lesson');
  const index = lesson !== null && /^[1-6]$/.test(lesson) ? Number(lesson) - 1 : 0;
  return { index: seed === null ? index : -1, seed };
}

export function createSession(query = ''): Session {
  const { index, seed } = readLocation(query);
  return {
    game: createGame(seed === null ? levels[index]! : generateContract(seed).level), levelIndex: index, contractSeed: seed, contractsCleared: [], solved: [],
    revision: 0, lastAction: 'choose', sounds: [],
  };
}

export function reduceSession(state: Session, action: SessionAction): Session {
  if (action.type === 'location') {
    const location = readLocation(action.query);
    if (location.seed === state.contractSeed && location.index === state.levelIndex) return state;
    return reduceSession(state, location.seed === null ? { type: 'choose', index: location.index } : { type: 'contract', seed: location.seed });
  }
  if (action.type === 'contract' && (!Number.isInteger(action.seed) || action.seed < 0 || action.seed > 0xffffffff)) return state;
  if (action.type === 'choose' || action.type === 'contract') {
    const level = action.type === 'contract' ? generateContract(action.seed).level : levels[action.index];
    return level ? {
      ...state, game: createGame(level), levelIndex: action.type === 'choose' ? action.index : -1,
      contractSeed: action.type === 'contract' ? action.seed : null,
      revision: state.revision + 1, lastAction: 'choose', sounds: ['restart'],
    } : state;
  }
  const game = act(state.game, action.action);
  if (game === state.game) return state;
  const type = action.action.type;
  const editing = type === 'turn' || type === 'reset' || type === 'revise';
  return {
    ...state, game,
    solved: game.status === 'won' && state.contractSeed === null && !state.solved.includes(state.levelIndex)
      ? [...state.solved, state.levelIndex] : state.solved,
    contractsCleared: game.status === 'won' && state.contractSeed !== null && !state.contractsCleared.includes(state.contractSeed)
      ? [...state.contractsCleared, state.contractSeed] : state.contractsCleared,
    revision: editing ? state.revision + 1 : state.revision,
    lastAction: type, sounds: soundEvents(state.game, game, action.action),
  };
}
