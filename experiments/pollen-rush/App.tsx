import { useEffect, useRef, useState } from 'react';
import { tracks } from './course.ts';
import { clock, order, places, points, racers, retryGoal, standings } from './core.ts';
import { Game, type Snapshot } from './race.ts';
import { load } from './save.ts';
import s from './styles.module.css';

function Trophy() {
  return <svg viewBox="0 0 100 96" className={s['trophy']} aria-hidden="true">
    <g stroke="#673735" strokeWidth="4" strokeLinejoin="round">
      <path d="M31 15H7Q9 46 36 48M68 15H93Q91 46 64 48" fill="none" stroke="#ffbf35" strokeWidth="8"/>
      <path d="M23 8H77C77 44 66 54 55 56L56 71L72 78V86H28V78L44 71L45 56Q23 49 23 8Z" fill="#ffad32"/>
      <path d="M24 8H65Q64 52 44 50Q27 43 24 8Z" fill="#ffdc50" stroke="none"/>
      <path d="M20 8H80M26 86H74" stroke="#ffed74" strokeWidth="8"/>
      <path d="M49 16L54 27L66 28L56 36L59 47L49 41L39 47L42 36L32 28L44 27Z" fill="#fff7bd" strokeWidth="2"/>
    </g>
  </svg>;
}

function Results({ ui, game }: { ui: Snapshot; game: Game }) {
  const last = ui.results.at(-1)!;
  const ranks = standings(ui.results);
  const race = order(last.times);
  const place = race.indexOf(0);
  const final = ui.results.length === tracks.length;
  const winner = ranks[0]!.id;
  const cupPlace = ranks.findIndex(r => !r.id);
  const margin = Math.abs(last.times[0]! - last.times[race[place ? 0 : 1]!]!);
  const target = retryGoal(ui.results);
  const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's');
  const details = [count(last.hits, 'hit'), count(last.flights, 'flight')];
  if (ui.stage >= 2) details.push(count(last.hoops, 'hoop'));
  if (ui.stage > 0) details.push(count(last.skips, 'touchdown'));
  const won = final ? winner === 0 : place === 0;
  return <>
    {won && <div aria-hidden="true" className={s['confetti']}>
      {Array.from({ length: 38 }, (_, i) => <i key={i} style={{
        left: (i * 37 % 100) + '%', animationDelay: (i % 8 * .08) + 's',
        background: ['#ffcd30', '#5bffc9', '#ff4d69', '#fff6ce'][i % 4],
      }}/>) }
    </div>}
    <section className={s['results']} aria-label="Results">
    {final && !winner && <Trophy/>}
    <div>
      <b className={s['eyebrow']}>{final ? 'Garden cup · final' : tracks[ui.stage]!.name + ' · finish'}</b>
      <h2>{final ? winner ? places[cupPlace] + ' in the cup' : 'You won the cup!' : place ? places[place] + ' place' : 'First across!'}</h2>
      <p>{places[place]} · {margin.toFixed(2)}s {place ? 'behind ' + racers[race[0]!]!.name : 'ahead of ' + racers[race[1]!]!.name}</p>
      {ui.best !== undefined && <b>{Math.abs(ui.best - last.times[0]!).toFixed(2)}s {ui.best > last.times[0]! ? 'faster' : 'off your best'}</b>}
      {last.closing !== undefined && <div>Last quarter · {Math.abs(last.closing).toFixed(2)}s {last.closing > 0 ? 'gained' : 'lost'}</div>}
      <p>{details.join(' · ')}</p>
      {target && <b className={s['target']}>{target}</b>}
    </div>
    <table>
      <thead><tr><th>Cup</th><th>Race time</th><th>Won</th><th>Total</th></tr></thead>
      <tbody>{ranks.map(({ id, score }, i) => <tr key={id} className={id ? '' : s['player']}>
        <td>{i + 1}. {racers[id]!.name}</td><td>{clock(last.times[id]!)}</td><td>+{points[race.indexOf(id)]}</td><td>{score}</td>
      </tr>)}</tbody>
    </table>
    <div className={s['actions']}>
      <button className={s['go']} onClick={() => game.reset(final ? 'new' : 'next')}>{final ? 'New cup' : 'Next race'}</button>
      <button onClick={() => game.reset('retry')}>Retry race</button>
    </div>
    </section>
  </>;
}

function Controls({ game, ui }: { game: Game; ui: Snapshot }) {
  function steerButton(dir: number) {
    const left = dir < 0;
    return <button aria-label={left ? 'Steer left' : 'Steer right'}
      className={ui.held === dir ? s['pressed'] : ''}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        game.move(dir);
      }} onLostPointerCapture={() => game.release(dir)}
      onClick={e => { if (!e.detail) game.move(dir, false); }}>
      <span aria-hidden="true">{left ? '◀' : '▶'}</span> {left ? 'Left' : 'Right'}
    </button>;
  }
  return <div className={s['controls']}>
    {steerButton(-1)}
    <button className={s['fly']} onClick={game.fly}>
      {ui.air ? 'Flying' : 'Fly'} <span aria-label={ui.charges + ' flights left'}>{ui.charges > 0 ? '●' : '○'}{ui.charges > 1 ? '●' : '○'}</span>
      <i style={{ width: ui.air * 100 + '%' }}/>
    </button>
    {steerButton(1)}
  </div>;
}

