import { useCallback, useEffect, useRef, useState } from 'react';
import { storageKey } from '../../src/shared/storage.ts';
import license from './assets/WORDS-LICENSE.txt?raw';
import octopus from './assets/octopus.svg';
import palace from './assets/palace.svg';
import { adjacent, deal, spell, traceWord } from './board.ts';
import { bonus, duration, pause, points, problem, restore, resume, score, start, submit, tick, value } from './core.ts';
import type { Dictionary, Round, Save } from './core.ts';
import { Grid } from './Grid.tsx';
import { Chimes } from './sound.ts';
import css from './styles.module.css';

const key = storageKey('pearl-current', 'sprint');
const empty: Save = { version: 2, round: null, muted: false, best: 0, most: 0 };

function load(dictionary: Dictionary): Save {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return restore(saved, dictionary);
    // Voyage scores aren't comparable. Preserve that save and carry over sound.
    const legacy = JSON.parse(localStorage.getItem(storageKey('pearl-current', 'voyage')) ?? '{}') as { muted?: boolean };
    return { ...empty, muted: legacy.muted === true };
  } catch { return empty; }
}

function Log({ words }: { words: string[] }) {
  return <div className={css['log']} role="region" aria-label="Words found" tabIndex={0}>
    {words.length ? words.toReversed().map(word => <span key={word}>{word.toUpperCase()} <b>+{points(word)}</b></span>) : 'No words yet'}
  </div>;
}

function Clock({ round }: { round: Round }) {
  const seconds = Math.ceil(round.remaining / 1000);
  return <div className={css['clock']} data-last={seconds <= 10}>
    <img src={octopus} alt="" />
    <div><small>Time left</small>
      <h2 role="timer">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</h2>
    </div>
    <div className={css['track']}><div style={{ transform: 'scaleX(' + seconds / (duration / 1000) + ')' }} /></div>
  </div>;
}

function Instructions() {
  return <>
    <p>Drag across neighboring tiles and release to score. Diagonals count. Use each tile once per word.</p>
    <p>Or tap letters and press <b>Play word</b>. You can also type a word and press Enter.</p>
    <p>Common nouns, their plurals and base verbs count. No names or acronyms. Use 3+ letters.</p>
    <p>Add the tile values, then <b>+2 per letter after the third</b>.</p>
  </>;
}

