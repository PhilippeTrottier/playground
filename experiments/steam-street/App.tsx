import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react';
import { act, advance, duration, foods, hot, lastGoal, nights, open, result, ribbons, sauces, scorch, stamps, steam, ticket, tour, type Action, type Reaction, type Shift } from './core.ts';
import { key, readSave, start, type Game } from './save.ts';
import { Kitchen } from './sound.ts';
import { Bamboo, Bao, Dip, Guest, Street } from './Art.tsx';
import css from './styles.module.css';

function seed() { return crypto.getRandomValues(new Uint32Array(1))[0]!; }
function load() {
  try { return readSave(localStorage.getItem(key)) ?? start(seed()); }
  catch { return start(seed()); }
}

function Orders({ s, sale }: { s: Shift; sale: { seat: number; until: number; coins: string } | undefined }) {
  return <section className={css['street']} aria-label="Orders">
    <Street day={s.day} />
    {s.orders.map((o, i) => {
      const left = o.due - s.time;
      return <div className={css['seat']} key={i} data-seat={i}>
        <div className={css['arrival']} key={o.id}>
          <Guest face={o.face} hurry={left < 6} />
          {sale?.seat === i && sale.until > s.time && <strong className={css['sold']}>{sale.coins}</strong>}
          <div className={css['paper']} data-urgent={left < 6} data-match={s.plate?.food === o.food}>
            <div className={css['recipe']}>
              <div><Bao food={o.food}/>{foods[o.food]}</div>
              <div><Dip sauce={o.sauce}/>{sauces[o.sauce]}</div>
            </div>
            <div className={css['wait']}>
              {o.express && <b>+3</b>}
              <meter min="0" max={o.due - o.arrived} value={left} aria-label="Patience" />
              {Math.ceil(left)}s
            </div>
          </div>
        </div>
      </div>;
    })}
  </section>;
}

function basketLabel(s: Shift, pot: number) {
  const p = s.pots[pot];
  if (!p) return 'Empty';
  const t = s.time - p.ready;
  if (t < 0) return `${foods[p.food]} · ${Math.ceil(-t)}s`;
  if (t >= scorch) return 'Clear burnt';
  return t < hot ? 'Hot · Lift' : `Lift · ${Math.ceil(scorch - t)}s`;
}

const rows = ['qwe', 'asd', 'zxc'];
function shortcut(keyName: string): Action | null {
  if (keyName === 'Backspace') return { kind: 'discard' };
  const k = keyName.toLowerCase();
  const row = rows.findIndex(set => set.includes(k));
  if (row < 0) return null;
  const i = rows[row]!.indexOf(k);
  if (row === 0) return { kind: 'fill', food: i };
  if (row === 1) return { kind: 'lift', pot: i };
  return { kind: 'serve', sauce: i };
}

