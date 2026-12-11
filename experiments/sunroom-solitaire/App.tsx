import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { act, cardName, createGame, rankName, snapshot } from './core.ts';
import type { Action, Game } from './core.ts';
import { createTable } from './scene.ts';
import type { HitBox, TableScene } from './scene.ts';
import { actionSounds, createSound } from './audio.ts';
import type { SoundEvent } from './audio.ts';
import styles from './styles.module.css';

const emptyBox = { x: 0, y: 0, width: 0, height: 0 };
function boxStyle(box: HitBox) {
  return { left: box.x, top: box.y, width: Math.max(44, box.width + 2), height: box.height + 2 };
}
function freshSeed() { return crypto.getRandomValues(new Uint32Array(1))[0] ?? 31; }
interface Drag { pointer: number; id: number; action: Action; x: number; y: number; active: boolean }

export function App() {
  const [game, setGame] = useState(() => createGame(2));
  const [landedGame, setLandedGame] = useState<Game>();
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [dealVersion, setDealVersion] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('Drag a bottom card to the discard, or tap it to play.');
  const [error, setError] = useState('');
  const [layout, setLayout] = useState<{ columns: HitBox[]; stock: HitBox; discard: HitBox }>({ columns: [], stock: emptyBox, discard: emptyBox });
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const table = useRef<TableScene | null>(null);
  const audio = useRef<ReturnType<typeof createSound> | null>(null);
  const pendingOutcome = useRef<{ game: Game; event: SoundEvent } | null>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const discard = game.waste.at(-1)!;
  const ended = game.status !== 'playing';

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    table.current = createTable(element, {
      fail: setError,
      layout(columns, stock, waste) { setLayout({ columns, stock, discard: waste }); },
      settled(landed) {
        setLandedGame(landed);
        if (pendingOutcome.current?.game === landed) {
          audio.current?.play(pendingOutcome.current.event);
          pendingOutcome.current = null;
        }
      },
    });
    return () => { table.current?.dispose(); table.current = null; };
  }, []);
  useEffect(() => { table.current?.update(game, paused || !started, dealVersion); }, [game, paused, started, dealVersion]);
  useEffect(() => {
    function hidden() {
      if (document.hidden) {
        audio.current?.stop(); table.current?.releaseDrag(); drag.current = null; setDragging(false);
        if (started) setPaused(true);
      }
    }
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); };
  }, [started]);
  useEffect(() => () => { audio.current?.dispose(); }, []);
  useEffect(() => {
    function fullscreen() {
      if (!document.fullscreenElement) {
        table.current?.releaseDrag(); drag.current = null; setDragging(false); setExpanded(false);
      }
    }
    document.addEventListener('fullscreenchange', fullscreen);
    return () => document.removeEventListener('fullscreenchange', fullscreen);
  }, []);

  async function enableSound() {
    try {
      audio.current ??= createSound();
      await audio.current.enable();
      setSound(true);
      audio.current.play('restart');
    } catch { setNotice('Sound is unavailable. The cards are ready to play.'); }
  }
  function cancelDrag() {
    table.current?.releaseDrag();
    drag.current = null;
    setDragging(false);
  }
  function send(action: Action) {
    if (!started || paused) return;
    if (drag.current) cancelDrag();
    const next = act(game, action);
    pendingOutcome.current = null;
    for (const event of actionSounds(game, next, action)) {
      if (event === 'won' || event === 'stuck') pendingOutcome.current = { game: next, event };
      else audio.current?.play(event, next.chain);
    }
    if (next === game) {
      setNotice(`That card does not match ${rankName(discard.rank)}. Play one rank higher or lower; A and K connect.`);
      return;
    }
    setGame(next);
    const top = next.waste.at(-1)!;
    setNotice(action.type === 'undo' ? 'Move undone.' : action.type === 'draw' ? `Drew ${cardName(top)}.` : `${cardName(top)} played${next.chain > 1 ? ` · chain of ${next.chain}` : ''}.`);
  }
  function restart(seed: number) {
    cancelDrag();
    pendingOutcome.current = null;
    setGame(createGame(seed));
    setDealVersion((version) => version + 1);
    setPaused(false);
    setStarted(true);
    setNotice(seed === game.seed ? 'Same deal. Try another line.' : 'New deal. All seven columns are face up.');
    audio.current?.play('restart');
  }
  function pointerDown(event: ReactPointerEvent<HTMLButtonElement>, id: number, action: Action) {
    if (event.button !== 0 || !event.isPrimary) return;
    cancelDrag();
    suppressClick.current = false;
    drag.current = { pointer: event.pointerId, id, action, x: event.clientX, y: event.clientY, active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const pending = drag.current;
    if (!pending || pending.pointer !== event.pointerId) return;
    if (!pending.active && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 5) {
      pending.active = true;
      suppressClick.current = true;
      table.current?.beginDrag(pending.id, pending.x, pending.y);
      audio.current?.play('pickup');
      setDragging(true);
    }
    if (pending.active) table.current?.dragTo(event.clientX, event.clientY);
  }
  function pointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const pending = drag.current;
    if (!pending || pending.pointer !== event.pointerId) return;
    cancelDrag();
    if (!pending.active) return;
    const rect = host.current!.getBoundingClientRect();
    const box = layout.discard;
    const inside = Math.abs(event.clientX - rect.left - box.x) < box.width * .8 && Math.abs(event.clientY - rect.top - box.y) < box.height * .8;
    if (inside) send(pending.action);
    else { audio.current?.play('reject'); setNotice('Card returned. Drop onto the discard to play.'); }
  }
  function click(action: Action) {
    if (drag.current?.active) return;
    if (suppressClick.current) { suppressClick.current = false; return; }
    send(action);
  }
  function pause() { cancelDrag(); audio.current?.stop(); setPaused(!paused); }
  async function immersion() {
    cancelDrag();
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setExpanded(false);
    } else {
      setExpanded(true);
      await root.current?.requestFullscreen?.().catch(() => undefined);
    }
  }

  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-status={game.status} data-snapshot={snapshot(game)} onKeyDown={(event) => {
      if (event.key === 'Escape') { cancelDrag(); if (!document.fullscreenElement) setExpanded(false); }
    }}>
      <section className={styles['table']} aria-label="Golf solitaire card table">
        <div className={styles['hud']}>
          <div className={styles['score']}><strong>{game.removed}<small> / 35</small></strong><span>cleared</span></div>
          <div className={styles['chain']}>Chain <b>{game.chain}</b><span>Best {game.bestChain}</span></div>
          <div className={styles['dealActions']}>
            <button disabled={!!error} onClick={() => restart(game.seed)} aria-label="Replay this deal">↻ Replay</button>
            <button disabled={!!error} onClick={() => restart(freshSeed())}>New deal</button>
          </div>
        </div>
        <div ref={host} className={styles['scene']}>
          {layout.columns.map((box, column) => {
            const cards = game.columns[column]!;
            const card = cards.at(-1);
            return <button
              key={column}
              className={styles['cardTarget']}
              style={boxStyle(box)}
              disabled={!started || paused || ended || !card || !!error}
              aria-label={`Column ${column + 1}: ${card ? cardName(card) : 'empty'}.${cards.length > 1 ? ` Behind: ${cards.slice(0, -1).reverse().map(cardName).join(', ')}.` : ''}`}
              onClick={() => click({ type: 'play', column })}
              onPointerDown={(event) => { if (card) pointerDown(event, card.id, { type: 'play', column }); }}
              onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelDrag}
              onLostPointerCapture={() => { if (drag.current) cancelDrag(); }}
              onPointerEnter={() => table.current?.hover(column)} onPointerLeave={() => table.current?.hover(undefined)}
              onFocus={() => table.current?.hover(column)} onBlur={() => table.current?.hover(undefined)}
            ><span className={styles['srOnly']}>{card ? rankName(card.rank) : 'Empty'}</span></button>;
          })}
          {layout.stock.width > 0 && <>
            <button className={styles['cardTarget']} style={boxStyle(layout.stock)}
              aria-label={`Draw a card. ${game.stock.length} remaining`}
              disabled={!started || paused || ended || !game.stock.length || !!error}
              onClick={() => click({ type: 'draw' })}
              onPointerDown={(event) => { const card = game.stock.at(-1); if (card) pointerDown(event, card.id, { type: 'draw' }); }}
              onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelDrag}
              onLostPointerCapture={() => { if (drag.current) cancelDrag(); }}
            ><span className={styles['pileLabel']}>{game.stock.length ? `Draw · ${game.stock.length}` : 'Stock empty'}</span></button>
            <div className={`${styles['discard']} ${dragging ? styles['dropActive'] : ''}`} style={boxStyle(layout.discard)} role="img" aria-label={`Discard: ${cardName(discard)}`}>
              <span className={styles['pileLabel']}>{dragging ? 'Drop here' : 'Discard'}</span>
            </div>
          </>}
        </div>
        {!started && !error && <div className={styles['intro']}>
          <h2>Clear the seven columns</h2>
          <p>Play a bottom card one rank above or below the discard. A and K connect. Suits don’t matter.</p>
          <div><button onClick={() => { setStarted(true); void enableSound(); }}>Play with sound</button><button onClick={() => { audio.current?.mute(); setSound(false); setStarted(true); }}>Play quietly</button></div>
        </div>}
        {error && <div className={styles['curtain']} role="alert"><h2>Unable to open the table</h2><p>{error}</p><button onClick={() => location.reload()}>Reload</button></div>}
        {paused && !error && <div className={styles['curtain']}><h2>Paused</h2><p>Your deal is kept here until you leave this page.</p><button onClick={() => setPaused(false)}>Resume play</button></div>}
        {ended && landedGame === game && !paused && !error && <div className={styles['outcome']} role="status">
          <h2>{game.status === 'won' ? 'Table cleared' : 'No moves left'}</h2>
          <p>{game.status === 'won' ? `35 cards cleared · best chain ${game.bestChain}.` : `${game.removed} of 35 cleared. Undo to try another line, or play a new deal.`}</p>
          <div><button onClick={() => send({ type: 'undo' })}>↶ Undo last move</button><button onClick={() => restart(freshSeed())}>New deal</button></div>
        </div>}
        <div className={styles['tableFooter']}><span>Golf · Deal {game.seed}</span><span>One rank up or down · A ↔ K</span></div>
      </section>
      <div className={styles['controls']}>
        <button disabled={!started || paused || !game.history.length || !!error} onClick={() => send({ type: 'undo' })}>↶ Undo</button>
        <button disabled={!started || !!error} aria-pressed={paused} onClick={pause}>{paused ? 'Resume' : 'Pause'}</button>
        <button aria-pressed={sound} onClick={() => { if (sound) { audio.current?.mute(); setSound(false); } else void enableSound(); }}>{sound ? 'Sound on' : 'Sound off'}</button>
        <button aria-pressed={expanded} onClick={() => { void immersion(); }}>{expanded ? 'Exit view' : 'Full view'}</button>
        <p className={styles['notice']} aria-live="polite">{notice}</p>
      </div>
    </div>
  );
}
