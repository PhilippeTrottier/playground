import { useCallback, useEffect, useRef, useState } from 'react';
import { act, capacity, cargoSize, cargoValue, createGame, depth, emergencyRescue, labels, maxFuel, moveCost, nextPosition, returnDistance, snapshot, tileAt, upgradeCosts } from './core.ts';
import type { Action, Direction, Upgrade } from './core.ts';
import type { MineScene } from './scene.ts';
import styles from './styles.module.css';

const directions: { action: Direction; arrow: string; key: string }[] = [
  { action: 'up', arrow: '↑', key: 'W' }, { action: 'left', arrow: '←', key: 'A' },
  { action: 'right', arrow: '→', key: 'D' }, { action: 'down', arrow: '↓', key: 'S' },
];
const upgradeInfo: Record<Upgrade, { name: string; icon: string; detail: readonly string[] }> = {
  tank: { name: 'Fuel tank', icon: '▰', detail: ['110 → 165 fuel', '165 → 220 fuel', '220 fuel'] },
  hold: { name: 'Cargo hold', icon: '◇', detail: ['6 → 10 slots', '10 → 14 slots', '14 slots'] },
  drill: { name: 'Drill', icon: '▼', detail: ['Cut through basalt', 'Recover the buried sun', 'Relic-ready · efficient'] },
};

