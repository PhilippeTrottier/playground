import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { cargoNames, directionNames, output, parcelCount, position, sources, totalParcels } from './core.ts';
import type { Cargo, Direction, Game, Tile } from './core.ts';
import { CargoAudio } from './audio.ts';
import { levels } from './levels.ts';
import { BEAT_MS, transportFrames } from './motion.ts';
import { createSession, reduceSession } from './session.ts';
import type { Session, SessionAction } from './session.ts';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import styles from './styles.module.css';

function Arrow({ direction, secondary = false }: { direction: Direction; secondary?: boolean }) {
  const angle = { E: 0, S: 90, W: 180, N: 270 }[direction];
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={secondary ? styles['secondArrow'] : styles['arrow']}>
    <g style={{ transform: `rotate(${angle}deg)` }}>
      <path d="M17 32H47M35 20L47 32L35 44" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>;
}

function CargoMark({ cargo, small = false }: { cargo: Cargo; small?: boolean }) {
  return <span className={`${styles['cargo']} ${styles[`cargo${cargo}`]} ${small ? styles['smallCargo'] : ''}`}><span>{cargo}</span></span>;
}

function TileFace({ tile, game, cell }: { tile: Tile | null; game: Game; cell: number }) {
  if (!tile) return <span className={styles['bolt']} />;
  if (tile.kind === 'wall') return <span className={styles['crate']}>×</span>;
  if (tile.kind === 'dock') return <><span className={styles['dockLabel']}>DOCK</span><CargoMark cargo={tile.cargo} /></>;
  if (tile.kind === 'source') return <><span className={styles['bayLabel']}>BAY {tile.label}</span><Arrow direction={tile.direction} /></>;
  if (tile.kind === 'junction') {
    const current = output(game, cell)!;
    const next = tile.directions[((game.settings[cell] ?? 0) + (game.visits[cell] ?? 0) + 1) % tile.directions.length]!;
    return <><Arrow direction={current} />{tile.alternating && <><Arrow direction={next} secondary /><span className={styles['stripes']} /></>}</>;
  }
  return <><span className={styles['rollers']} /><Arrow direction={tile.direction} /></>;
}

function Board({ session, send }: { session: Session; send: (action: SessionAction) => void }) {
  const { game } = session;
  const layer = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const elements = [...(layer.current?.children ?? [])];
    animations.current = game.transports.flatMap((item) => {
      const element = elements.find((node) => node instanceof HTMLElement && node.dataset['parcel'] === item.id);
      const collision = game.transports.filter((other) => other.cell === item.cell && other.outcome === 'fault');
      const impact = collision.length > 1 ? (collision.findIndex((other) => other.id === item.id) - (collision.length - 1) / 2) * 16 : 0;
      return element ? [element.animate(transportFrames(item, game.level, reduced, impact), {
        duration: reduced ? 140 : BEAT_MS, fill: 'both', easing: 'linear',
      })] : [];
    });
    return () => { animations.current.forEach((animation) => animation.cancel()); };
  }, [game.transports, game.level]);
  useEffect(() => {
    const frozen = game.status === 'paused' && session.lastAction === 'pause';
    animations.current.forEach((animation) => {
      if (frozen) animation.pause();
      else if (animation.playState === 'paused') animation.play();
    });
  }, [game.status, session.lastAction]);
  const stateLabel = { running: 'LINE MOVING', paused: 'PAUSED', won: 'LINE CLEAR', jammed: 'LINE STOPPED', ready: 'SET YOUR ROUTE' }[game.status];
  return <div className={`${styles['boardFrame']} ${game.status === 'won' ? styles['clearBoard'] : ''} ${game.status === 'jammed' ? styles['jammedBoard'] : ''}`}>
    <div className={styles['boardCaption']}>
      <span>{stateLabel}</span>
      <span>BEAT <b>{String(game.beat).padStart(2, '0')}</b></span>
      <span><b>{parcelCount(game)}</b> / {totalParcels(game.level)} DELIVERED</span>
    </div>
    <div className={styles['track']} data-beat={game.beat} data-status={game.status} role="group" aria-label="Conveyor routing floor" aria-describedby="cargo-line-traffic"
      style={{ '--columns': game.level.width, '--rows': game.level.height } as CSSProperties}>
      {game.level.tiles.map((tile, cell) => {
        const className = [styles['cell'], styles[tile?.kind ?? 'empty'],
          tile?.kind === 'dock' ? styles[`dock${tile.cargo}`] : '', game.fault.includes(cell) ? styles['fault'] : '',
          game.transports.some((item) => item.cell === cell && item.outcome === 'deliver') ? styles['receiving'] : '',
        ].join(' ');
        const face = <TileFace tile={tile} cell={cell} game={game} />;
        if (tile?.kind === 'junction') {
          const current = output(game, cell)!;
          const next = tile.directions[((game.settings[cell] ?? 0) + (game.visits[cell] ?? 0) + 1) % tile.directions.length]!;
          const description = tile.alternating ? `alternating switch, next ${directionNames[current]}, then ${directionNames[next]}` : `junction pointing ${directionNames[current]}`;
          return <button key={cell} className={className} disabled={game.status === 'running'}
            aria-label={`${position(cell, game.level)}: ${description}. Turn junction`}
            onClick={() => send({ type: 'game', action: { type: 'turn', cell } })}>{face}</button>;
        }
        const label = tile?.kind === 'source' ? `Bay ${tile.label}, loading ${directionNames[tile.direction]}`
          : tile?.kind === 'dock' ? `${cargoNames[tile.cargo]} dock` : tile?.kind === 'belt' ? `Fixed belt ${directionNames[tile.direction]}` : undefined;
        return <div key={cell} className={className} role={label ? 'img' : undefined}
          aria-label={label ? `${position(cell, game.level)}: ${label}` : undefined} aria-hidden={label ? undefined : true}>{face}</div>;
      })}
      <div ref={layer} className={styles['parcels']} aria-hidden="true">
        {game.transports.map((item) => <div key={item.id} data-parcel={item.id} data-outcome={item.outcome} className={styles['parcel']}>
          <CargoMark cargo={item.cargo} />
        </div>)}
      </div>
    </div>
    <p id="cargo-line-traffic" hidden>{game.parcels.length ? `Active parcels: ${game.parcels.map((item) => `${item.cargo} at ${position(item.cell, game.level)}`).join(', ')}.` : 'No parcels on the floor.'}</p>
  </div>;
}