function fly(root: HTMLElement | null, reaction: Reaction) {
  if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { kind, food, pot, seat } = reaction;
  if (food === undefined) return;
  const src = kind === 'fill' ? `[data-food="${food}"]` : pot !== undefined ? `[data-pot="${pot}"]` : '[data-plate]';
  const dst = kind === 'fill' ? `[data-pot="${pot}"]` : kind === 'lift' ? '[data-plate]' : `[data-seat="${seat}"]`;
  const from = root.querySelector(src);
  const to = root.querySelector(dst);
  const art = from?.querySelector('svg.' + css['bao']);
  if (!from || !to || !art) return;
  const a = art.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const frame = root.getBoundingClientRect();
  const x = a.left - frame.left + a.width/2;
  const y = a.top - frame.top + a.height/2;
  const dx = b.left - frame.left + b.width/2 - x;
  const dy = b.top - frame.top + b.height/2 - y;
  const height = Math.min(46, Math.hypot(dx, dy) / 4);
  const copy = art.cloneNode(true) as SVGElement;
  copy.setAttribute('class', css['flight']!);
  copy.style.left = x + 'px';
  copy.style.top = y + 'px';
  root.append(copy);
  const arc = copy.animate([
    { transform: 'translate(-50%, -50%) scale(.65)' },
    { transform: `translate(calc(-50% + ${dx*.55}px),calc(-50% + ${dy*.55-height}px)) rotate(22deg)` },
    { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.6)` },
  ], { duration: kind === 'serve' ? 355 : 235, easing: 'ease-out' });
  arc.onfinish = arc.oncancel = () => copy.remove();
}

export function App() {
  const [game, paint] = useState(load);
  const live = useRef(game);
  const root = useRef<HTMLDivElement>(null);
  const [audio] = useState(() => new Kitchen());
  const [mute, setMute] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sale, setSale] = useState<{ seat: number; until: number; coins: string }>();
  const [feedback, setFeedback] = useState<{ text: string; bad: boolean; sequence: number; until: number }>();
  const drag = useRef<{ x: number; y: number; action: Action; id: number } | null>(null);
  const { shift: s, mode, history } = game;
  const night = nights[s.day]!;
  const report = mode === 'report';
  const end = report && s.day === nights.length - 1;
  const record = report ? [...history, game.best && game.best.coins > s.coins ? game.best : result(s)] : history;
  const earned = stamps(record);
  const success = s.coins >= night.goal;
  const running = mode === 'live';
  const next = ticket(s.seed, s.day, s.next, s.time);
  const group = tour(s.seed, s.day, s.next);
  const ribbon = ribbons[earned - 5];
  const retryBest = game.best;
  const currentBest = !retryBest || s.coins >= retryBest.coins ? result(s) : retryBest;
  const message = s.plate ? s.plate.retry ? 'Correct the sauce for 1 coin.' : 'Match the sauce. A correction pays 1 coin.' : !s.sold
    ? 'Tap a filling → lift hot → tap its sauce.' : 'Hot +2 · Express +3 · Burnt −3';

  function persist(g: Game) {
    try { localStorage.setItem(key, JSON.stringify(g)); }
    catch { setFailed(true); }
  }
  function update(g: Game, save = true) {
    live.current = g;
    paint(g);
    if (save) persist(g);
  }
  function stopEffects() {
    root.current?.querySelectorAll('.' + css['flight']).forEach(el => el.remove());
    drag.current = null;
    setSale(undefined);
    root.current?.querySelectorAll<SVGElement>('.' + css['bao']).forEach(el => { el.style.transform = ''; });
    setFeedback(undefined);
  }
  function feedbackFor(r: Reaction) {
    if (!mute) audio.play(r.kind, r.food ?? r.pot);
    fly(root.current, r);
    if (r.reload !== undefined) {
      fly(root.current, { kind: 'fill', food: r.reload, pot: r.pot!, text: '' });
      if (!mute) audio.play('fill', r.reload);
    }
    if (r.kind === 'serve') {
      setSale({ seat: r.seat!, until: live.current.shift.time + 1.05, coins: '+' + r.coins! });
    }
    setFeedback(old => ({ text: r.text, bad: ['block','miss','burn','retry'].includes(r.kind), sequence: (old?.sequence ?? 0) + 1, until: live.current.shift.time + 3.2 }));
  }
  function play(a: Action, dip?: number) {
    if (live.current.mode !== 'live') return;
    const g = structuredClone(live.current);
    const r = act(g.shift, a);
    if (dip !== undefined && r.kind === 'lift') {
      const served = act(g.shift, { kind: 'serve', sauce: dip });
      if (served.kind === 'serve') {
        if (!mute) audio.play('lift', r.food);
        served.pot = r.pot!;
        if (r.reload !== undefined) served.reload = r.reload;
      } else feedbackFor(r);
      feedbackFor(served);
    } else if (a.kind === 'serve' && !g.shift.plate && r.kind === 'block' && sale && sale.until > g.shift.time) {
      feedbackFor({ kind: 'block', text: sale.coins + ' served · Lift another bao.' });
    } else feedbackFor(r);
    if (r.kind !== 'block') update(g);
  }
  function pause() {
    if (live.current.mode !== 'live') return;
    audio.hush();
    stopEffects();
    update({ ...live.current, mode: 'pause' });
  }
  function begin() {
    if (!mute) { audio.enable(); audio.play('start'); }
    setConfirm(false);
    stopEffects();
    update({ ...live.current, mode: 'live' });
  }
  function change(g: Game) {
    stopEffects();
    setConfirm(false);
    audio.hush();
    update(g);
  }
  const tick = useEffectEvent((delta: number) => {
    if (live.current.mode !== 'live') return;
    if (delta > 1) { pause(); return; }
    const g = structuredClone(live.current);
    const events = advance(g.shift, delta);
    if (g.shift.time >= duration) {
      g.mode = 'report';
      stopEffects();
      if (!mute) {
        const won = g.shift.coins >= nights[g.shift.day]!.goal;
        const score = g.best && g.best.coins > g.shift.coins ? g.best : g.shift;
        const count = stamps([...g.history, score]);
        audio.play(g.shift.day === 6 ? count >= 5 ? 'win' : 'loss' : won ? 'stamp' : 'loss', Math.max(0, count-5));
      }
    } else {
      for (const event of events) feedbackFor(event);
    }
    update(g, g.mode === 'report' || Math.floor(g.shift.time) !== Math.floor(live.current.shift.time));
  });
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let raf = 0;
    function loop(now: number) {
      if (now - last >= 80) {
        tick((now-last)/1000);
        last = now;
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.key === 'Escape' && expanded) { if (!document.fullscreenElement) setExpanded(false); return; }
    if (e.key.toLowerCase() === 'p' || e.key === 'Escape') {
      if (running) pause();
      else if (mode === 'pause' && !confirm) begin();
      return;
    }
    const action = shortcut(e.key);
    if (!running || !action) return;
    e.preventDefault();
    play(action);
  });
  const hidden = useEffectEvent(() => {
    if (document.hidden) { pause(); audio.hush(); }
  });
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => onKey(event);
    const visibility = () => hidden();
    const resize = () => setExpanded(!!document.fullscreenElement);
    window.addEventListener('keydown', keyDown);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', resize);
    return () => {
      window.removeEventListener('keydown', keyDown);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', resize);
      audio.hush();
    };
  }, [audio]);

  function pointer(action: Action) {
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (e.button !== 0 || !e.isPrimary || !running) return;
        drag.current = { action, x: e.clientX, y: e.clientY, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        const hold = drag.current;
        if (!hold || hold.id !== e.pointerId) return;
        const art = e.currentTarget.querySelector<SVGElement>('svg.' + css['bao']);
        if (art) art.style.transform = `translate(${e.clientX-hold.x}px, ${e.clientY-hold.y}px)`;
      },
      onPointerCancel(e: PointerEvent<HTMLButtonElement>) {
        drag.current = null;
        const art = e.currentTarget.querySelector<SVGElement>('svg.' + css['bao']);
        if (art) art.style.transform = '';
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        const hold = drag.current;
        if (!hold || hold.id !== e.pointerId) return;
        drag.current = null;
        const art = e.currentTarget.querySelector<SVGElement>('svg.' + css['bao']);
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('button');
        if (target === e.currentTarget || Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<8) play(action);
        else if (action.kind === 'fill' && target?.hasAttribute('data-pot')) {
          play({ ...action, pot: Number(target.dataset['pot']) });
        } else if (action.kind === 'lift' && target?.hasAttribute('data-sauce')) {
          play(action, Number(target.dataset['sauce']));
        } else feedbackFor({ kind: 'block', text: 'Cancelled. Drag filling to basket or hot bao to sauce.' });
        if (art) art.style.transform = '';
      },
      onClick(e: React.MouseEvent) { if (!e.detail) play(action); },
    };
  }

  return <div ref={root} className={css['stall']} data-expanded={expanded} data-paused={mode === 'pause'}>
    <div className={css['frame']}>
      <header className={css['hud']}>
        <b>Night {s.day+1}/7</b>
        <strong data-met={success}>● {s.coins}/{night.goal}</strong>
        <time data-warn={s.time > duration-10}>{Math.ceil(duration-s.time)}s</time>
        <button onClick={() => {
          if (mute) { audio.enable(); audio.play('ready'); } else audio.hush();
          setMute(!mute);
        }}>{mute ? 'Unmute' : 'Mute'}</button>
        <button onClick={() => {
          if (expanded) {
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
            setExpanded(false);
          } else {
            setExpanded(true);
            if (document.fullscreenEnabled) void root.current?.requestFullscreen().catch(() => {});
          }
        }}>{expanded ? 'Exit' : 'Expand'}</button>
        {running && <button onClick={pause}>Pause</button>}
      </header>
      <Orders s={s} sale={sale} />
      <div className={css['rail']}>
        <span>Next · {foods[next.food]} + {sauces[next.sauce]} {next.express ? '+3' : ''}</span>
        {group && group.left > 1 && <span>Group favors {foods[group.food]}</span>}
        <span>{earned} {earned === 1 ? 'stamp' : 'stamps'}</span>
      </div>
      <div className={css['counter']} data-mode={mode}>
        <div className={css['line']}>
          {foods.map((food, i) => <button key={food} data-food={i} data-queued={s.refill === i} disabled={!running || (!s.day && i===2)}
            {...pointer({ kind: 'fill', food: i })}>
            <kbd>{rows[0]![i]}</kbd><Bao food={i}/><span>{food} <small>{s.refill === i ? 'Next' : !s.day && i===2 ? 'N2' : steam[i]+'s'}</small></span>
          </button>)}
        </div>
        <div className={css['line'] + ' ' + css['baskets']}>
          {s.pots.map((p, i) => {
            const age = p ? s.time - p.ready : -Infinity;
            const burnt = age >= scorch;
            const status = burnt ? 'burnt' : age >= hot ? 'warm' : age >= 0 ? 'hot' : p ? 'cooking' : 'empty';
            return <button key={i} data-pot={i} data-state={status} disabled={!running}
              aria-label={`Basket ${i+1} ${p ? foods[p.food] : ''} ${basketLabel(s,i)}`}
              {...pointer({ kind: 'lift', pot: i })}>
              <kbd>{rows[1]![i]}</kbd>
              <div className={css['vessel']}>
                <Bamboo/>
                {p && <Bao food={p.food} burnt={burnt} />}
                {p && !burnt && <i className={css['steam']}>∿</i>}
              </div>
              <span>{basketLabel(s,i)}</span>
              <div className={css['track']}><i style={{ width: p ? Math.max(0, age<0 ? 1+age/steam[p.food]! : 1-age/scorch)*100+'%' : 0 }}/></div>
            </button>;
          })}
        </div>
        <div className={css['line']}>
          {sauces.map((sauce, i) => <button key={sauce} data-sauce={i}
            disabled={!running || (s.day<3 && i===2)} onClick={() => play({ kind: 'serve', sauce: i })}>
            <kbd>{rows[2]![i]}</kbd><Dip sauce={i}/><span>{sauce}{s.day<3 && i===2 && <small> N4</small>}</span>
          </button>)}
        </div>
        <div className={css['rail']}>
          <span data-plate data-retry={!!s.plate?.retry}>{s.plate ? <><Bao food={s.plate.food}/>{foods[s.plate.food]} {s.plate.retry ? '· 1 coin' : s.time-s.plate.ready<hot ? '· Hot' : '· Warm'}</> : 'Plate empty'}</span>
          <span data-refill>Refill · {s.refill === null ? '—' : foods[s.refill]}</span>
          <button disabled={!running || !s.plate} onClick={() => play({ kind: 'discard' })}>Discard</button>
        </div>
        {running && <p role="status" className={css['feedback']} key={feedback?.sequence} data-error={feedback && feedback.until > s.time && feedback.bad}>
          {feedback && feedback.until > s.time ? feedback.text : message}
        </p>}
        {mode === 'intro' && <div className={css['start']}>
          <div>
            <b>{night.name} · {retryBest ? 'Best ' + retryBest.coins : '5 stamps win'}</b>
            <span>{s.day === nights.length - 1 ? lastGoal(earned) + '. ' : ''}{night.tip}</span>
          </div>
          <button className={css['primary']} onClick={begin}>Open stall</button>
        </div>}
        {failed && <small>Storage unavailable. Keep this tab open.</small>}
        {(mode === 'pause' || report) && <section className={css['modal']}>
          {confirm ? <>
            <h2>Leave this festival?</h2>
            <p>This replaces the whole week, including your stamps.</p>
            <div><button onClick={() => setConfirm(false)}>Keep playing</button>
              <button onClick={() => change(start(seed()))}>Reset week</button></div>
          </> : mode === 'pause' ? <>
            <h2>Paused · {night.name}</h2>
            <p>Fill with Q W E. Lift with A S D. Sauce with Z X C. Tap works too. Clear burnt baskets with a tap.</p>
            <p>Hot +2 · Express +3 · Burnt −3. Five stamps win. Full baskets? Tap to queue a refill, repeat to cancel.</p>
            <div><button className={css['primary']} onClick={begin}>Resume</button>
              <button onClick={() => change({ ...game, shift: open(s.seed, s.day), mode: 'intro' })}>Retry night</button>
              <button onClick={() => setConfirm(true)}>New week</button></div>
          </> : <>
            {end && ribbon && <div className={css['shower']} data-tier={ribbon} aria-hidden="true">
              {Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: (i * 37 % 100) + '%', top: (i * 17 % 89) + '%', animationDelay: (i % 5) * .08 + 's' }} />)}
            </div>}
            <strong className={css['stamp']} data-won={end ? earned>=5 : success} data-ribbon={end ? ribbon : undefined}>{end ? earned>=5 ? '★' : '☾' : success ? '✓' : '–'}</strong>
            <h2>{end ? earned>=5 ? ribbon + ' ribbon!' : 'Festival closed' : success ? 'Stamp earned!' : 'Missed by ' + (night.goal - s.coins) + ' coins'}</h2>
            {end && <b>{earned} of 7 stamps · {record.reduce((a,b) => a + b.coins,0)} coins this week</b>}
            {end && <small>{record.reduce((n, r) => n + r.sold, 0)} served · {record.reduce((n, r) => n + r.missed, 0)} walkouts this week</small>}
            <p>Night {s.day+1} · {s.coins}/{night.goal} · {success ? 'Stamped' : 'Short by ' + (night.goal-s.coins)}<br/>
              {s.sold} served · {s.tips} hot · {s.express} express tips<br/>{s.burnt} burnt{s.lost ? ' (−' + s.lost + ')' : ''} · {s.missed} left · {s.recovered} corrected
              {retryBest && <><br/>Previous best {retryBest.coins} · {retryBest.tips} hot</>}</p>
            <div>
              {end ? <button className={css['primary']} onClick={() => change(start(seed()))}>New festival</button>
                : <button className={css['primary']} onClick={() => change({ shift: open(s.seed, s.day+1), history: [...history, currentBest], mode: 'intro' })}>Next night</button>}
              <button onClick={() => change({ ...game, best: currentBest, shift: open(s.seed, s.day), mode: 'intro' })}>Retry night</button>
            </div>
          </>}
        </section>}
      </div>
    </div>
  </div>;
}