function Meter({ label, value, max, warning, kind }: { label: string; value: number; max: number; warning: boolean; kind: string }) {
  return (
    <div className={`${styles['meter']} ${styles[kind] ?? ''} ${warning ? styles['warning'] : ''}`}>
      <div><span>{label}</span><strong>{value}<small> / {max}</small></strong></div>
      <div className={styles['track']} role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <i style={{ width: `${value / max * 100}%` }} />
      </div>
    </div>
  );
}

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const [error, setError] = useState('');
  const [survey, setSurvey] = useState<number | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MineScene | null>(null);
  const graphicsFailed = useRef(false);
  const sync = useCallback(() => setGame(structuredClone(live.current)), []);
  const dispatch = useCallback((action: Action) => {
    if (graphicsFailed.current) return;
    act(live.current, action);
    if (action !== 'pause') { scene.current?.survey(null); setSurvey(null); }
    sync();
  }, [sync]);
  function restart(fresh = false) {
    live.current = createGame(fresh ? crypto.getRandomValues(new Uint32Array(1))[0]! : live.current.seed);
    scene.current?.survey(null);
    setSurvey(null);
    sync();
  }
  function inspect(value: number) {
    setSurvey(value);
    scene.current?.survey(value);
  }
  function follow() { setSurvey(null); scene.current?.survey(null); }
  useEffect(() => {
    let disposed = false;
    void import('./scene.ts').then(({ createMineScene }) => {
      if (disposed || !host.current) return;
      scene.current = createMineScene({
        host: host.current, getGame: () => live.current, onMove: dispatch,
        onError: () => {
          graphicsFailed.current = true;
          setError('The graphics context was interrupted. Reload to reopen the mine.');
        },
      });
    }).catch(() => {
      if (!disposed) {
        graphicsFailed.current = true;
        setError('This mine needs WebGL 2. Enable graphics acceleration or try a modern browser, then reload.');
      }
    });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; };
  }, [dispatch]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      const keys: Record<string, Action> = {
        ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
        w: 'up', s: 'down', a: 'left', d: 'right', c: 'cool', r: 'return', p: 'pause', Escape: 'pause',
      };
      const action = keys[event.key] ?? keys[event.key.toLowerCase()];
      if (!action || live.current.phase !== 'mining') return;
      event.preventDefault();
      if (!event.repeat) dispatch(action);
    }
    function hidden() {
      if (document.hidden && live.current.phase === 'mining' && !live.current.paused) dispatch('pause');
    }
    window.addEventListener('keydown', keydown);
    document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('keydown', keydown); document.removeEventListener('visibilitychange', hidden); };
  }, [dispatch]);

  const mining = game.phase === 'mining';
  const docked = game.y === 0;
  const reserve = returnDistance(game);
  const active = mining && !game.paused && !error;
  const ended = game.phase === 'won' || game.phase === 'lost';
  const full = cargoSize(game) === capacity(game);
  const fuelLow = game.fuel <= reserve + 12;
  const viewDepth = survey ?? game.y;

  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['dashboard']} aria-label="Ship instruments">
        <Meter label="FUEL" value={game.fuel} max={maxFuel(game)} warning={fuelLow} kind="fuel" />
        <Meter label="HEAT" value={game.heat} max={100} warning={game.heat >= 75} kind="heat" />
        <div className={styles['cargo']}>
          <span>HOLD <b>{cargoSize(game)}/{capacity(game)}</b></span>
          <strong>◈ {cargoValue(game)}<small> unbanked</small></strong>
        </div>
        <div className={styles['bank']}>
          <span>BANKED</span><strong>◈ {game.credits}</strong>
        </div>
        <button
          className={styles['iconButton']} disabled={!mining || !!error}
          aria-label={game.paused ? 'Resume expedition' : 'Pause expedition'}
          onClick={() => dispatch('pause')}
        >{game.paused ? '▶' : 'Ⅱ'}</button>
      </div>
      <div className={styles['workspace']}>
        <div className={`${styles['stage']} ${game.event === 'rescue' || game.event === 'blocked' ? styles['alertStage'] : ''}`}>
          <div
            ref={host} className={styles['scene']} role="img"
            aria-label={`Three-dimensional cutaway mine. Ship at ${game.y * 10} meters, column ${game.x + 1}. Copper is orange, gold is yellow, crystals are turquoise. Use the direction controls to move and drill.`}
          />
          <div className={styles['stageLabel']}>
            <i />SURVEY {String(game.seed).padStart(3, '0')}
            <span>{docked ? 'SURFACE DOCK' : `${game.y * 10} METERS`}</span>
          </div>
          <div className={styles['strata']} aria-hidden="true">
            {viewDepth < 7 ? '01 / COPPER SANDS' : viewDepth < 14 ? '02 / GILDED FAULT' : viewDepth < 20 ? '03 / CRYSTAL SHALE' : '04 / SUN VAULT'}
          </div>
          <div className={styles['overview']} aria-label="Full mine survey, all deposits are visible">
            <div className={styles['map']} aria-hidden="true">
              {game.grid.flatMap((row, y) => row.map((tile, x) => (
                <i key={`${x}-${y}`} className={`${styles[tile] ?? ''} ${game.x === x && game.y === y ? styles['shipDot'] : ''}`} />
              )))}
            </div>
            <span>240 m</span>
          </div>
          <div className={styles['survey']}>
            <label htmlFor="ember-survey">Survey <strong>{(survey ?? game.y) * 10} m</strong></label>
            <input
              id="ember-survey" type="range" min="0" max={depth} step="1" value={viewDepth}
              aria-valuetext={`${viewDepth * 10} meters`}
              onChange={(event) => inspect(Number(event.target.value))}
            />
            <button onClick={follow} disabled={survey === null}>Follow ship</button>
          </div>
          <div className={styles['legend']} aria-label="Ore values">
            <span><i className={styles['copper']} />Cu 8</span>
            <span><i className={styles['gold']} />Au 18</span>
            <span><i className={styles['crystal']} />✦ 32</span>
          </div>
          {game.phase === 'ready' && !error && (
            <div className={styles['sceneNote']}>
              <span>A SMALL SHIP. A DEEP SECRET.</span>
              <h2>Bring the sun home.</h2>
              <p>240 meters below the dock,<br />something golden is still glowing.</p>
            </div>
          )}
          {(game.paused || ended || error) && (
            <section
              className={`${styles['overlay']} ${game.phase === 'won' ? styles['victory'] : ''}`}
              aria-label={error ? 'Graphics error' : game.paused ? 'Expedition paused' : 'Expedition result'}
            >
              <span className={styles['resultIcon']}>{error ? '!' : game.paused ? 'Ⅱ' : game.phase === 'won' ? '☀' : '↺'}</span>
              <h2>{error ? 'The mine couldn’t open.' : game.paused ? 'The depths can wait.' : game.phase === 'won' ? 'A little sun, recovered.' : 'Time for a fresh bore.'}</h2>
              <p>{error || (game.paused ? 'No fuel or heat changes while you plan. Take your time.' : game.phase === 'won' ? `${game.trips} trips · ${game.earned} credits earned · ${game.hull} hull remaining` : `Reached ${game.deepest * 10} m. Bank ore early and keep enough fuel for home.`)}</p>
              <button
                className={styles['primary']}
                onClick={() => error ? window.location.reload() : game.paused ? dispatch('pause') : restart()}
              >{error ? 'Reload mine' : game.paused ? 'Resume expedition' : 'Try this mine again'} <span>↗</span></button>
              {ended && !error && <button className={styles['textButton']} onClick={() => restart(true)}>Explore a new mine</button>}
            </section>
          )}
        </div>
        <aside className={styles['console']} aria-label="Expedition controls">
          <div className={styles['mission']}>
            <div>
              <span>{game.phase === 'won' ? 'MISSION COMPLETE' : game.relic ? 'PRECIOUS CARGO' : 'EXPEDITION OBJECTIVE'}</span>
              <strong>{game.phase === 'won' ? '☀ The sun is home' : game.relic ? '☀ Return the buried sun' : 'Recover the buried sun'}</strong>
            </div>
            <span className={styles['hull']} aria-label={`${game.hull} of 3 hull remaining`}>
              {'◆'.repeat(game.hull)}<i>{'◇'.repeat(3 - game.hull)}</i>
            </span>
          </div>
          {game.phase === 'ready' ? (
            <div className={styles['briefing']}>
              <p>Mine ore. Bank it at the surface.<br />Fit <b>drill I + II</b> to reach your prize.</p>
              <button className={styles['primary']} onClick={() => dispatch('launch')} disabled={!!error}>
                Begin expedition <span>↓</span>
              </button>
              <small>Turn-based · no hurry · free refills</small>
            </div>
          ) : (
            <div className={`${styles['tripInfo']} ${fuelLow ? styles['lowReserve'] : ''}`}>
              <div>
                <span>{docked ? 'DOCK SERVICES' : 'AUTO-RETURN RESERVE'}</span>
                <strong>{docked ? 'Refueled & cooled' : `${reserve} fuel to home`}</strong>
              </div>
              <small>{docked ? 'Sell automatically. Fit upgrades below.' : game.fuel < reserve ? 'Below reserve! Request an emergency tow.' : fuelLow ? 'Low reserve. Head home before digging more.' : full ? 'Hold full. Bank your ore at the dock.' : 'Open tunnels cost 1 fuel per step.'}</small>
            </div>
          )}
          <div className={styles['drive']}>
            <div className={styles['dpad']} aria-label="Drill direction">
              <span className={styles['padCenter']} aria-hidden="true">▼</span>
              {directions.map(({ action, arrow, key }) => {
                const target = nextPosition(game, action);
                const tile = tileAt(game, target.x, target.y);
                return (
                  <button
                    key={action} className={styles[action]} disabled={!active}
                    aria-label={`Drill ${action}${tile ? `: ${labels[tile]} · ${moveCost(game, tile).fuel} fuel` : ': survey edge'}`}
                    title={`${arrow} / ${key} · ${tile ? `${labels[tile]} · ${moveCost(game, tile).fuel} fuel` : 'survey edge'}`}
                    onClick={() => dispatch(action)}
                  ><b>{arrow}</b><small>{key}</small></button>
                );
              })}
            </div>
            <div className={styles['driveActions']}>
              <button className={styles['coolButton']} disabled={!active || docked || game.heat === 0} onClick={() => dispatch('cool')}>
                <span>❄ Cool</span><small>−38 heat · 2 fuel</small>
              </button>
              <button className={styles['returnButton']} disabled={!active || docked || game.fuel < reserve} onClick={() => dispatch('return')}>
                <span>↑ Return</span><small>{reserve} fuel · bank ore</small>
              </button>
            </div>
          </div>
          <div className={styles['upgradeArea']}>
            <div className={styles['sectionLabel']}>
              <h2>{docked ? 'Dock workshop' : 'Rig systems'}</h2>
              <span>{docked ? 'PAY WITH BANKED ORE' : 'FIT UPGRADES AT DOCK'}</span>
            </div>
            <div className={styles['upgrades']}>
              {(['drill', 'tank', 'hold'] as const).map((kind) => {
                const level = game.upgrades[kind];
                const info = upgradeInfo[kind];
                const cost = upgradeCosts[kind][level];
                return (
                  <button
                    key={kind} className={styles['upgrade']}
                    disabled={!active || !docked || cost === undefined || game.credits < cost}
                    onClick={() => dispatch(kind)}
                    aria-label={`${info.name} ${level < 2 ? `upgrade ${level + 1}, ${cost} credits` : 'fully upgraded'}`}
                  >
                    <span className={styles['upgradeIcon']}>{info.icon}</span>
                    <span>
                      <strong>{info.name} <i>{'▪'.repeat(level)}{'▫'.repeat(2 - level)}</i></strong>
                      <small>{info.detail[level]}</small>
                    </span>
                    <b>{cost === undefined ? '✓' : `◈ ${cost}`}</b>
                  </button>
                );
              })}
            </div>
          </div>
          <div className={styles['utility']}>
            <button disabled={!active || docked} onClick={() => { emergencyRescue(live.current); sync(); }}>Emergency tow <small>−1 hull, lose cargo</small></button>
            <button onClick={() => restart()} aria-label="Restart mine">↺ Restart</button>
          </div>
        </aside>
      </div>
      <div className={styles['footer']}>
        <span role="status" aria-live="polite"><span key={game.serial} className={styles['message']}>{game.message}</span></span>
        <small>ARROWS / WASD · C COOL · R RETURN · P PAUSE</small>
      </div>
    </div>
  );
}
