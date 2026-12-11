import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { act, createGame, enemyKinds, pads, sellValue, snapshot, stats, stepSeconds, tick, towerKinds, waves } from './core.ts';
import type { Action, Game, TowerKind } from './core.ts';
import type { GardenScene } from './scene.ts';
import styles from './styles.module.css';

const kinds: TowerKind[] = ['ember', 'tide', 'prism'];
const symbols = { ember: '◆', tide: '◉', prism: '✦' };
function copy(game: Game): Game {
  return { ...game, towers: game.towers.map((tower) => ({ ...tower })), enemies: [...game.enemies] };
}

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const [selected, setSelected] = useState(1);
  const selectedRef = useRef(1);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GardenScene | null>(null);
  const accumulator = useRef(0);
  const [confirmReset, setConfirmReset] = useState(false);

  function select(index: number) {
    selectedRef.current = index;
    setSelected(index);
  }

  function changeSpeed() {
    const next = speed === 1 ? 2 : 1;
    speedRef.current = next;
    setSpeed(next);
  }
  function tone(kind: 'build' | 'launch' | 'win' | 'lose') {
    const context = audio.current;
    if (!context || context.state !== 'running') return;
    const frequencies = kind === 'win' ? [523, 659, 784, 1046] : kind === 'lose' ? [330, 262, 196] : kind === 'launch' ? [392, 523] : [659, 880];
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const at = context.currentTime + index * .09;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.055, at + .01);
      gain.gain.exponentialRampToValueAtTime(.001, at + .18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + .2);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }
  function dispatch(action: Action) {
    if (!act(live.current, action)) return;
    if (action.type === 'launch') accumulator.current = 0;
    tone(action.type === 'launch' ? 'launch' : 'build');
    setConfirmReset(false);
    setGame(copy(live.current));
  }
  function restart() {
    live.current = createGame();
    accumulator.current = 0;
    setGame(copy(live.current));
    setConfirmReset(false);
    tone('build');
  }
  async function toggleSound() {
    if (audio.current) {
      const context = audio.current;
      audio.current = null;
      setSound(false);
      await context.close();
      return;
    }
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      audio.current = context;
      await context.resume();
      if (audio.current !== context) return;
      setSound(true);
      tone('build');
    } catch {
      if (audio.current === context) { audio.current = null; setSound(false); }
      if (context && context.state !== 'closed') await context.close();
    }
  }
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let refresh = 0;
    let disposed = false;
    void import('./scene.ts').then(({ createGardenScene }) => {
      if (disposed) return;
      scene.current = createGardenScene(element, {
        read: () => ({ game: live.current, selected: selectedRef.current, interpolation: accumulator.current / stepSeconds }),
        select,
        fail: setError,
        advance: (dt) => {
          const current = live.current;
          if (current.phase !== 'wave' || current.paused) { accumulator.current = 0; return; }
          accumulator.current = Math.min(accumulator.current + dt * speedRef.current, stepSeconds * 8);
          const phase = current.phase;
          while (accumulator.current >= stepSeconds && current.phase === 'wave') {
            tick(current);
            accumulator.current -= stepSeconds;
          }
          if (current.phase !== phase) accumulator.current = 0;
          refresh += dt;
          if (refresh > .1 || current.phase !== phase) { refresh = 0; setGame(copy(current)); }
          if ((current.phase as Game['phase']) === 'won') tone('win');
          else if ((current.phase as Game['phase']) === 'lost') tone('lose');
        },
      });
    }).catch(() => {
      if (!disposed) setError('This garden needs WebGL 2. Enable hardware acceleration or try a modern browser, then reload.');
    });
    return () => {
      disposed = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => () => { void audio.current?.close(); }, []);

  const tower = game.towers.find((t) => t.pad === selected);
  const build = game.phase === 'build';
  const ended = game.phase === 'won' || game.phase === 'lost';
  const wave = waves[Math.min(game.wave, waves.length - 1)]!;
  const count = wave.groups.reduce((total, group) => total + group.count, 0);
  const total = game.phase === 'wave' ? game.enemies.length + game.schedule.length - game.spawned : 0;
  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['dashboard']} aria-label="Campaign status">
        <div>
          <span className={styles['eyebrow']}>BEACON</span>
          <strong className={styles['hearts']}>♥ {game.hearts}<small> / 10</small></strong>
        </div>
        <div>
          <span className={styles['eyebrow']}>LIGHT</span>
          <strong className={styles['coins']}>✧ {game.coins}</strong>
        </div>
        <div>
          <span className={styles['eyebrow']}>NIGHT</span>
          <strong>{Math.min(game.wave + 1, 6)}<small> / 6</small></strong>
        </div>
        <button className={styles['sound']} aria-pressed={sound} onClick={() => { void toggleSound(); }}>
          {sound ? '♫ Sound on' : '♪ Sound off'}
        </button>
      </div>
      <div className={styles['workspace']}>
        <div className={styles['stage']}>
          <div className={styles['scene']} ref={host} role="img" aria-label="Three-dimensional lantern garden. Spirits enter at the pink arch and follow the pale route to the golden beacon. Select sites with the letter buttons below." />
          <div className={styles['sceneLabel']}><span className={styles['liveDot']} />{build ? 'PREPARE THE ROUTE' : game.paused ? 'NIGHT PAUSED' : game.phase === 'wave' ? `${total} SPIRITS REMAIN` : game.phase === 'won' ? 'DAWN BREAKS' : 'BEACON FADED'}</div>
          <button className={styles['home']} onClick={() => scene.current?.home()} aria-label="Reset garden view">↺ View</button>
          <div className={styles['sceneHint']}>Drag to orbit · tap a site to select</div>
          {error && (
            <div className={styles['gpuError']} role="alert">
              <strong>The garden could not be shown</strong>
              <p>{error}</p>
              <button onClick={() => window.location.reload()}>Reload garden</button>
            </div>
          )}
          {ended && !error && (
            <div className={`${styles['outcome']} ${game.phase === 'won' ? styles['win'] : ''}`}>
              <span className={styles['outcomeIcon']}>{game.phase === 'won' ? '☀' : '☾'}</span>
              <h2>{game.phase === 'won' ? 'You kept the light.' : 'A new night awaits.'}</h2>
              <p>{game.phase === 'won'
                ? `${game.hearts} beacon light left · ${game.kills} spirits guided home`
                : `Reached night ${game.wave + 1}. Try Tide near a bend and Prism against groups.`}</p>
              <button onClick={restart}>Play another night ↗</button>
            </div>
          )}
        </div>
        <section className={styles['workshop']} aria-label="Lantern workshop">
          <div className={styles['forecast']}>
            <div><span className={styles['eyebrow']}>{ended ? 'THE NIGHT IS OVER' : game.phase === 'wave' ? 'ON THE ROUTE' : 'NEXT WAVE'}</span><strong>{wave.name}</strong></div>
            <span className={styles['waveCount']}>{count}<small>spirits</small></span>
            <p>{wave.groups.map((group) => `${group.count} ${enemyKinds[group.kind].name.toLowerCase()}${group.kind === 'dart' ? ' · fast' : group.kind === 'shell' ? ' · armor −3' : ''}`).join(' + ')}</p>
          </div>
          <div className={styles['sites']} role="group" aria-label="Build sites">
            {pads.map((pad, index) => {
              const built = game.towers.find((t) => t.pad === index);
              return (
                <button
                  key={pad.name}
                  aria-label={`Site ${pad.name}${built ? `, ${towerKinds[built.kind].name}, level ${built.level}` : ', empty'}`}
                  aria-pressed={selected === index}
                  onClick={() => select(index)}
                  className={selected === index ? styles['selectedSite'] : ''}
                >
                  {pad.name}
                  <span style={{ color: built ? towerKinds[built.kind].color : '#718b9d' }}>
                    {built ? symbols[built.kind] : '·'}
                  </span>
                </button>
              );
            })}
          </div>
          <div className={styles['siteHeading']}>
            <h2>Site {pads[selected]!.name}</h2>
            <span>{tower ? `${towerKinds[tower.kind].name} · ${tower.level === 2 ? 'radiant' : 'level 1'}` : 'Choose a lantern'}</span>
          </div>
          <div className={styles['towerChoices']}>
            {kinds.map((kind) => {
              const spec = towerKinds[kind];
              return (
                <button
                  key={kind}
                  className={styles['towerCard']}
                  style={{ '--tower': spec.color } as CSSProperties}
                  disabled={!build || !!tower || game.coins < spec.cost || !!error}
                  onClick={() => dispatch({ type: 'build', pad: selected, kind })}
                  aria-label={`Build ${spec.name} at ${pads[selected]!.name} for ${spec.cost} light`}
                >
                  <span className={styles['towerIcon']}>{symbols[kind]}</span>
                  <strong>{spec.name}<small>✧ {spec.cost}</small></strong>
                  <span className={styles['towerDescription']}>{spec.description}</span>
                </button>
              );
            })}
          </div>
          <div className={styles['towerTools']}>
            {tower ? <>
              <span className={styles['towerStats']}>Range {stats(tower).range.toFixed(1)} · {Math.round(stats(tower).damage)} damage</span>
              <button
                disabled={!build || tower.level === 2 || game.coins < towerKinds[tower.kind].upgrade || !!error}
                onClick={() => dispatch({ type: 'upgrade', pad: selected })}
              >
                {tower.level === 2 ? 'Radiant ✓' : `Upgrade ✧ ${towerKinds[tower.kind].upgrade}`}
              </button>
              <button disabled={!build || !!error} onClick={() => dispatch({ type: 'sell', pad: selected })}>
                Sell +{sellValue(tower)}
              </button>
            </> : <p>Lanterns auto-target the spirit nearest the beacon. Build and upgrade between waves.</p>}
          </div>
          <div className={styles['actions']}>
            {ended ? (
              <button className={styles['primary']} onClick={restart}>Play again ↗</button>
            ) : build ? (
              <button className={styles['primary']} disabled={!!error} onClick={() => dispatch({ type: 'launch' })}>
                Start wave {game.wave + 1}<span>→</span>
              </button>
            ) : (
              <button className={styles['primary']} onClick={() => dispatch({ type: 'pause' })}>
                {game.paused ? 'Resume night ▶' : 'Pause night Ⅱ'}
              </button>
            )}
            <button className={styles['speed']} aria-label={`Game speed ${speed} times. Change speed`} onClick={changeSpeed}>×{speed}</button>
            {!ended && (
              <button className={styles['reset']} onClick={() => setConfirmReset((value) => !value)} aria-label="Restart campaign">↻</button>
            )}
          </div>
          {confirmReset ? (
            <div className={styles['confirm']}>
              <span>Start over?</span>
              <button onClick={restart}>Restart</button>
              <button onClick={() => setConfirmReset(false)}>Keep playing</button>
            </div>
          ) : (
            <div className={styles['status']} role="status">
              {game.paused ? 'Paused. Take your time — the light will wait.' : game.message}
            </div>
          )}
          <div className={styles['legend']}>
            <span>◆ Rapid</span><span>◉ Slow</span><span>✦ Splash</span>
          </div>
        </section>
      </div>
    </div>
  );
}
