export type Direction = 'N' | 'E' | 'S' | 'W';
export type Cargo = 'A' | 'B' | 'C';
export type Status = 'ready' | 'running' | 'paused' | 'won' | 'jammed';
export type Tile =
  | { kind: 'belt'; direction: Direction }
  | { kind: 'junction'; directions: readonly Direction[]; alternating: boolean; initial: number }
  | { kind: 'source'; direction: Direction; label: string; dispatches: readonly Dispatch[] }
  | { kind: 'dock'; cargo: Cargo }
  | { kind: 'wall' };
export interface Dispatch { beat: number; cargo: Cargo }
export interface Level {
  name: string;
  instruction: string;
  insight: string;
  width: number;
  height: number;
  tiles: readonly (Tile | null)[];
  solution: Readonly<Record<number, number>>;
  maxBeats: number;
}
export interface Parcel { id: string; cargo: Cargo; cell: number; previous: number }
export interface Transport extends Parcel { outcome: 'load' | 'travel' | 'deliver' | 'fault' }
export interface Game {
  level: Level;
  settings: Readonly<Record<number, number>>;
  visits: Readonly<Record<number, number>>;
  status: Status;
  beat: number;
  parcels: readonly Parcel[];
  transports: readonly Transport[];
  delivered: Readonly<Record<Cargo, number>>;
  fault: readonly number[];
  message: string;
}
export type Action =
  | { type: 'turn'; cell: number }
  | { type: 'start' | 'pause' | 'step' | 'tick' | 'revise' | 'reset' };

export const directionNames: Record<Direction, string> = { N: 'up', E: 'right', S: 'down', W: 'left' };
export const cargoNames: Record<Cargo, string> = { A: 'coral A', B: 'teal B', C: 'violet C' };

export function sources(level: Level): { cell: number; tile: Extract<Tile, { kind: 'source' }> }[] {
  return level.tiles.flatMap((tile, cell) => tile?.kind === 'source' ? [{ cell, tile }] : []);
}

export function manifest(level: Level): Record<Cargo, number> {
  const result: Record<Cargo, number> = { A: 0, B: 0, C: 0 };
  for (const { tile } of sources(level)) {
    for (const dispatch of tile.dispatches) result[dispatch.cargo]++;
  }
  return result;
}

export function parcelCount(game: Game): number {
  return game.delivered.A + game.delivered.B + game.delivered.C;
}

export function totalParcels(level: Level): number {
  return sources(level).reduce((sum, { tile }) => sum + tile.dispatches.length, 0);
}

export function position(cell: number, level: Level): string {
  return `${String.fromCharCode(65 + cell % level.width)}${Math.floor(cell / level.width) + 1}`;
}

export function createGame(level: Level, settings?: Readonly<Record<number, number>>): Game {
  const validated: Record<number, number> = {};
  level.tiles.forEach((tile, cell) => {
    if (tile?.kind !== 'junction') return;
    const candidate = settings?.[cell];
    validated[cell] = candidate !== undefined && Number.isInteger(candidate) && candidate >= 0 && candidate < tile.directions.length
      ? candidate : tile.initial;
  });
  return {
    level, settings: validated, visits: {}, status: 'ready', beat: 0,
    parcels: [], transports: [], delivered: { A: 0, B: 0, C: 0 }, fault: [], message: '',
  };
}

export function output(game: Game, cell: number): Direction | null {
  const tile = game.level.tiles[cell];
  if (tile?.kind === 'belt' || tile?.kind === 'source') return tile.direction;
  if (tile?.kind !== 'junction') return null;
  const index = (game.settings[cell] ?? 0) + (tile.alternating ? game.visits[cell] ?? 0 : 0);
  return tile.directions[index % tile.directions.length] ?? null;
}

function neighbour(cell: number, direction: Direction, level: Level): number | null {
  const x = cell % level.width;
  const y = Math.floor(cell / level.width);
  const dx = direction === 'E' ? 1 : direction === 'W' ? -1 : 0;
  const dy = direction === 'S' ? 1 : direction === 'N' ? -1 : 0;
  return x + dx < 0 || x + dx >= level.width || y + dy < 0 || y + dy >= level.height
    ? null : cell + dx + dy * level.width;
}

