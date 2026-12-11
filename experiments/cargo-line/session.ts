import { act, createGame, directionNames, output, position } from './core.ts';
import type { Action, Game } from './core.ts';
import { levels } from './levels.ts';

export interface Session {
  game: Game;
  levelIndex: number;
  solved: readonly number[];
  highlight: number | null;
  notice: string;
  revision: number;
}
export type SessionAction =
  | { type: 'game'; action: Action }
  | { type: 'choose'; index: number }
  | { type: 'hint' };

export function createSession(): Session {
  return {
    game: createGame(levels[0]!), levelIndex: 0, solved: [],
    highlight: null, notice: '', revision: 0,
  };
}

export function reduceSession(state: Session, action: SessionAction): Session {
  if (action.type === 'choose') {
    const level = levels[action.index];
    return level ? {
      ...state, game: createGame(level), levelIndex: action.index,
      highlight: null, notice: '', revision: state.revision + 1,
    } : state;
  }
  if (action.type === 'hint') {
    if (state.game.status === 'running') return state;
    const cell = Object.keys(state.game.level.solution).map(Number)
      .find((cell) => state.game.settings[cell] !== state.game.level.solution[cell]);
    if (cell === undefined) {
      return { ...state, notice: 'These arrows make a clear route. Ready to dispatch!', highlight: null };
    }
    let game = state.game;
    do {
      game = act(game, { type: 'turn', cell });
    } while (game.settings[cell] !== game.level.solution[cell]);
    const tile = game.level.tiles[cell];
    const explanation = tile?.kind === 'junction' && tile.alternating
      ? 'That is its first direction.' : 'Follow the belt from there.';
    return {
      ...state, game, highlight: cell, revision: state.revision + 1,
      notice: `Hint: ${position(cell, game.level)} now points ${directionNames[output(game, cell)!]}. ${explanation}`,
    };
  }
  const game = act(state.game, action.action);
  if (game === state.game) return state;
  const type = action.action.type;
  const editing = type === 'turn' || type === 'reset' || type === 'revise';
  const moving = type === 'start' || type === 'step';
  const solved = game.status === 'won' && !state.solved.includes(state.levelIndex)
    ? [...state.solved, state.levelIndex] : state.solved;
  return {
    ...state, game, solved,
    notice: editing || moving ? '' : state.notice,
    highlight: type === 'turn' ? action.action.cell : editing || moving ? null : state.highlight,
    revision: editing ? state.revision + 1 : state.revision,
  };
}
