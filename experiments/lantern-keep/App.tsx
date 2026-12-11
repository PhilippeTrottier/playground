import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { act, createGame, enemyKinds, pads, sellValue, snapshot, stats, stepSeconds, tick, towerKinds, watches, waves } from './core.ts';
import type { Action, Game, TowerKind, Watch } from './core.ts';
import { flightSeconds, GardenAudio } from './feedback.ts';
import type { Cue } from './feedback.ts';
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
  const [preview, setPreview] = useState<TowerKind>('ember');
  const previewRef = useRef<TowerKind>('ember');
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(false);
  const [soundPending, setSoundPending] = useState(false);
  const audio = useRef(new GardenAudio());
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GardenScene | null>(null);
  const accumulator = useRef(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(''), 1800);
    return () => clearTimeout(timeout);
  }, [feedback]);

  function select(index: number) {
    selectedRef.current = index;
    setSelected(index);
    audio.current.play('select'); scene.current?.cue('select', index);
  }

  function changeSpeed() {
    const next = speed === 1 ? 2 : 1;
    speedRef.current = next;
    setSpeed(next);
    audio.current.play('speed'); setFeedback(`Speed ×${next}.`);
  }
  function dispatch(action: Action) {
    const keyboard = document.activeElement?.matches(':focus-visible');
    if (!act(live.current, action)) { audio.current.play('reject'); return; }
    if (action.type === 'launch') accumulator.current = 0;
    const cue: Cue = action.type === 'pause' ? live.current.paused ? 'pause' : 'resume' : action.type;
    if (action.type === 'pause') audio.current.stop();
    audio.current.play(cue); scene.current?.cue(cue, 'pad' in action ? action.pad : undefined);
    setFeedback('');
    setConfirmReset(false);
    setGame(copy(live.current));
    if (keyboard && 'pad' in action && ['build', 'upgrade', 'sell'].includes(action.type)) root.current?.querySelector<HTMLButtonElement>(`button[data-site="${action.pad}"]`)?.focus();
  }
  function restart(watch: Watch = live.current.watch) {
    audio.current.stop(); scene.current?.reset();
    live.current = createGame(watch);
    accumulator.current = 0;
    setGame(copy(live.current));
    setConfirmReset(false);
    setFeedback(`${watches[watch].name}. ${watches[watch].description}.`);
    audio.current.play('restart');
  }
  async function toggleSound() {
    if (soundPending) return;
    setSoundPending(true);
    if (sound) {
      setSound(false);
      await audio.current.disable();
      setSoundPending(false);
      return;
    }
    try {
      const enabled = await audio.current.enable();
      setSound(enabled);
      if (enabled) audio.current.play('build');
      else setFeedback('Sound could not start. Try enabling it again.');
    } catch (error) {
      console.warn('Lantern Keep audio could not start', error);
      setSound(false); setFeedback('Sound could not start. Try enabling it again.');
    } finally { setSoundPending(false); }
  }
  async function toggleView() {
    audio.current.play('view');
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false); return;
    }
    setExpanded(true);
    try { await root.current?.requestFullscreen(); } catch { /* Expanded layout remains available. */ }
  }
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let refresh = 0;
    let disposed = false;
    void import('./scene.ts').then(({ createGardenScene }) => {
      if (disposed) return;
      scene.current = createGardenScene(element, {
        read: () => ({ game: live.current, selected: selectedRef.current, preview: previewRef.current, interpolation: accumulator.current / stepSeconds }),
        select,
        fail: setError,
        advance: (dt) => {
          const current = live.current;
          if (current.phase !== 'wave') { accumulator.current = 0; return; }
          if (current.paused) return;
          accumulator.current = Math.min(accumulator.current + dt * speedRef.current, stepSeconds * 8);
          const phase = current.phase;
          while (accumulator.current >= stepSeconds && current.phase === 'wave') {
            const events = tick(current);
            scene.current?.present(events);
            for (const event of events) {
              if (event.type === 'leak') audio.current.play('leak');
              else {
                audio.current.play(event.shot.kind);
                audio.current.play(event.shot.impacts.some((impact) => impact.lethal) ? 'death' : 'hit', flightSeconds);
              }
            }
            accumulator.current -= stepSeconds;
          }
          if (current.phase !== phase) accumulator.current = 0;
          refresh += dt;
          if (refresh > .1 || current.phase !== phase) { refresh = 0; setGame(copy(current)); }
          if (current.phase !== phase) audio.current.play((current.phase as Game['phase']) === 'won' ? 'win' : (current.phase as Game['phase']) === 'lost' ? 'lose' : 'clear');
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
  useEffect(() => {
    if (!expanded) return;
    function containFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])].filter((button) => button.getClientRects().length);
      const first = buttons[0]; const last = buttons.at(-1);
      if (!first || !last) return;
      if (!root.current?.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault(); (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener('keydown', containFocus);
    return () => document.removeEventListener('keydown', containFocus);
  }, [expanded]);
  useEffect(() => {
    const engine = audio.current;
    function visibility() { if (document.hidden) engine.stop(); }
    function fullscreen() { if (!document.fullscreenElement) setExpanded(false); }
    function key(event: KeyboardEvent) { if (event.key === 'Escape') setExpanded(false); }
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('visibilitychange', visibility); document.removeEventListener('fullscreenchange', fullscreen); document.removeEventListener('keydown', key); void engine.disable(); };
  }, []);

  const tower = game.towers.find((t) => t.pad === selected);
  const build = game.phase === 'build';
  const ended = game.phase === 'won' || game.phase === 'lost';
  const wave = waves[Math.min(game.wave, waves.length - 1)]!;
  const count = wave.groups.reduce((total, group) => total + group.count, 0);
  const total = game.phase === 'wave' ? game.enemies.length + game.schedule.length - game.spawned : 0;
  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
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
        <button className={styles['sound']} disabled={soundPending} aria-pressed={sound} onClick={() => { void toggleSound(); }}>
          {soundPending ? 'Starting sound…' : sound ? '♫ Sound on' : '♪ Sound off'}
        </button>
      </div>
      <div className={styles['workspace']}>
        <div className={styles['stage']}>
          <div className={styles['scene']} ref={host} role="img" aria-label="Three-dimensional lantern garden. Spirits enter at the pink arch and follow the pale route to the golden beacon. Select sites with the letter buttons below." />
          <div className={styles['sceneLabel']}><span className={styles['liveDot']} />{build ? 'PREPARE THE ROUTE' : game.paused ? 'NIGHT PAUSED' : game.phase === 'wave' ? `${total} SPIRITS REMAIN` : game.phase === 'won' ? 'DAWN BREAKS' : 'BEACON FADED'}</div>
          <div className={styles['viewTools']}>
            <button onClick={() => { scene.current?.home(); audio.current.play('view'); setFeedback('Garden view reset.'); }} aria-label="Reset garden view">↺ View</button>
            <button onClick={() => { void toggleView(); }} aria-label={expanded ? 'Exit fullscreen garden' : 'Fullscreen garden'}>{expanded ? '↙ Exit' : '⛶'}</button>
          </div>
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
                : `Reached night ${game.wave + 1} · ${game.kills} spirits guided home. Rearrange your lanterns and try again.`}</p>
              <button onClick={() => restart()}>Play another night ↗</button>
            </div>
          )}
        </div>
        <section className={styles['workshop']} aria-label="Lantern workshop">
          {game.wave === 0 && build && game.towers.length === 0 && <div className={styles['watchChoices']} role="group" aria-label="Choose a watch">
            {(Object.keys(watches) as Watch[]).map((watch) => <button key={watch} aria-pressed={game.watch === watch} onClick={() => restart(watch)}><strong>{watches[watch].name}</strong><span>{watches[watch].description}</span></button>)}
          </div>}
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
                  data-site={index}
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
            <span>{tower ? `${towerKinds[tower.kind].name} · ${tower.level === 2 ? 'radiant' : 'level 1'}` : build ? `${towerKinds[preview].name} reach preview` : 'Empty site'}</span>
          </div>
          {build && !tower && <div className={styles['towerChoices']}>
            {kinds.map((kind) => {
              const spec = towerKinds[kind];
              return (
                <button
                  key={kind}
                  className={styles['towerCard']}
                  style={{ '--tower': spec.color } as CSSProperties}
                  disabled={game.coins < spec.cost || !!error}
                  onClick={() => dispatch({ type: 'build', pad: selected, kind })}
                  onPointerEnter={() => { previewRef.current = kind; setPreview(kind); }}
                  onFocus={() => { previewRef.current = kind; setPreview(kind); }}
                  aria-label={`Build ${spec.name} at ${pads[selected]!.name} for ${spec.cost} light`}
                >
                  <span className={styles['towerIcon']}>{symbols[kind]}</span>
                  <strong>{spec.name}<small>✧ {spec.cost}</small></strong>
                  <span className={styles['towerDescription']}>{spec.description}</span>
                </button>
              );
            })}
          </div>}
          {tower && <div className={styles['towerDetail']} style={{ '--tower': towerKinds[tower.kind].color } as CSSProperties}>
            <span className={styles['towerIcon']}>{symbols[tower.kind]}</span>
            <div><strong>{towerKinds[tower.kind].name}</strong><p>{towerKinds[tower.kind].description}</p><span>{tower.hits} shots · {stats(tower).damage.toFixed(1)} damage · {stats(tower).range.toFixed(1)} range</span></div>
            {!ended && <div className={styles['targeting']} role="group" aria-label="Target priority">
              <button disabled={!!error} aria-pressed={(tower.priority ?? 'first') === 'first'} onClick={() => dispatch({ type: 'target', pad: selected, priority: 'first' })}>First to beacon</button>
              <button disabled={!!error} aria-pressed={tower.priority === 'strong'} onClick={() => dispatch({ type: 'target', pad: selected, priority: 'strong' })}>Strongest</button>
            </div>}
          </div>}
          <div className={styles['towerTools']}>
            {tower ? <>
              {build ? <>
              <button
                disabled={!build || tower.level === 2 || game.coins < towerKinds[tower.kind].upgrade || !!error}
                onClick={() => dispatch({ type: 'upgrade', pad: selected })}
              >
                {tower.level === 2 ? 'Radiant ✓' : `Upgrade ✧ ${towerKinds[tower.kind].upgrade}`}
              </button>
              <button disabled={!build || !!error} onClick={() => dispatch({ type: 'sell', pad: selected })}>
                Sell +{sellValue(tower)}
              </button>
              </> : <p>{ended ? `${watches[game.watch].name} finished. Restart to try a different arrangement.` : 'Change target priority at any time. Build and upgrade between waves.'}</p>}
            </> : <p>{build ? 'Select a site, then choose a lantern. Build and upgrade between waves.' : 'Select a lantern to inspect its reach and change target priority.'}</p>}
          </div>
          <div className={styles['actions']}>
            {ended ? (
              <button className={styles['primary']} onClick={() => restart()}>Play again ↗</button>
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
              <button className={styles['reset']} onClick={() => { setConfirmReset((value) => !value); audio.current.play('select'); }} aria-label="Restart campaign">↻</button>
            )}
          </div>
          {confirmReset ? (
            <div className={styles['confirm']}>
              <span>Start over?</span>
              <button onClick={() => restart()}>Restart</button>
              <button onClick={() => { setConfirmReset(false); audio.current.play('select'); }}>Keep playing</button>
            </div>
          ) : (
            <div className={styles['status']} role="status">
              {game.paused ? 'Paused. Change target priorities or resume when ready.' : feedback || game.message}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
