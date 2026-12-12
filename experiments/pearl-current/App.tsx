import { useEffect, useRef, useState } from 'react';
import { storageKey } from '../../src/shared/storage.ts';
import license from './assets/WORDS-LICENSE.txt?raw';
import octopus from './assets/octopus.svg';
import palace from './assets/palace.svg';
import { adjacent, arrows, face, flows, squares } from './board.ts';
import { bonuses, canSwitch, casts, current, depths, names, opening, play, problem, restore, retryScore, reward, start, switchRoute } from './core.ts';
import type { Dictionary, Dive, Move } from './core.ts';
import { Grid } from './Grid.tsx';
import { Chimes } from './sound.ts';
import css from './styles.module.css';

const pearlCount = (n: number) => n + (n === 1 ? ' pearl' : ' pearls');
const key = storageKey('pearl-current', 'voyage');
const fresh = () => start(crypto.getRandomValues(new Uint32Array(1))[0]!);

function load(dictionary: Dictionary) {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return { ...restore(saved, dictionary), warning: '' };
    return { dive: fresh(), muted: false, record: 0, warning: '' };
  } catch {
    return { dive: fresh(), muted: false, record: 0, warning: 'Could not load a save. Starting fresh.' };
  }
}

type Trace = { path: number[]; points: number; pearls: number };

function Heading({ dive, change, other }: { dive: Dive; change: () => void; other: Trace | undefined }) {
  const scouting = canSwitch(dive);
  const route = dive.route.deep ? 'Deep' : 'Shallows';
  return <div className={css['heading']}>
    <div><small>Reef {dive.reef + 1}{!scouting && ' / ' + depths}{(scouting || dive.route.deep) && ' · ' + route}</small>
      <h2>{names[dive.reef]}</h2></div>
    {scouting
      ? <button type="button" onClick={change}>
        Try {dive.route.deep ? 'Shallows' : 'Deep'}
        {!!other?.points && <span>+{other.points} · {pearlCount(other.pearls)}</span>}
      </button>
      : <img src={octopus} alt="" />}
  </div>;
}

function RouteChoice({ dive: s, act }: { dive: Dive; act: (move: Move) => void }) {
  const next = s.reef + 1;
  const shallows = opening(s, false);
  const deep = opening(s, true);
  return <section className={css['choice']} aria-live="polite">
    <div className={css['report']}>
      <img src={octopus} alt="" />
      <div>
        <h2>{names[s.reef]} cleared!</h2>
        <p>{s.points} pts · +{(casts - s.words.length) * 3} for unused words{s.route.deep && ' · +25 deep'}</p>
      </div>
    </div>
    <h3>Reef {next + 1} / {depths} · {names[next]}</h3>
    <div className={css['routes']}>
      {[shallows, deep].map(board => {
        const r = board.route;
        const name = r.deep ? 'Deep +25' : 'Shallows';
        const goals = pearlCount(board.pearls.length) + ' · ' + r.goal + ' pts';
        return <button key={name} type="button" data-deep={r.deep}
          aria-label={name + ', flow ' + flows[r.flow] + ', ' + goals + ', +2 ' + bonuses[r.bonus]}
          onClick={() => act({ kind: 'next', deep: r.deep })}>
          <strong>{name} {arrows[r.flow]}</strong>
          <span className={css['chart']} aria-hidden="true">
            {squares.map(i => {
              const count = board.pearls.filter(p => p === i).length;
              return <span key={i}>
                <span className={css['face']}>{face(board.letters.charAt(i)).toUpperCase()}</span>
                {count > 0 && <span className={css['pearls']}><i />{count === 2 && <i />}</span>}
                {i === board.star && <span className={css['star']}>★</span>}
              </span>;
            })}
          </span>
          <b>{goals}</b>
          <span>+2 · {bonuses[r.bonus]}</span>
        </button>;
      })}
    </div>
    <div className={css['tips']}>
      <p>Try both boards. Play a word or spend a tool to lock your route.</p>
      <p>{shallows.tools} {shallows.tools === 1 ? 'tool' : 'tools'}{next >= 3 && ' · Twin pearls need two words'}{next >= 5 && ' · Flow turns each word'}</p>
    </div>
  </section>;
}