function DispatchSheet({ game }: { game: Game }) {
  return <section className={styles['dispatchSheet']} aria-label="Dispatch schedule">
    {sources(game.level).map(({ cell, tile }) => <div className={styles['dispatchRow']} key={cell}>
      <span className={styles['bayNumber']}>BAY {tile.label}</span>
      <div className={styles['queue']}>
        {tile.dispatches.map((item, index) => <span key={index} className={item.beat <= game.beat ? styles['dispatched'] : ''}
          role="img" aria-label={`${cargoNames[item.cargo]} departs on beat ${item.beat}${item.beat <= game.beat ? ', dispatched' : ''}`}>
          <CargoMark cargo={item.cargo} small /><small>{item.beat}</small>
        </span>)}
      </div>
    </div>)}
    <span className={styles['scheduleKey']}>departure beats</span>
  </section>;
}

export function App() {
  const query = useQueryString();
  const [session, dispatch] = useReducer(reduceSession, query, createSession);
  const [muted, setMuted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const audio = useRef<CargoAudio | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const elapsed = useRef(0);
  const { game, levelIndex, contractSeed } = session;
  const running = game.status === 'running';
  const ended = game.status === 'jammed' || game.status === 'won';

  function send(action: SessionAction): void {
    if (!audio.current) audio.current = new CargoAudio();
    audio.current.activate();
    if (action.type !== 'game' || ['turn', 'reset', 'revise', 'pause', 'step'].includes(action.action.type)) audio.current.silence();
    if (action.type === 'game' && action.action.type === 'step') elapsed.current = 0;
    if (action.type === 'choose') updateQuery({ lesson: String(action.index + 1), contract: null }, 'push');
    if (action.type === 'contract') updateQuery({ contract: String(action.seed), lesson: null }, 'push');
    dispatch(action);
  }

  useEffect(() => { dispatch({ type: 'location', query }); }, [query]);
  useEffect(() => { elapsed.current = 0; }, [session.revision]);
  useEffect(() => {
    if (document.hidden) { audio.current?.silence(); return; }
    if (['choose', 'turn', 'reset', 'revise', 'pause'].includes(session.lastAction)) audio.current?.silence();
    audio.current?.play(session.sounds, BEAT_MS / 1000);
    audio.current?.running(running);
  }, [session.sounds, session.lastAction, running]);
  useEffect(() => () => { audio.current?.dispose(); audio.current = null; }, []);
  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    if (running) {
      const animate = (now: number): void => {
        elapsed.current += Math.min(now - previous, 100);
        previous = now;
        if (elapsed.current >= BEAT_MS) {
          elapsed.current -= BEAT_MS;
          dispatch({ type: 'game', action: { type: 'tick' } });
        }
        frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    }
    return () => cancelAnimationFrame(frame);
  }, [running]);
  useEffect(() => {
    function visibility(): void {
      if (document.hidden) { audio.current?.silence(); dispatch({ type: 'game', action: { type: 'pause' } }); }
    }
    function fullscreen(): void { setExpanded(document.fullscreenElement === root.current); }
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => { document.removeEventListener('visibilitychange', visibility); document.removeEventListener('fullscreenchange', fullscreen); };
  }, []);

  function primary(): void {
    if (game.status === 'won') {
      send(contractSeed !== null ? { type: 'contract', seed: (contractSeed + 1) >>> 0 }
        : levelIndex < levels.length - 1 ? { type: 'choose', index: levelIndex + 1 } : { type: 'contract', seed: 1 });
    } else send({ type: 'game', action: { type: running ? 'pause' : game.status === 'jammed' ? 'revise' : 'start' } });
  }
  function newContract(): void {
    const seed = contractSeed === null ? crypto.getRandomValues(new Uint32Array(1))[0]! : (contractSeed + 1) >>> 0;
    send({ type: 'contract', seed });
  }
  async function toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (expanded) setExpanded(false);
    else if (root.current?.requestFullscreen) {
      try { await root.current.requestFullscreen(); } catch { setExpanded(true); }
    } else setExpanded(true);
  }
  const primaryLabel = running ? 'Ⅱ Pause' : game.status === 'won' ? contractSeed !== null ? 'Next contract →' : levelIndex < levels.length - 1 ? 'Next lesson →' : 'Try a contract →'
    : game.status === 'jammed' ? '↶ Revise route' : game.status === 'paused' ? '▶ Resume' : '▶ Dispatch';
  const message = game.message || (running ? 'Pause to inspect the line.' : game.status === 'paused' ? 'Step to inspect. Turning a junction restarts the dispatch.'
    : levelIndex === 0 ? 'Tap amber arrows. Match each parcel to its lettered dock.' : levelIndex === 1 ? 'Striped arrows alternate after each parcel leaves.' : 'Read the departure beats. Striped switches alternate on departure.');

  return <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`}>
    <div className={styles['workspace']}>
      <header className={styles['heading']}>
        <div><p className={styles['eyebrow']}>{contractSeed === null ? `LESSON ${levelIndex + 1} / ${levels.length}` : `CONTRACT #${contractSeed}`}</p>
          <h2>{game.level.name}</h2></div>
        <div className={styles['toolbar']}>
          <label className={styles['lessonSelect']}><span className={styles['srOnly']}>Choose lesson</span>
            <select aria-label="Choose lesson" value={levelIndex} onChange={(event) => send({ type: 'choose', index: Number(event.target.value) })}>
              {contractSeed !== null && <option value={-1}>Contract</option>}
              {levels.map((level, index) => <option key={level.name} value={index}>{index + 1}. {level.name}{session.solved.includes(index) ? ' ✓' : ''}</option>)}
            </select>
          </label>
          <button onClick={newContract}>New contract</button>
          <button aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} onClick={() => {
            if (!audio.current) audio.current = new CargoAudio();
            audio.current.activate(); audio.current.mute(!muted); setMuted(!muted);
          }}>{muted ? 'Sound off' : 'Sound on'}</button>
          <button aria-label={expanded ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={() => { void toggleFullscreen(); }}>{expanded ? '↙ Exit' : '⛶'}</button>
        </div>
      </header>
      <DispatchSheet game={game} />
      <Board key={session.revision} session={session} send={send} />
      <div className={styles['controls']} aria-label="Dispatch controls">
        <button className={styles['primary']} onClick={primary}>{primaryLabel}</button>
        <button disabled={running || ended} onClick={() => send({ type: 'game', action: { type: 'step' } })}>Step →|</button>
        <button onClick={() => send({ type: 'game', action: { type: 'revise' } })}>↶ Revise</button>
        <details className={styles['options']}><summary>⋯<span className={styles['srOnly']}> More controls</span></summary>
          <div><button onClick={() => send({ type: 'game', action: { type: 'reset' } })}>Reset arrows</button>
            <p>{session.solved.length} lessons · {session.contractsCleared.length} contracts clear this visit.</p></div>
        </details>
      </div>
      <p className={`${styles['status']} ${game.status === 'won' ? styles['success'] : game.status === 'jammed' ? styles['failure'] : ''}`} role="status" aria-live="polite" aria-atomic="true">{message}</p>
      <footer className={styles['legend']} aria-label="Board key"><span><i />Amber: turn</span><span><i className={styles['stripedKey']} />Striped: alternates</span><span><i className={styles['beltKey']} />Dark: fixed</span></footer>
    </div>
  </div>;
}
