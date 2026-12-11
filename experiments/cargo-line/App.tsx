import { useEffect, useReducer } from 'react';
import type { CSSProperties } from 'react';
import {
  cargoNames, directionNames, manifest, output,
  parcelCount, position, sources, totalParcels,
} from './core.ts';
import type { Cargo, Direction, Game, Tile } from './core.ts';
import { levels } from './levels.ts';
import { createSession, reduceSession } from './session.ts';
import type { Session, SessionAction } from './session.ts';
import styles from './styles.module.css';

function Arrow({ direction, secondary = false }: { direction: Direction; secondary?: boolean }) {
  const angle = { E: 0, S: 90, W: 180, N: 270 }[direction];
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={secondary ? styles['secondArrow'] : styles['arrow']}>
      <g style={{ transform: `rotate(${angle}deg)` }}>
        <path d="M17 32H47M35 20L47 32L35 44" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

function CargoMark({ cargo, small = false }: { cargo: Cargo; small?: boolean }) {
  const className = `${styles['cargo']} ${styles[`cargo${cargo}`]} ${small ? styles['smallCargo'] : ''}`;
  return <span className={className}><span>{cargo}</span></span>;
}

function TileFace({ tile, game, cell }: { tile: Tile | null; game: Game; cell: number }) {
  if (!tile) return <span className={styles['bolt']} />;
  if (tile.kind === 'wall') return <span className={styles['crate']}>×</span>;
  if (tile.kind === 'dock') return <><span className={styles['dockLabel']}>DOCK</span><CargoMark cargo={tile.cargo} /></>;
  if (tile.kind === 'source') {
    return (
      <>
        <span className={styles['bayLabel']}>BAY</span>
        <strong>{tile.label}</strong><span className={styles['bayArrow']}>→</span>
      </>
    );
  }
  if (tile.kind === 'junction') {
    const current = output(game, cell)!;
    const next = tile.directions[((game.settings[cell] ?? 0) + (game.visits[cell] ?? 0) + 1) % tile.directions.length]!;
    return <><Arrow direction={current} />{tile.alternating && <><Arrow direction={next} secondary /><span className={styles['stripes']} /></>}</>;
  }
  return <><span className={styles['rollers']} /><Arrow direction={tile.direction} /></>;
}

function Readouts({ game }: { game: Game }) {
  const expected = manifest(game.level);
  return (
    <div className={styles['readouts']}>
      <div><span>DELIVERED</span><strong>{parcelCount(game)}<small> / {totalParcels(game.level)}</small></strong></div>
      <div><span>BEAT</span><strong>{String(game.beat).padStart(2, '0')}</strong></div>
      <div className={styles['deliveryMarks']} aria-label="Deliveries by cargo">
        {(['A', 'B', 'C'] as const).filter((cargo) => expected[cargo]).map((cargo) => (
          <span key={`${cargo}-${game.delivered[cargo]}`}>
            <CargoMark cargo={cargo} small /><b>{game.delivered[cargo]}/{expected[cargo]}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function Board({ session, dispatch }: { session: Session; dispatch: (action: SessionAction) => void }) {
  const { game } = session;
  const statusLabel = {
    running: '● LINE MOVING', paused: 'Ⅱ LINE PAUSED', won: '✓ LINE CLEAR',
    jammed: '! CHECK ROUTE', ready: '○ SET YOUR ROUTE',
  }[game.status];
  return (
    <div className={`${styles['boardFrame']} ${game.status === 'won' ? styles['clearBoard'] : ''} ${game.status === 'jammed' ? styles['jammedBoard'] : ''}`}>
      <div className={styles['boardCaption']}>
        <span>ROUTING FLOOR</span><span key={session.revision}>{statusLabel}</span>
      </div>
      <div className={styles['mobileReadouts']}><Readouts game={game} /></div>
      <div
        className={styles['track']} role="group" aria-label="Conveyor routing floor"
        aria-describedby="cargo-line-traffic"
        style={{ '--columns': game.level.width, '--rows': game.level.height } as CSSProperties}
      >
        {game.level.tiles.map((tile, cell) => {
          const kind = tile?.kind ?? 'empty';
          const className = [
            styles['cell'], styles[kind],
            tile?.kind === 'dock' ? styles[`dock${tile.cargo}`] : '',
            game.fault.includes(cell) ? styles['fault'] : '',
            session.highlight === cell ? styles['highlight'] : '',
          ].join(' ');
          const face = <TileFace tile={tile} cell={cell} game={game} />;
          if (tile?.kind === 'junction') {
            const direction = output(game, cell)!;
            const next = tile.directions[((game.settings[cell] ?? 0) + (game.visits[cell] ?? 0) + 1) % tile.directions.length]!;
            const description = tile.alternating
              ? `alternating switch, next ${directionNames[direction]}, then ${directionNames[next]}`
              : `junction pointing ${directionNames[direction]}`;
            return (
              <button
                key={cell} className={className} disabled={game.status === 'running'}
                aria-label={`${position(cell, game.level)}: ${description}. Turn junction`}
                onClick={() => dispatch({ type: 'game', action: { type: 'turn', cell } })}
              >
                {face}
              </button>
            );
          }
          const label = tile?.kind === 'source' ? `Bay ${tile.label}, loading ${directionNames[tile.direction]}`
            : tile?.kind === 'dock' ? `${cargoNames[tile.cargo]} dock`
              : tile?.kind === 'belt' ? `Fixed belt ${directionNames[tile.direction]}` : undefined;
          return (
            <div
              key={cell} className={className} role={label ? 'img' : undefined}
              aria-label={label ? `${position(cell, game.level)}: ${label}` : undefined}
              aria-hidden={label ? undefined : true}
            >
              {face}
            </div>
          );
        })}
        <div className={styles['parcels']} aria-hidden="true">
          {game.parcels.map((parcel) => {
            const x = parcel.cell % game.level.width + .5;
            const y = Math.floor(parcel.cell / game.level.width) + .5;
            return (
              <div
                className={styles['parcel']} key={parcel.id}
                style={{ left: `${x / game.level.width * 100}%`, top: `${y / game.level.height * 100}%` }}
              >
                <CargoMark cargo={parcel.cargo} />
              </div>
            );
          })}
        </div>
      </div>
      <div className={styles['boardFoot']}><span>ONE CELL / BEAT</span><span>NO PARCEL LEFT BEHIND</span></div>
      <p id="cargo-line-traffic" hidden>
        {game.parcels.length
          ? `Active parcels: ${game.parcels.map((parcel) => `${parcel.cargo} at ${position(parcel.cell, game.level)}`).join(', ')}.`
          : 'No parcels on the floor.'}
      </p>
    </div>
  );
}

function DispatchSheet({ game }: { game: Game }) {
  return (
    <section className={styles['dispatchSheet']} aria-label="Dispatch schedule">
      <h3>Dispatch sheet <span>departure beats</span></h3>
      <div className={styles['bays']}>
        {sources(game.level).map(({ cell, tile }) => (
          <div className={styles['dispatchRow']} key={cell}>
            <div className={styles['queue']}>
              <span className={styles['bayNumber']}>{tile.label}</span>
              {tile.dispatches.map((item, index) => (
                <span key={index} role="img" aria-label={`${cargoNames[item.cargo]} on beat ${item.beat}`}>
                  <CargoMark cargo={item.cargo} small />
                </span>
              ))}
            </div>
            <p>Beats {tile.dispatches.map((item) => item.beat).join(' · ')}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function App() {
  const [session, dispatch] = useReducer(reduceSession, undefined, createSession);
  const { game, levelIndex } = session;
  const running = game.status === 'running';
  const ended = game.status === 'jammed' || game.status === 'won';
  const total = totalParcels(game.level);
  const junctions = game.level.tiles.filter((tile) => tile?.kind === 'junction').length;
  const complete = game.status === 'won' && session.solved.length === levels.length;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => dispatch({ type: 'game', action: { type: 'tick' } }), 560);
    function visibility(): void {
      if (document.hidden) dispatch({ type: 'game', action: { type: 'pause' } });
    }
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [running]);

  const statusTitle = complete ? 'Depot complete!' : {
    won: 'Clear line!', jammed: 'A little traffic trouble', paused: 'Line paused',
    running: 'On the move', ready: 'Your route, your call',
  }[game.status];
  const statusMessage = complete ? 'All six shifts clear. Replay any route for another delivery.'
    : game.message || session.notice || (running
      ? 'Follow the parcels. Pause any time to inspect or revise.'
      : game.status === 'paused'
        ? 'Step one beat at a time, or turn a junction to revise from the start.'
        : game.level.insight);
  const primaryLabel = running ? 'Ⅱ Pause'
    : game.status === 'won' ? levelIndex < levels.length - 1 ? 'Next shift →' : '↻ Replay shift'
      : game.status === 'jammed' ? '↶ Revise route'
        : game.status === 'paused' ? '▶ Resume' : '▶ Dispatch';

  function primary(): void {
    if (game.status === 'won') {
      dispatch(levelIndex < levels.length - 1 ? { type: 'choose', index: levelIndex + 1 } : { type: 'game', action: { type: 'revise' } });
    } else dispatch({ type: 'game', action: { type: running ? 'pause' : game.status === 'jammed' ? 'revise' : 'start' } });
  }

  return (
    <div className={styles['root']}>
      <div className={styles['workspace']}>
        <header className={styles['heading']}>
          <div>
            <p className={styles['eyebrow']}>
              SHIFT {String(levelIndex + 1).padStart(2, '0')} / {String(levels.length).padStart(2, '0')}
              <span>{junctions} junctions · {total} parcels</span>
            </p>
            <h2>{game.level.name}</h2>
            <p className={styles['instruction']}>{game.level.instruction}</p>
          </div>
          <nav className={styles['shifts']} aria-label="Choose a shift">
            {levels.map((level, index) => (
              <button
                key={level.name} aria-pressed={index === levelIndex}
                aria-label={`Shift ${index + 1}: ${level.name}${session.solved.includes(index) ? ', completed' : ''}`}
                onClick={() => dispatch({ type: 'choose', index })}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                {session.solved.includes(index) && <small aria-hidden="true">✓</small>}
              </button>
            ))}
          </nav>
        </header>
        <div className={styles['workbench']}>
          <Board key={levelIndex} session={session} dispatch={dispatch} />
          <aside className={styles['controlDesk']} aria-label="Dispatch controls">
            <div className={styles['desktopReadouts']}><Readouts game={game} /></div>
            <div
              className={`${styles['status']} ${game.status === 'won' ? styles['success'] : game.status === 'jammed' ? styles['failure'] : ''}`}
              role="status" aria-live="polite" aria-atomic="true"
            >
              <strong>
                <span aria-hidden="true">{game.status === 'won' ? '✦' : game.status === 'jammed' ? '!' : running ? '↗' : '○'}</span>
                {statusTitle}
              </strong>
              <p>{statusMessage}</p>
            </div>
            <DispatchSheet game={game} />
            <div className={styles['actions']}>
              <button className={styles['primary']} onClick={primary}>{primaryLabel}</button>
              <button
                disabled={running || ended}
                onClick={() => dispatch({ type: 'game', action: { type: 'step' } })}
              >
                Step <span aria-hidden="true">→|</span>
              </button>
              <button onClick={() => dispatch({ type: 'game', action: { type: 'reset' } })}>Reset</button>
            </div>
            <div className={styles['helpRow']}>
              <button disabled={running} onClick={() => dispatch({ type: 'hint' })}>Show a hint</button>
              <span>{session.solved.length} / {levels.length} shifts clear</span>
            </div>
          </aside>
        </div>
        <footer className={styles['legend']} aria-label="Board key">
          <span><i className={styles['amberKey']} />Amber: tap to turn</span>
          <span><i className={styles['stripedKey']} />Striped: takes turns</span>
          <span><i className={styles['beltKey']} />Dark belts: fixed</span>
        </footer>
      </div>
    </div>
  );
}