function Outcome({ dive: s, act, reset, record }: {
  dive: Dive; act: (move: Move) => void; reset: (same: boolean) => void; record: number;
}) {
  const next = s.reef + 1;
  const missing = Math.max(s.route.goal - s.points, 0);
  const win = s.phase === 'won';
  if (s.phase === 'choice') return <RouteChoice dive={s} act={act} />;
  return <section className={css['outcome']} aria-live="polite">
    {win ? <img className={css['palace']} src={palace} alt="" /> : <img src={octopus} alt="" />}
    <small>Reef {next} / {depths} · {s.score} voyage points</small>
    <h2>{win ? 'Pearl Palace reached!' : 'Out of words'}</h2>
    {s.phase === 'lost' && <>
      <p>Still needed {[
        s.pearls.length > 0 && s.pearls.length + (s.pearls.length === 1 ? ' pearl' : ' pearls'),
        missing > 0 && missing + ' points',
      ].filter(Boolean).join(' and ')}.</p>
      <p>{s.pearls.length ? 'Swap a tricky letter off a pearl, then trace through it.' : 'Start on the star or try for a longer word.'}</p>
      <p>Retrying drops this reef’s {s.points} points and costs {s.score - s.points - retryScore(s)} banked points.</p>
      <button className={css['primary']} onClick={() => act({ kind: 'retry' })}>Retry reef · return to {retryScore(s)} points</button>
    </>}
    {win && <>
      <p>All ten reefs cleared · {s.log.filter(m => m.kind === 'next' && m.deep).length} deep routes · {s.retries} retries</p>
      <p>{s.log.filter(m => m.kind === 'word').length} words played · Longest word <b>{s.longest.toUpperCase()}</b></p>
      <h3>{record === s.score ? 'Best voyage!' : 'Personal best'} · {record}</h3>
    </>}
    <div className={css['buttons']}>
      <button onClick={() => reset(true)}>Replay voyage</button>
      <button onClick={() => reset(false)}>New voyage</button>
    </div>
  </section>;
}