function advance(game: Game): Game {
  const beat = game.beat + 1;
  const visits = { ...game.visits };
  const moves: Parcel[] = [];
  const fault = new Set<number>();
  let message = '';
  function jam(text: string, ...cells: number[]): void {
    if (!message) message = text;
    cells.forEach((cell) => fault.add(cell));
  }
  for (const parcel of game.parcels) {
    const direction = output(game, parcel.cell);
    const destination = direction ? neighbour(parcel.cell, direction, game.level) : null;
    const tile = destination === null ? null : game.level.tiles[destination];
    if (!tile || tile.kind === 'wall' || tile.kind === 'source') {
      jam(`The belt ends at ${position(parcel.cell, game.level)}. Give this parcel a connected route.`, parcel.cell);
      moves.push({ ...parcel, previous: parcel.cell });
      continue;
    }
    if (game.level.tiles[parcel.cell]?.kind === 'junction') {
      visits[parcel.cell] = (visits[parcel.cell] ?? 0) + 1;
    }
    moves.push({ ...parcel, cell: destination!, previous: parcel.cell });
    if (tile.kind === 'dock' && tile.cargo !== parcel.cargo) {
      jam(`Parcel ${parcel.cargo} reached dock ${tile.cargo}. Match every parcel to its letter.`, destination!);
    }
  }
  for (const { cell, tile } of sources(game.level)) {
    tile.dispatches.forEach((dispatch, index) => {
      if (dispatch.beat === beat) moves.push({ id: `${cell}-${index}`, cargo: dispatch.cargo, cell, previous: cell });
    });
  }
  for (let a = 0; a < moves.length; a++) {
    for (let b = a + 1; b < moves.length; b++) {
      const first = moves[a]!;
      const second = moves[b]!;
      if (first.cell === second.cell) {
        jam(`Two parcels met at ${position(first.cell, game.level)} on beat ${beat}. Try a different route or switch phase.`, first.cell);
      } else if (first.cell === second.previous && second.cell === first.previous) {
        jam(`Head-on traffic between ${position(first.cell, game.level)} and ${position(second.cell, game.level)}.`, first.cell, second.cell);
      }
    }
  }
  const transports: Transport[] = moves.map((parcel) => ({
    ...parcel, outcome: fault.has(parcel.cell) || fault.has(parcel.previous) ? 'fault'
      : game.level.tiles[parcel.cell]?.kind === 'dock' && !message ? 'deliver'
        : parcel.cell === parcel.previous ? 'load' : 'travel',
  }));
  if (message) return { ...game, beat, visits, transports, parcels: moves, status: 'jammed', fault: [...fault], message };
  const delivered = { ...game.delivered };
  const parcels = moves.filter((parcel) => {
    if (game.level.tiles[parcel.cell]?.kind !== 'dock') return true;
    delivered[parcel.cargo]++;
    return false;
  });
  const next: Game = { ...game, beat, visits, delivered, parcels, transports };
  if (parcelCount(next) === totalParcels(game.level)) {
    return { ...next, status: 'won', message: `All ${parcelCount(next)} parcels delivered in ${beat} beats. A clear line!` };
  }
  if (beat >= game.level.maxBeats) {
    return { ...next, status: 'jammed', fault: parcels.map((parcel) => parcel.cell), message: 'These parcels are going in circles. Open a route to their docks.' };
  }
  return next;
}

export function act(game: Game, action: Action): Game {
  switch (action.type) {
    case 'reset': return createGame(game.level);
    case 'revise': return createGame(game.level, game.settings);
    case 'turn': {
      const tile = game.level.tiles[action.cell];
      if (game.status === 'running' || tile?.kind !== 'junction') return game;
      return createGame(game.level, { ...game.settings, [action.cell]: ((game.settings[action.cell] ?? 0) + 1) % tile.directions.length });
    }
    case 'start': return game.status === 'ready' || game.status === 'paused' ? { ...game, status: 'running' } : game;
    case 'pause': return game.status === 'running' ? { ...game, status: 'paused' } : game;
    case 'tick': return game.status === 'running' ? advance(game) : game;
    case 'step': {
      if (game.status !== 'ready' && game.status !== 'paused') return game;
      const next = advance(game);
      return next.status === 'won' || next.status === 'jammed' ? next : { ...next, status: 'paused' };
    }
  }
}

/** Run the exact UI rules without wall-clock time. */
export function simulate(level: Level, settings: Readonly<Record<number, number>>): Game {
  let game = act(createGame(level, settings), { type: 'start' });
  while (game.status === 'running') game = act(game, { type: 'tick' });
  return game;
}

export function snapshot(game: Game): string {
  return `${game.status} | beat ${game.beat} | delivered ${parcelCount(game)}/${totalParcels(game.level)} | ${game.parcels.map((parcel) => `${parcel.cargo}@${position(parcel.cell, game.level)}`).join(' ')}${game.message ? ` | ${game.message}` : ''}`;
}