export function App({ dictionary }: { dictionary: Dictionary }) {
  const [state, setState] = useState(() => load(dictionary));
  const { round, muted, best, most } = state;
  const [chimes] = useState(() => new Chimes());
  const [path, setPath] = useState<number[]>([]);
  const stroke = useRef<number[]>([]);
  const [flash, setFlash] = useState<number[]>([]);
  const [notice, setNotice] = useState({ text: '', error: false });
  const [warning, setWarning] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const playing = !!round && round.since !== null;
  const finished = round?.remaining === 0;

  const save = useCallback((next: Save) => {
    setState(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setWarning(false);
    } catch { setWarning(true); }
  }, []);

  const update = useCallback((next: Round) => {
    if (next.remaining) {
      save({ ...state, round: next });
      return;
    }
    save({ ...state, round: next, best: Math.max(best, score(next)), most: Math.max(most, next.words.length) });
    chimes.stop();
    if (!muted && !document.hidden) chimes.play('finish');
  }, [best, chimes, most, muted, save, state]);

  useEffect(() => {
    const resize = () => setExpanded(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', resize);
    return () => {
      chimes.dispose();
      document.removeEventListener('fullscreenchange', resize);
    };
  }, [chimes]);

  useEffect(() => {
    if (!playing) primary.current?.focus({ preventScroll: true });
  }, [playing]);

  useEffect(() => {
    if (!playing || !round) return;
    const freeze = () => {
      chimes.stop();
      update(pause(round, performance.now()));
    };
    const hidden = () => { if (document.hidden) freeze(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', freeze);
    const left = tick(round, performance.now()).remaining;
    const timeout = window.setTimeout(() => {
      const next = tick(round, performance.now());
      if (!next.remaining) update(next);
      else {
        if (round.remaining > 10_000 && next.remaining <= 10_000 && !muted) chimes.play('warning');
        setState({ ...state, round: next });
      }
    }, left === 0 ? 0 : Math.ceil(left % 1000 || 1000));
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', freeze);
    };
  }, [chimes, muted, playing, round, state, update]);

  function sound(cue: Parameters<Chimes['play']>[0], step = 0) {
    if (!muted) chimes.play(cue, step);
  }

  function select(next: number[], text = '', error = false) {
    // A coalesced swipe can cross several letters in one React event.
    stroke.current = next;
    setPath(next);
    setNotice({ text, error });
    setFlash([]);
    if (error) sound('error');
  }

  function begin(same = false) {
    const letters = same && round ? round.letters : deal(crypto.getRandomValues(new Uint32Array(1))[0]!);
    setConfirm(false);
    select([]);
    chimes.stop();
    sound('start');
    save({ ...state, round: start(letters, performance.now()) });
  }

  function play() {
    if (!round) return;
    root.current?.querySelector<HTMLButtonElement>('[role="group"] button[tabindex="0"]')?.focus({ preventScroll: true });
    const route = stroke.current;
    const result = submit(round, route, dictionary, performance.now());
    update(result.round);
    if (!result.round.remaining) return;
    if (result.error) {
      select([], [result.word.toUpperCase(), result.error].filter(Boolean).join(' · '), true);
    } else {
      select([], result.word.toUpperCase() + '  +' + points(result.word));
      setFlash(route);
      sound(result.word.length >= 5 ? 'pearl' : 'word');
    }
  }

  function back() {
    select(stroke.current.slice(0, -1));
    sound('back');
  }

  function choose(i: number) {
    const route = stroke.current;
    const last = route.at(-1);
    if (last === i || route.at(-2) === i) back();
    else if (route.includes(i)) select(route, 'Use each tile once', true);
    else if (last !== undefined && !adjacent(last, i)) select(route, 'Connect neighboring tiles', true);
    else {
      select([...route, i]);
      sound('pick', route.length);
    }
  }

  function type(a: string) {
    if (!round) return;
    const route = stroke.current;
    const next = traceWord(round.letters, spell(round.letters, route) + a);
    if (!next) select(route, 'No path to ' + a.toUpperCase(), true);
    else {
      select(next);
      sound('pick', route.length);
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

  const blocked = round ? problem(round, path, dictionary) : '';
  const word = round ? spell(round.letters, path) : '';
  const high = finished && round.words.reduce((a, b) => points(b) > points(a) ? b : a, '');
  const preview = word ? word.toUpperCase() + (blocked ? '' : '  +' + points(word)) : notice.text || 'Find as many words as you can';
  const hint = word ? notice.text || blocked || (points(word) - bonus(word)) + ' tile points · +' + bonus(word) + ' length'
    : 'Drag to score, tap or type · 3+ letters';

  return <div className={css['sea']} ref={root} data-wide={expanded} onKeyDown={e => {
    if (e.key === 'Escape' && expanded && !path.length) setExpanded(false);
  }}>
    <div className={css['toolbar']}>
      <button onClick={() => {
        if (muted) chimes.play('click'); else chimes.stop();
        save({ ...state, muted: !muted });
      }}>Sound {muted ? 'off' : 'on'}</button>
      <button onClick={immersion}>{expanded ? 'Exit' : 'Expand'}</button>
      {playing && <button onClick={() => {
        chimes.stop();
        setFlash([]);
        update(pause(round, performance.now()));
      }}>Pause</button>}
    </div>
    {warning && <div role="alert" className={css['warning']}>Save unavailable. Keep this tab open.</div>}
    {playing ? <div className={css['layout']}>
      <div className={css['info']}>
        <Clock round={round} />
        <div className={css['stats']}>
          <div><b>{round.words.length}</b> Words</div>
          <div><b>{score(round)}</b> Points</div>
        </div>
      </div>
      <Grid letters={round.letters} path={path} flash={flash} choose={choose} type={type}
        cancel={() => { select([], 'Cleared'); sound('back'); }} submit={play} back={back} />
      <div className={css['controls']}>
        <div className={css['preview']} role="status" data-error={notice.error}>
          <b>{preview}</b><span>{hint}</span>
        </div>
        <div className={css['buttons']}>
          <button onClick={() => { select([], 'Cleared'); sound('back'); }}>Clear</button>
          <button className={css['primary']} data-ready={!blocked} onClick={play}>Play word</button>
        </div>
        <p>Common nouns or base verbs · No acronyms<br />+2 per letter after the third</p>
        <Log words={round.words} />
      </div>
    </div> : <section className={css['panel']}>
      {finished ? <>
        <img src={palace} className={css['palace']} alt="" />
        <h2>Time’s up!</h2>
        <div className={css['stats']}>
          <div><b>{round.words.length}</b> Words</div><div><b>{score(round)}</b> Points</div>
        </div>
        {high && <p>Top word · <b>{high.toUpperCase()} +{points(high)}</b></p>}
        <Log words={round.words} />
        <div className={css['buttons']}>
          <button onClick={() => begin(true)}>Same grid</button>
          <button className={css['primary']} ref={primary} onClick={() => begin()}>New grid</button>
        </div>
      </> : <>
        <img className={css['octopus']} src={octopus} alt="" />
        <h2>{round ? 'Dive paused' : 'How many words in 90 seconds?'}</h2>
        {round ? <p>{Math.ceil(round.remaining / 1000)}s left · {round.words.length} words · {score(round)} points</p>
          : <div className={css['example']} aria-label="Pearl scores 7 letter points and 4 bonus points">
            {[...'pearl'].map(a => <span key={a} className={css['face']}>{a.toUpperCase()}<small>{value(a)}</small></span>)}
          </div>}
        <Instructions />
        <div className={css['buttons']}>
          {round && <button onClick={() => confirm ? begin() : setConfirm(true)}>{confirm ? 'End & restart?' : 'New grid'}</button>}
          <button className={css['primary']} ref={primary} onClick={() => {
            if (round) {
              setConfirm(false);
              sound('start');
              update(resume(round, performance.now()));
            } else begin();
          }}>{round ? 'Resume' : 'Start dive'}</button>
        </div>
      </>}
      {(best > 0 || most > 0) && <p>Personal bests · {most} words · {best} points</p>}
      {!round && <details><summary>Word list license</summary><p>{license}</p></details>}
      {finished && best > 0 && <button className={css['reset']} onClick={() => {
        if (confirm) save({ ...state, most: 0, best: 0 });
        setConfirm(!confirm);
      }}>{confirm ? 'Confirm reset' : 'Reset bests'}</button>}
    </section>}
  </div>;
}