export function App({ dictionary }: { dictionary: Dictionary }) {
  const [state, setState] = useState(() => load(dictionary));
  const { dive: s, muted, warning } = state;
  const [chimes] = useState(() => new Chimes());
  const [path, setPath] = useState<number[]>([]);
  const [other, setOther] = useState<Trace>();
  const [swap, setSwap] = useState(false);
  const [stir, setStir] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [asking, setAsking] = useState(false);
  const [forget, setForget] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const selected = reward(s, path);
  const blocked = problem(s, path, dictionary);
  const total = s.route.pearls + Math.floor(s.reef / 3);
  const playing = s.phase === 'playing';
  const left = casts - s.words.length;
  const needed = Math.max(0, s.route.goal - s.points);
  const remaining = [
    s.pearls.length && pearlCount(s.pearls.length),
    needed && needed + (needed === 1 ? ' point' : ' points'),
  ].filter(Boolean).join(' and ');

  useEffect(() => {
    const hidden = () => { if (document.hidden) chimes.stop(); };
    const resize = () => setExpanded(document.fullscreenElement === root.current);
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('fullscreenchange', resize);
    return () => {
      chimes.dispose();
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('fullscreenchange', resize);
    };
  }, [chimes]);

  function persist(dive: Dive, quiet = muted, record = state.record) {
    if (dive.phase === 'won') record = Math.max(dive.score, record);
    let warning = '';
    try {
      localStorage.setItem(key, JSON.stringify({ version: 1, seed: dive.seed, log: dive.log, muted: quiet, record }));
    } catch { warning = 'Save unavailable. Keep this tab open.'; }
    setState({ dive, muted: quiet, record, warning });
  }

  function sound(cue: Parameters<Chimes['play']>[0], step = 0) {
    if (!muted) chimes.play(cue, step);
  }

  function notice(text = '', invalid = false) {
    setMessage(text);
    setError(invalid);
    if (invalid) sound('error');
  }

  function clear() {
    setPath([]);
    setSwap(false);
    setStir(false);
    notice();
  }

  function restart(same: boolean, forgetRecord = false) {
    menu.current?.close();
    clear();
    setOther(undefined);
    sound('start');
    persist(same ? start(s.seed) : fresh(), muted, forgetRecord ? 0 : state.record);
  }

  function changeRoute() {
    const next = switchRoute(s);
    if (next === s) return;
    setOther(swap ? undefined : { path, points: blocked ? 0 : selected.total, pearls: selected.pearls });
    setPath(other?.path ?? []);
    setSwap(false);
    notice(next.route.deep ? 'Deep · +25 on clear' : 'Shallows');
    sound(next.route.deep ? 'dive' : 'surface');
    persist(next);
  }

  function act(move: Move) {
    const next = play(s, move, dictionary);
    if (s === next) {
      notice(move.kind === 'word' ? blocked : !s.tools ? 'No tools left this reef' : 'Choose two different letters', true);
      return;
    }
    clear();
    setOther(undefined);
    persist(next);
    if (move.kind === 'word') {
      sound(next.phase === 'playing' ? selected.pearls ? 'pearl' : 'word' : next.phase === 'choice' ? 'clear' : next.phase);
      notice(selected.word.toUpperCase() + '  +' + selected.total + (selected.pearls ? '  ·  +' + pearlCount(selected.pearls) : ''));
    } else {
      sound(move.kind === 'next' || move.kind === 'retry' ? 'start' : move.kind);
      if (move.kind === 'swap' || move.kind === 'stir') notice(move.kind === 'swap' ? 'Letters swapped' : 'Fresh letters');
    }
  }

  function choose(i: number, drag: boolean) {
    setStir(false);
    const last = path.at(-1);
    if (swap && last !== undefined && last !== i) { act({ kind: 'swap', a: last, b: i }); return; }
    if (i === last && drag) return;
    if (i === last || i === path.at(-2)) {
      setPath(path.slice(0, -1));
      notice();
      sound('back');
    } else if (path.includes(i)) notice('Use each tile once', true);
    else if (last !== undefined && !adjacent(last, i)) notice('Connect neighboring tiles', true);
    else {
      setPath([...path, i]);
      sound('pick', path.length);
      notice();
    }
  }

  function immersion() {
    if (expanded) {
      setExpanded(false);
      if (document.fullscreenElement === root.current) void document.exitFullscreen().catch(() => undefined);
    } else {
      setExpanded(true);
      if (root.current?.requestFullscreen) void root.current.requestFullscreen().catch(() => setExpanded(true));
    }
  }

  const extras = [
    selected.star && '★ +2', selected.special && 'Reef +2',
    selected.gems && 'Rare +' + 2 * selected.gems,
  ].filter(Boolean).join(' · ');
  const hint = swap ? path.length ? 'Choose a second letter' : 'Choose any two letters · 1 tool'
    : path.length ? blocked || [extras, selected.pearls && '+' + pearlCount(selected.pearls)].filter(Boolean).join(' · ') || 'Ready to play'
    : left === 1 ? 'Last word! Need ' + remaining
    : canSwitch(s) ? 'Play a word or use a tool to lock this route.'
    : s.words.length ? 'Still needed · ' + remaining : 'Drag or tap 3+ tiles, including diagonals.';
  const preview = path.length ? selected.word.toUpperCase() + (blocked ? '' : '  +' + selected.total)
    : swap ? 'Swap letters' : message && !error ? message : 'Collect all pearls and hit the points goal';

  return <div className={css['sea']} ref={root} data-wide={expanded} data-depth={s.reef} onKeyDown={e => {
    if (e.key === 'Escape' && expanded && !menu.current?.open && !path.length && !swap) setExpanded(false);
  }}>
    <div className={css['toolbar']}>
      <b>Voyage · {s.score}</b>
      <button onClick={() => {
        if (muted) chimes.play('click'); else chimes.stop();
        persist(s, !muted);
      }}>Sound {muted ? 'off' : 'on'}</button>
      <button onClick={immersion}>{expanded ? 'Exit' : 'Expand'}</button>
      <button onClick={() => { setAsking(false); menu.current?.showModal(); sound('click'); }}>Menu</button>
    </div>
    {warning && <div role="alert" className={css['warning']}>{warning}</div>}
    {playing ? <div className={css['layout']}>
      <div className={css['info']}>
        <Heading dive={s} change={changeRoute} other={other} />
        <div className={css['stats']}>
          <div><b>{total - s.pearls.length}/{total}</b> {!s.pearls.length && '✓ '}Pearls</div>
          <div><b>{s.points}/{s.route.goal}</b> {!needed && '✓ '}Points</div>
          <div data-last={left === 1}><b>{left}</b> {left === 1 ? 'Last word' : 'Words left'}</div>
        </div>
        <div className={css['bonuses']}>
          <span data-earned={!blocked && selected.star}><strong>★</strong> Start +2</span>
          <span data-earned={!blocked && selected.special}>{!s.pearls.length && [0, 7].includes(s.route.bonus)
            ? 'All pearls collected' : bonuses[s.route.bonus] + ' +2'}</span>
        </div>
        <div className={css['scoring']}>
          <span>3 tiles <b>2 pts</b></span><span>4 tiles <b>4 pts</b></span>
          <span>5 tiles <b>7 pts</b></span><span>Extra <b>+4 each</b></span>
        </div>
      </div>
      <Grid dive={s} path={path} swap={swap} choose={choose}
        cancel={() => { clear(); sound('back'); }} submit={() => act({ kind: 'word', path })}
        back={() => { setPath(path.slice(0, -1)); notice(); sound('back'); }} />
      <div className={css['controls']}>
        <div className={css['preview']} aria-live="polite" data-error={error}>
          <b>{preview}</b>
          <span>{error ? message : hint}</span>
        </div>
        <div className={css['buttons']}>
          <button onClick={() => { clear(); sound('back'); notice('Selection cleared'); }}>{swap ? 'Cancel' : 'Clear'}</button>
          <button className={css['primary']} aria-disabled={!!blocked || swap}
            onClick={() => swap ? notice('Choose two letters to swap', true) : act({ kind: 'word', path })}>Play word</button>
        </div>
        <div className={css['tools']}>
          <span>Tools · {s.tools}</span>
          <button aria-pressed={swap} onClick={() => {
            if (!s.tools) return notice('No tools left this reef', true);
            clear(); setSwap(!swap); sound('click');
          }}>Swap</button>
          <button onClick={() => {
            if (!s.tools) return notice('No tools left this reef', true);
            sound('click'); setStir(true);
          }}>Stir</button>
          <span className={css['flow']} title={'Current flows ' + flows[current(s)]}>Flow <b>{arrows[current(s)]}</b></span>
        </div>
      </div>
    </div> : <Outcome dive={s} act={act} reset={restart} record={state.record} />}
    {stir && <dialog className={css['menu']} aria-label="Stir letters" ref={node => {
      if (node && !node.open) node.showModal();
    }} onCancel={() => setStir(false)}>
      <h2>Replace all letters?</h2>
      <p>Stir spends 1 tool. Pearls and the star stay in place. No words are used.</p>
      <div className={css['buttons']}>
        <button onClick={() => { setStir(false); sound('back'); }}>Keep letters</button>
        <button className={css['primary']} onClick={() => act({ kind: 'stir' })}>Stir · 1 tool</button>
      </div>
    </dialog>}
    <dialog ref={menu} className={css['menu']} aria-label="Voyage menu">
      {asking ? <>
        <h2>Leave this voyage?</h2>
        <p>Starting over replaces this save and score.</p>
        {state.record > 0 && <label><input type="checkbox" checked={forget} onChange={e => setForget(e.target.checked)} /> Also erase my best score of {state.record}</label>}
        <div className={css['buttons']}><button onClick={() => setAsking(false)}>Keep playing</button>
          <button onClick={() => restart(false, forget)}>Start fresh</button></div>
      </> : <>
        <div className={css['buttons']}><h2>How to dive</h2><button onClick={() => menu.current?.close()}>Resume</button></div>
        <p>Trace neighboring letters, including diagonals. Visit each tile once. Retrace to undo. Play each word once per reef.</p>
        <p>Use pink pearls and reach the points goal within {casts} words. Twin pearls need separate words. The arrow shows which way letters slide.</p>
        <p>From reef 2, try both routes and compare your opening words. Switch back to see your trace. Playing a word or spending a tool locks your route. Clear Deep for +25 voyage points.</p>
        <p>3, 4 and 5 tiles earn 2, 4 and 7 points. Each extra tile adds 4. Start on ★ for +2. It moves to your last tile. J, Qu, X and Z add 2 each.</p>
        <p>Spend a tool to swap any two letters or stir in a new board. Pearls stay put. Gain one tool per reef, up to five.</p>
        <p>Arrows move, Space selects, Enter plays, Backspace undoes and Escape clears.</p>
        <p>Played here · {s.words.join(', ') || 'No words yet'}</p>
        {state.record > 0 && <p>Best voyage · {state.record}</p>}
        <details><summary>Word list license</summary><p>{license}</p></details>
        <button onClick={() => { setForget(false); setAsking(true); }}>New voyage</button>
      </>}
    </dialog>
  </div>;
}
