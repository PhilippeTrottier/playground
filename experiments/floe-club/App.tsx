import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { aimAt, brush, ends, Flight, fresh, nextEnd, rink, settle, sideFor, tally, throws, totals } from './core.ts';
import type { Match, Shot, Side } from './core.ts';
import { Ice, Mascot } from './Ice.tsx';
import { animate } from './motion.ts';
import { load, newTour, save } from './save.ts';
import { choose } from './skip.ts';
import { Sound } from './sound.ts';
import styles from './styles.module.css';

function instruction(end: number) {
  return [
    'Tap or drag to aim. Nearest the center scores.',
    'Bend around solid ice or bank off its edge.',
    'Turn on Drive to knock a stone away.',
    'The gold star scores a separate point.',
    'Sweep over snowflakes to beat the drag.',
    'Can you hold both the rings and the star?',
    'Protect a lead with a stone in front.',
    'Look for a line through the blue floes.',
    'Sweep early for distance, late for a nudge.',
    'Last end. You throw the final stone.',
  ][end];
}

function Team({ side, match, active }: { side: Side; match: Match; active: boolean }) {
  const left = match.end === ends ? 0 : 5 - Math.floor((match.turn + (match.end % 2 === side ? 1 : 0)) / 2);
  return <div className={styles['team']} data-active={active} data-side={side}>
    <Mascot side={side}/>
    <div><strong>{side ? 'Otter' : 'You'}</strong>
      <div className={styles['pips']} aria-label={`${left} stones left`}>
        {[0, 1, 2, 3, 4].map(i => <span key={i} data-filled={i < left}/>)}
      </div>
    </div>
    <b>{totals(match.card)[side]}</b>
  </div>;
}

function Card({ match }: { match: Match }) {
  return <table className={styles['card']}>
    <thead><tr><th>End</th>{Array.from({ length: 10 }, (_, i) => <th key={i}>{i + 1}</th>)}<th>Σ</th></tr></thead>
    <tbody>{([0, 1] as const).map(side => <tr key={side}><th>{side ? 'Otter' : 'You'}</th>
      {Array.from({ length: 10 }, (_, i) => <td key={i}>{match.card[i]?.[side] ?? '·'}</td>)}
      <td>{totals(match.card)[side]}</td>
    </tr>)}</tbody>
  </table>;
}