export function App() {
  const [game] = useState(() => new Game(load()));
  const [ui, show] = useState(() => game.inspect());
  const [wide, expand] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = ui.mode === 'running';
  const track = tracks[ui.stage]!;
  const cup = standings(ui.results);
  const cupPlace = cup.findIndex(r => !r.id);
  const leader = cup[0]!;
  const gap = ui.gap === 0 ? 'level' : Math.abs(ui.gap) + ' m ' + (ui.gap > 0 ? 'behind' : 'ahead');
  useEffect(() => game.bind(canvas.current!, show), [game]);
  useEffect(() => {
    const sync = () => expand(document.fullscreenElement === root.current);
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) expand(false);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', close);
    };
  }, []);
  function toggleView() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => expand(false));
    else if (!wide && root.current?.requestFullscreen) void root.current.requestFullscreen().catch(() => expand(true));
    else expand(!wide);
  }
  return <div className={s['root'] + (wide ? ' ' + s['wide'] : '')} ref={root}>
    <div className={s['bar']}>
      <strong><span>{ui.stage + 1}/7</span> {track.name}</strong>
      <button onClick={game.toggle} aria-pressed={ui.sound} aria-label="Sound">{ui.sound ? 'Sound on' : 'Muted'}</button>
      <button onClick={toggleView}>{wide ? 'Exit' : 'Expand'}</button>
      {running && <button onClick={game.pause}>{ui.training ? 'End trial' : 'Pause'}</button>}
    </div>
    {ui.warning && <div role="alert" className={s['warning']}>{ui.warning}</div>}
    <div className={s['play']}>
      <canvas ref={canvas} aria-label="Five-lane garden track. You are the red ladybug." className={running ? s['active'] : ''}
        onPointerDown={e => {
          if (running && !e.button) { e.currentTarget.setPointerCapture(e.pointerId); game.aim(e.clientX); }
        }} onPointerMove={e => { if (running && e.currentTarget.hasPointerCapture(e.pointerId)) game.aim(e.clientX); }}/>
      {running && <>
        <div className={s['hud']}>
          <strong>{ui.place}</strong>
          <div className={s['route']}>{ui.positions.map((pct, id) => <i key={id} style={{ left: pct * 100 + '%', backgroundColor: racers[id]!.coat }}/>)}</div>
          <span>{ui.remaining} m</span>
        </div>
        <div className={s['gap']}>{ui.training ? 'Practice · P to finish' : ui.comparison || racers[ui.rival]!.name + ' · ' + gap}</div>
        <div className={s['readout']}><span>{ui.speed} m/s</span><strong>{ui.message}</strong><span>{ui.clock}</span></div>
      </>}
      {ui.mode === 'ready' && <section className={s['ready']}>
        <b className={s['eyebrow']}>{ui.stage ? 'After ' + ui.stage + ' · ' + places[cupPlace] + ' · ' + cup[cupPlace]!.score + ' pts' : 'Garden cup · 7 races'}</b>
        {ui.stage > 0 && leader.id !== 0 && <div>{racers[leader.id]!.name} leads with {leader.score}</div>}
        <h2>{ui.stage ? track.name : 'Race for the cup'}</h2>
        {!ui.target && <p>{track.tip}</p>}
        {ui.best !== undefined ? <small>Your best here · {clock(ui.best)}{ui.target && <><br/>{ui.target}</>}</small> :
          ui.stage === 0 && <small>Carry up to two flights. Brackets show where you’ll land.</small>}
        <div className={s['actions']}>
          <button className={s['go']} onClick={game.begin}>Start race</button>
          <button onClick={game.train}>Try controls</button>
        </div>
      </section>}
      {ui.mode === 'paused' && <section className={s['ready']}>
        <h2>Paused · {ui.place}</h2>
        <p>{track.tip}</p>
        <div className={s['actions']}>
          <button className={s['go']} onClick={game.begin}>Resume</button>
          <button onClick={() => game.reset('retry')}>Retry race</button>
          <button onClick={game.confirm}>New cup</button>
        </div>
      </section>}
      {ui.mode === 'confirm' && <section className={s['ready']}>
        <h2>Start a new cup?</h2><p>This will replace your seven-race progress.</p>
        <div className={s['actions']}><button onClick={game.cancel}>Keep racing</button><button onClick={() => game.reset('new')}>Replace cup</button></div>
      </section>}
      {ui.mode === 'finished' && <Results ui={ui} game={game}/>}
    </div>
    {running ? <Controls game={game} ui={ui}/> : ui.mode !== 'finished' && <div className={s['help']}>
      <span>Tap or hold <kbd>←</kbd> <kbd>→</kbd> or drag across lanes</span>
      <span><kbd>Space</kbd> to fly · <kbd>P</kbd> to pause</span>
    </div>}
  </div>;
}