export function App() {
  const [initial] = useState(load);
  const [match, setMatch] = useState(initial.match);
  const [mute, setMute] = useState(initial.mute);
  const [warning, setWarning] = useState(initial.message);
  const [sound] = useState(() => new Sound());
  const [paused, setPaused] = useState(() => initial.match.end < ends && (initial.match.turn + initial.match.end > 0));
  const [expanded, setExpanded] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [note, setNote] = useState('');
  const [shot, setShot] = useState<Shot>(() => aimAt(rink(match.seed, Math.min(match.end, 9)).house));
  const sweep = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const complete = match.end === ends;
  const finished = match.turn === throws;
  const actor = sideFor(match);
  const human = !complete && !finished && actor === 0;
  const ready = !flight && human;
  const arena = useMemo(() => rink(match.seed, Math.min(ends - 1, match.end)), [match.seed, match.end]);
  const preview = useMemo(() => !complete && !finished && actor === 1 ? choose(match) : null, [match, complete, finished, actor]);
  const counting = tally(arena, match.stones).score;
  const scored = finished ? { ...match, card: [...match.card, counting] } : match;
  const [you, otter] = totals(scored.card);
  const line = flight?.shot ?? preview ?? shot;
  const lineName = `${line.curl ? (line.curl < 0 ? 'Left bend' : 'Right bend') : 'Straight'} · ${line.drive ? 'Drive' : 'Slide'}`;
  const hint = match.turn < 2 ? instruction(match.end) :
    counting[1] > counting[0] ? 'Try Drive to clear a red stone.' :
    counting[0] > counting[1] ? 'Guard your lead or aim for another point.' :
    instruction(match.end);

  function update(next: Match) {
    setMatch(next);
    setWarning(save(next, mute));
    setNote('');
    setShot(aimAt(rink(next.seed, Math.min(ends - 1, next.end)).house));
    setFlight(null);
    sweep.current = false;
  }
  function reset(retry: boolean) {
    sound.hush();
    sound.cue('restart');
    update(retry ? fresh(match.seed) : newTour());
    setPaused(false);
  }
  function pause() {
    sound.hush();
    sweep.current = false;
    setPaused(true);
  }
  function focusIce() {
    svg.current?.focus({ preventScroll: true });
  }
  function endShot(active: Flight) {
    const next = settle(match, active.result());
    update(next);
    const [a, b] = tally(arena, next.stones).score;
    sound.cue(a > b ? 'point' : 'miss', next.turn === throws ? 1 : .3);
  }
  function slide(line: Shot) {
    sound.cue('slide');
    setNote(actor ? 'Otter slides' : 'Sweep to move the dashed marker farther');
    setFlight(new Flight(arena, match.stones, match.turn, actor, line));
  }
  function proceed() {
    const next = nextEnd(match);
    const [a, b] = totals(next.card);
    sound.cue(next.end === ends ? (a >= b ? 'win' : 'miss') : 'restart');
    update(next);
  }
  function adjust(curl: number, drive: boolean) {
    if (!ready) return;
    setShot({ ...shot, curl, drive });
    setNote(drive ? 'Drive travels beyond the mark.' : curl ? 'Bends toward your mark on clear ice' : 'Stops at the mark on clear ice');
    sound.cue(drive !== shot.drive ? 'drive' : 'bend');
  }

  function pressSweep() {
    if (!flight || !human) return;
    if (flight.swept >= brush || !flight.guided) {
      sound.cue('blocked');
      setNote(!flight.guided ? 'No sweeping after contact' : 'Brush spent for this throw');
    } else {
      sweep.current = true;
    }
  }
  function aim(e: PointerEvent<SVGSVGElement>) {
    if (!ready || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    setShot(aimAt(p, shot.curl, shot.drive));
    setNote(p.y > 374 ? 'Aim higher on the rink' : '');
    sound.cue(p.y > 374 ? 'blocked' : 'aim');
  }
  function begin(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    if (!ready) {
      sound.cue('blocked');
      setNote(finished ? 'End complete' : human ? 'Use Sweep while sliding' : 'Wait for Otter to finish');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    focusIce();
    aim(e);
  }

  async function expand() {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else if (expanded) {
      setExpanded(false);
    } else if (document.fullscreenEnabled && root.current?.requestFullscreen) {
      try { await root.current.requestFullscreen(); }
      catch { setExpanded(true); }
    } else setExpanded(true);
  }

  const release = useEffectEvent(() => { if (preview) slide(preview); });
  const landed = useEffectEvent(endShot);
  useEffect(() => {
    if (paused) return;
    if (flight && svg.current) return animate(svg.current, flight, sound, () => sweep.current, setNote, () => landed(flight));
    if (preview) {
      const timer = window.setTimeout(release, 950);
      return () => window.clearTimeout(timer);
    }
  }, [flight, preview, paused, sound]);

  const autoPause = useEffectEvent(pause);
  const keyboard = useEffectEvent((e: KeyboardEvent) => {
    if (!root.current?.contains(e.target as Node) && e.target !== document.body) return;
    if (paused || complete || e.metaKey || e.ctrlKey || e.altKey) return;
    sound.activate();
    if (e.key === 'Escape') {
      if (document.fullscreenElement) return;
      e.preventDefault();
      if (expanded) setExpanded(false);
      else pause();
      return;
    }
    if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ' && flight && human) {
      e.preventDefault();
      if (!e.repeat) pressSweep();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      if (finished) proceed();
      else if (ready) slide(shot);
      else { setNote('Wait for the ice to clear'); sound.cue('blocked'); }
      return;
    }
    if (!ready) return;
    const delta = e.shiftKey ? 12 : 2;
    const key = e.key.toLowerCase();
    if (['a', 's', 'd', 'f'].includes(key)) {
      if (!e.repeat) adjust(key === 'f' ? shot.curl : ['a', 's', 'd'].indexOf(key) - 1, key === 'f' ? !shot.drive : shot.drive);
      focusIce();
      return;
    }
    if (!key.startsWith('arrow')) return;
    e.preventDefault();
    focusIce();
    const x = shot.x + (key === 'arrowleft' ? -delta : key === 'arrowright' ? delta : 0);
    const y = shot.y + (key === 'arrowup' ? -delta : key === 'arrowdown' ? delta : 0);
    const next = aimAt({ x, y }, shot.curl, shot.drive);
    const blocked = next.x !== x || next.y !== y;
    setShot(next);
    sound.cue(blocked ? 'blocked' : 'aim');
    setNote(blocked ? 'Edge of aiming range' : '');
  });
  useEffect(() => {
    const changed = () => setExpanded(Boolean(document.fullscreenElement));
    const hidden = () => { if (document.hidden) autoPause(); };
    const up = () => { sweep.current = false; };
    const down = (e: KeyboardEvent) => keyboard(e);
    const keyup = (e: KeyboardEvent) => { if (e.key === ' ') up(); };
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('fullscreenchange', changed);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', up);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('fullscreenchange', changed);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', up);
      sound.close();
    };
  }, [sound]);

  useEffect(() => {
    sound.setMuted(mute);
    if (mute) sound.hush();
  }, [mute, sound]);
  useEffect(() => {
    const modal = dialog.current;
    if (paused || complete) modal?.showModal();
    return () => modal?.close();
  }, [paused, complete]);

  const status = complete ? 'Tour complete' : finished ? 'End complete' :
    actor ? (flight ? 'Otter slides' : 'Otter aims') : flight ? 'Your stone' : 'Your throw';
  const result = counting[0] === counting[1] ? 'Even end' :
    counting[0] > counting[1] ? 'You take the end!' : 'Otter takes the end';
  const guidance = actor ? lineName : shot.drive ? 'Drive travels beyond the mark.' : hint;
  const message = complete ? 'Final standings' : finished ? result : note || guidance;
  return <div className={styles['root']} data-expanded={expanded} ref={root}
    onPointerDownCapture={() => sound.activate()} onKeyDownCapture={() => sound.activate()}>
    <div className={styles['scene']} data-chapter={Math.floor(match.end / 4)}/>
    <div className={styles['layout']}>
      <section className={styles['score']} aria-label="Tour scores">
        <div className={styles['end']}><span>End {Math.min(ends, match.end + 1)} / 10</span><strong>{arena.name}</strong></div>
        <Team match={scored} active={human} side={0}/>
        <Team match={scored} active={!complete && !finished && !!actor} side={1}/>
        <div className={styles['rule']}>
          <b>Closest to center wins</b>
          <p>Score one for each stone inside the rings closer than Otter’s best. Most points after ten ends wins.</p>
          <p>{arena.star ? 'The gold star awards a separate point to its closest stone.' : 'Keep the center clear for your next throw or guard a stone in front.'}</p>
        </div>
      </section>
      <div className={styles['sheet']}>
        <Ice key={`${match.seed}-${match.end}-${match.turn}`} ref={svg} rink={arena} match={match}
          shot={flight || finished || complete ? null : preview ?? shot} playing={!!flight} actor={actor} onAim={aim} onDown={begin}/>
        {flight && human && <progress className={styles['meter']} aria-label="Sweep time remaining" max={brush} value={brush}/>}
      </div>
      <section className={styles['controls']} aria-label="Throw controls">
        <div className={styles['info']}>
          <strong>{status}</strong>
          <span>{finished ? 'Points' : 'On ice'} <b>{counting[0]}</b> – <b>{counting[1]}</b></span>
        </div>
        <p className={styles['note']} role="status">{message}</p>
        {ready && <>
          <div className={styles['options']}>
            {[-1, 0, 1].map((value, i) => <button key={i} aria-pressed={shot.curl === value} onClick={() => adjust(value, shot.drive)}>
              {['↰ Left', 'Straight', 'Right ↱'][i]}
            </button>)}
            <button aria-pressed={shot.drive} onClick={() => adjust(shot.curl, !shot.drive)}>Drive</button>
          </div>
          <button className={styles['action']} onClick={() => slide(shot)}>{shot.drive ? 'Drive stone' : 'Slide stone'} <span>↑</span></button>
        </>}
        {!ready && <div className={styles['recap']}>
          {finished || complete ? <>
            <strong className={styles['label']}>Tour score</strong><b>{you} – {otter}</b>
          </> : <>
            <strong>{actor ? 'Red stone' : 'In motion'}</strong>
            <b>{lineName}</b>
            <span>{actor ? 'Double speed' : 'Sweep up to 3 s before contact'}</span>
          </>}
        </div>}
        {human && flight && <button className={styles['action']} onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pressSweep();
        }} onLostPointerCapture={() => { sweep.current = false; }}
        onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) pressSweep(); } }}
        onKeyUp={() => { sweep.current = false; }}>Hold to sweep</button>}
        {finished && <button className={styles['action']} onClick={proceed}>{match.end === ends - 1 ? 'See results' : 'Next end'} →</button>}
        <div className={styles['tools']}>
          <button onClick={pause}>Ⅱ Pause</button>
          <button aria-pressed={!mute} onClick={() => {
            setMute(!mute);
            setWarning(save(match, !mute));
          }}>Sound {mute ? 'off' : 'on'}</button>
          <button onClick={() => { void expand(); }}>{expanded ? 'Exit' : 'Expand'}</button>
        </div>
        {warning && <span role="alert" className={styles['warning']}>{warning}</span>}
      </section>
    </div>
    <dialog ref={dialog} className={styles['modal']} onCancel={e => { e.preventDefault(); if (!complete) setPaused(false); }}>
      <h2>{complete ? (you === otter ? 'Shared cup' : you > otter ? 'You win the cup!' : 'Otter wins the cup') : 'Tour paused'}</h2>
      <div className={styles['result']}><Mascot side={0}/>{you} – {otter}<Mascot side={1}/></div>
      <Card match={scored}/>
      <p>{complete ? 'Ten ends played. Retry these rinks or draw a fresh set.' : 'Aim for the rings. Each stone closer than Otter’s best scores one. Drive to hit harder, or sweep while sliding for extra distance.'}</p>
      {!complete && <button className={styles['action']} onClick={() => setPaused(false)}>Resume</button>}
      <div className={styles['tools']}>
        <button onClick={() => reset(true)}>Restart tour</button>
        <button onClick={() => reset(false)}>New rinks</button>
      </div>
    </dialog>
  </div>;
}
