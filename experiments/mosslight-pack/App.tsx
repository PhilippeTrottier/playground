import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { act, canPlace, createGame, enemies, equipment, HEIGHT, intent, items, MAX_HEALTH, occupied, ROOM_COUNT, size, snapshot, WIDTH } from './core.ts';
import type { Action, ItemKind } from './core.ts';
import { ItemIcon } from './icons.tsx';
import { createDungeonScene } from './scene.ts';
import type { DungeonScene } from './scene.ts';
import { actionCues, createAudio } from './audio.ts';
import styles from './styles.module.css';

interface Selection { kind: ItemKind; id: number | null; rotated: boolean }
interface Drag { selection: Selection; startX: number; startY: number; offsetX: number; offsetY: number; active: boolean }
function newSeed() { return crypto.getRandomValues(new Uint32Array(1))[0] ?? 731; }
function itemStat(kind: ItemKind) {
  const info = items[kind];
  return info.attack ? `${info.attack} strike` : info.block ? `${info.block} block` : info.value ? `${info.value} treasure` : kind === 'tonic' ? '+8 health' : '11 damage';
}

export function App() {
  const [game, setGame] = useState(() => createGame(731));
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState('');
  const [motion, setMotion] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<DungeonScene | null>(null);
  const audio = useRef<ReturnType<typeof createAudio> | null>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const unlock = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousBoxes = useRef(new Map<number, DOMRect>());
  const effects = useRef(new Set<Animation>());
  const scraps = useRef(new Set<HTMLElement>());
  const gear = equipment(game);
  const next = intent(game);
  const ended = game.phase === 'won' || game.phase === 'lost';
  const finding = game.phase === 'loot' || game.phase === 'camp';
  const free = WIDTH * HEIGHT - game.pack.reduce((sum, item) => sum + items[item.kind].width * items[item.kind].height, 0);
  const tonicCount = game.pack.filter((item) => item.kind === 'tonic').length;
  const bombCount = game.pack.filter((item) => item.kind === 'bomb').length;
  const strikeDamage = Math.max(0, gear.attack + game.focus - next.armor);
  const selectedInfo = selection ? items[selection.kind] : null;

  useEffect(() => {
    if (!host.current) return;
    const current = createDungeonScene(host.current, setError);
    scene.current = current;
    return () => { current.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.update(game); }, [game]);
  useEffect(() => { scene.current?.motion(motion); }, [motion]);
  useEffect(() => {
    const current = createAudio(); audio.current = current;
    const activeEffects = effects.current;
    const activeScraps = scraps.current;
    return () => {
      current.dispose(); audio.current = null;
      if (unlock.current) clearTimeout(unlock.current);
      activeEffects.forEach((effect) => effect.cancel());
      activeScraps.forEach((scrap) => scrap.remove());
    };
  }, []);
  useEffect(() => { audio.current?.mute(muted); }, [muted]);
  useEffect(() => {
    function changed() { if (!document.fullscreenElement) setExpanded(false); }
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  useLayoutEffect(() => {
    const boxes = previousBoxes.current;
    for (const element of root.current?.querySelectorAll<HTMLElement>('[data-packed]') ?? []) {
      const id = Number(element.dataset['packed']);
      const before = boxes.get(id);
      if (!before || !motion) continue;
      const after = element.getBoundingClientRect();
      if (!before.width || !after.width) continue;
      const effect = element.animate([
        { transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})` },
        { transform: 'translate(0, 0) scale(1)' },
      ], { duration: 280, easing: 'cubic-bezier(.2,.75,.2,1)' });
      effects.current.add(effect);
      void effect.finished.catch(() => undefined).finally(() => effects.current.delete(effect));
    }
    boxes.clear();
  }, [game.pack, motion]);

  function rememberPack(action: Action, dragOrigin?: DOMRect) {
    previousBoxes.current.clear();
    for (const element of root.current?.querySelectorAll<HTMLElement>('[data-packed]') ?? []) {
      previousBoxes.current.set(Number(element.dataset['packed']), element.getBoundingClientRect());
      element.getAnimations().forEach((effect) => effect.cancel());
    }
    if (action.type === 'take') {
      const origin = root.current?.querySelector<HTMLElement>(`[data-find="${action.kind}"]`);
      if (origin) previousBoxes.current.set(game.nextId, origin.getBoundingClientRect());
    }
    if (dragOrigin && (action.type === 'move' || action.type === 'take')) previousBoxes.current.set(action.type === 'move' ? action.id : game.nextId, dragOrigin);
    if (action.type === 'discard' || action.type === 'use') {
      const id = action.type === 'discard' ? action.id : game.pack.find((item) => item.kind === action.kind)?.id;
      const element = root.current?.querySelector<HTMLElement>(`[data-packed="${id}"]`);
      if (element && motion) {
        const rect = element.getBoundingClientRect();
        const scrap = element.cloneNode(true) as HTMLElement;
        scrap.removeAttribute('data-packed'); scrap.setAttribute('aria-hidden', 'true');
        Object.assign(scrap.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, zIndex: '30', margin: '0' });
        root.current?.append(scrap); scraps.current.add(scrap);
        const effect = scrap.animate([{ opacity: 1, transform: 'translateY(0) rotate(0)' }, { opacity: 0, transform: `translateY(${action.type === 'use' ? -65 : 65}px) rotate(12deg) scale(.7)` }], { duration: 280, easing: 'ease-out' });
        effects.current.add(effect);
        void effect.finished.catch(() => undefined).finally(() => { effects.current.delete(effect); scraps.current.delete(scrap); scrap.remove(); });
      }
    }
  }

  function send(action: Action, dragOrigin?: DOMRect) {
    if (busy) return;
    const after = act(game, action);
    audio.current?.activate(); audio.current?.play(actionCues(game, after, action));
    if (after === game) return;
    rememberPack(action, dragOrigin);
    setGame(after);
    if (after.turns !== game.turns) {
      setBusy(true);
      unlock.current = setTimeout(() => { setBusy(false); unlock.current = null; }, motion ? 620 : 120);
    }
    setNotice('');
    setSelection(null);
    setHover(null);
  }
  function restart(seed: number) {
    if (unlock.current) clearTimeout(unlock.current);
    unlock.current = null; setBusy(false);
    audio.current?.silence(); audio.current?.activate(); audio.current?.play(['enter']);
    effects.current.forEach((effect) => effect.cancel()); scraps.current.forEach((scrap) => scrap.remove());
    previousBoxes.current.clear(); drag.current = null;
    if (root.current) delete root.current.dataset['dragging'];
    setGame(createGame(seed));
    setSelection(null);
    setHover(null);
    setNotice('Route reset.');
  }
  function choose(kind: ItemKind, id: number | null, rotated = false) {
    setSelection((current) => current?.id === id && current.kind === kind ? null : { kind, id, rotated });
    setHover(null);
    setNotice(id === null ? 'Place its top-left corner in the pack.' : 'Tap a square to move it.');
  }
  function cell(x: number, y: number) {
    if (ended) return;
    if (selection) {
      if (!canPlace(game.pack, selection.kind, x, y, selection.rotated, selection.id ?? -1)) {
        setNotice('Doesn’t fit. Rotate or make room.');
        audio.current?.activate(); audio.current?.play(['reject']);
        return;
      }
      if (selection.id === null) send({ type: 'take', kind: selection.kind, x, y, rotated: selection.rotated });
      else send({ type: 'move', id: selection.id, x, y, rotated: selection.rotated });
    } else {
      const item = game.pack.find((item) => occupied(item, x, y));
      if (item) choose(item.kind, item.id, item.rotated);
      else setNotice('An empty square. Choose a packed item or a new find to place it here.');
    }
  }

  function beginDrag(event: PointerEvent<HTMLElement>, value: Selection, offsetX = 0, offsetY = 0) {
    if (ended || busy || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { selection: value, startX: event.clientX, startY: event.clientY, offsetX, offsetY, active: false };
  }
  function movePointer(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    const first = grid.current?.querySelector('[data-cell="0"]')?.getBoundingClientRect();
    const second = grid.current?.querySelector('[data-cell="1"]')?.getBoundingClientRect();
    const below = grid.current?.querySelector('[data-cell="4"]')?.getBoundingClientRect();
    if (!current || !first || !second || !below || !root.current) return;
    if (!current.active && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 7) return;
    if (!current.active) { current.active = true; setSelection(current.selection); setNotice('Drop in the pack.'); root.current.dataset['dragging'] = 'true'; }
    const unitX = second.left - first.left;
    const unitY = below.top - first.top;
    root.current.style.setProperty('--drag-x', `${event.clientX - unitX * (current.offsetX + .5)}px`);
    root.current.style.setProperty('--drag-y', `${event.clientY - unitY * (current.offsetY + .5)}px`);
    root.current.style.setProperty('--cell-width', `${unitX}px`);
    root.current.style.setProperty('--cell-height', `${unitY}px`);
    root.current.style.setProperty('--cell-gap', `${unitX - first.width}px`);
    const x = Math.floor((event.clientX - first.left) / unitX) - current.offsetX;
    const y = Math.floor((event.clientY - first.top) / unitY) - current.offsetY;
    setHover((previous) => previous?.x === x && previous.y === y ? previous : { x, y });
  }
  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    const origin = root.current?.querySelector('[data-drag-ghost]')?.getBoundingClientRect();
    drag.current = null;
    if (root.current) delete root.current.dataset['dragging'];
    if (!current?.active) return;
    suppressClick.current = true;
    if (event.type === 'pointercancel') { suppressClick.current = false; setHover(null); setNotice('Move cancelled.'); return; }
    if (hover && canPlace(game.pack, current.selection.kind, hover.x, hover.y, current.selection.rotated, current.selection.id ?? -1)) {
      send(current.selection.id === null ? { type: 'take', kind: current.selection.kind, ...hover, rotated: current.selection.rotated } : { type: 'move', id: current.selection.id, ...hover, rotated: current.selection.rotated }, origin);
    } else { setNotice('Doesn’t fit. Rotate or make room.'); audio.current?.activate(); audio.current?.play(['reject']); setHover(null); }
  }
  async function immerse() {
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch { setExpanded(false); } }
    else if (expanded) setExpanded(false);
    else {
      setExpanded(true);
      try { await root.current?.requestFullscreen(); } catch { /* Expanded view remains available. */ }
    }
  }

  return (
    <div
      ref={root}
      className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`}
      data-phase={game.phase}
      data-snapshot={JSON.stringify(snapshot(game))}
      onPointerDownCapture={() => { suppressClick.current = false; audio.current?.activate(); }}
      onKeyDownCapture={(event) => { if (event.key === 'Enter' || event.key === ' ') audio.current?.activate(); }}
      onPointerMove={movePointer}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={(event) => { if (suppressClick.current && event.detail > 0) event.stopPropagation(); suppressClick.current = false; }}
    >
      <header className={styles['expeditionBar']}>
        <div className={styles['health']} role="group" aria-label={`Health ${game.health} of ${MAX_HEALTH}`}>
          <span aria-hidden="true">♥</span><strong>{game.health}<small>/{MAX_HEALTH}</small></strong>
          <div className={styles['healthTrack']}><i style={{ width: `${game.health / MAX_HEALTH * 100}%` }} /></div>
        </div>
        <ol className={styles['route']} aria-label="Seven-chamber route">
          {game.route.map((room, index) => <li key={index} className={index < game.room ? styles['cleared'] : index === game.room ? styles['current'] : ''} aria-label={`Chamber ${index + 1}: ${room.kind === 'camp' ? 'refuge' : 'encounter'}, ${index < game.room ? 'cleared' : index === game.room ? 'current' : 'ahead'}`} aria-current={index === game.room ? 'step' : undefined}>
            {room.kind === 'camp' ? '✦' : index + 1}
          </li>)}
        </ol>
        <div className={styles['treasure']} role="group" aria-label={`Carried treasure ${gear.treasure}`} title="Relics must reach the final door to count"><ItemIcon icon="relic" /><strong>{gear.treasure}</strong><span>treasure</span></div>
      </header>

      <div className={styles['workspace']}>
        <section className={styles['adventure']} aria-label="Dungeon chamber">
          <div className={styles['room']}>
            <div ref={host} className={styles['scene']} role="img" aria-label="A cutaway moss-covered dungeon: a small backpacking knight faces a woodland guardian before a glowing arched door." />
            <div className={styles['roomLabel']}><span>CHAMBER {game.room + 1} / {ROOM_COUNT}</span><strong>{game.route[game.room]!.label}</strong></div>
            {game.enemy && game.phase === 'combat' && <div className={styles['foeBadge']}><span>{enemies[game.enemy.kind].name}</span><strong>{game.enemy.health}<small>/{game.enemy.maxHealth}</small></strong><div><i style={{ width: `${game.enemy.health / game.enemy.maxHealth * 100}%` }} /></div></div>}
            {error && <p role="alert" className={styles['graphicsError']}>{error}</p>}
            {game.phase === 'camp' && <span className={styles['sceneStamp']}>✦ REFUGE</span>}
            {game.phase === 'loot' && <span className={styles['sceneStamp']}>✧ CHAMBER CLEARED</span>}
          </div>

          <div className={styles['encounter']}>
            {game.phase === 'ready' && <div className={styles['welcome']}>
              <div><h2>Reach the seventh chamber.</h2><p>Read the next attack. Guard builds focus for your next strike. Fit equipment, supplies, and treasure in twelve squares.</p></div>
              <div className={styles['outcomeActions']}><button className={styles['primary']} onClick={() => send({ type: 'start' })}>Light the lantern <span aria-hidden="true">↗</span></button><button onClick={() => restart(newSeed())}>New route <span aria-hidden="true">↗</span></button></div>
            </div>}

            {game.phase === 'combat' && <>
              <div className={styles['intent']}>
                <div><span className={styles['eyebrow']}>ENEMY’S NEXT MOVE</span><strong>{next.name}</strong></div>
                <span className={next.damage ? styles['dangerPill'] : styles['safePill']}>{next.damage ? `${next.damage} damage` : next.armor ? `${next.armor} armor` : 'No attack'}</span>
              </div>
              <fieldset className={styles['combatActions']} disabled={busy} aria-label="Combat actions" aria-busy={busy}>
                <button className={styles['strike']} onClick={() => send({ type: 'strike' })}><ItemIcon icon="blade" /><span><strong>Strike</strong><small>{strikeDamage} damage{game.focus ? ` · +${game.focus} focus` : ''}</small></span></button>
                <button className={styles['guard']} onClick={() => send({ type: 'guard' })}><ItemIcon icon="shield" /><span><strong>Guard</strong><small>Block {gear.block} · focus +2</small></span><b>{game.focus}/4</b></button>
                <button className={styles['supply']} disabled={!tonicCount || game.health === MAX_HEALTH} onClick={() => send({ type: 'use', kind: 'tonic' })}><ItemIcon icon="tonic" /><span>Tonic <small>+8 health</small></span><b>×{tonicCount}</b></button>
                <button className={styles['supply']} disabled={!bombCount} onClick={() => send({ type: 'use', kind: 'bomb' })}><ItemIcon icon="bomb" /><span>Spark jar <small>11 damage</small></span><b>×{bombCount}</b></button>
              </fieldset>
              <p className={styles['turnNote']}>{game.turns ? game.message : 'You act first. A finishing blow prevents the enemy’s move.'}</p>
            </>}

            {finding && <>
              <div className={styles['findHeading']}><h2>{game.phase === 'camp' ? 'Refuge · health restored' : 'Choose one find'}</h2><span>Drag or select · then place</span></div>
              <div className={styles['finds']}>
                {game.offers.map((kind) => <button key={kind} data-find={kind} disabled={busy} aria-pressed={selection?.id === null && selection.kind === kind} className={styles['find']} onPointerDown={(event) => beginDrag(event, { kind, id: null, rotated: false })} onClick={() => choose(kind, null)} style={{ '--item-color': items[kind].color } as CSSProperties}>
                  <ItemIcon icon={items[kind].icon} /><span><strong>{items[kind].name}</strong><small>{itemStat(kind)} · {items[kind].width}×{items[kind].height}</small></span>
                </button>)}
              </div>
              <div className={styles['findBottom']}><span>{selection?.id === null ? 'Place its top-left corner in the pack.' : 'Rearrange or leave items to make space.'}</span><button disabled={busy} onClick={() => send({ type: 'skip' })}>Leave finds & go <span aria-hidden="true">→</span></button></div>
            </>}

            {ended && <div className={styles['outcome']}>
              <div><span className={styles['eyebrow']}>CHAMBER {game.room + 1} / {ROOM_COUNT}</span><h2>{game.phase === 'won' ? 'Rootkeeper defeated' : 'Expedition ended'}</h2><p>{game.phase === 'won' ? `${gear.treasure} treasure brought home · ${game.health} health · ${game.turns} turns.` : 'Retry with a different pack, or explore a new route.'}</p></div>
              <div className={styles['outcomeActions']}><button className={styles['primary']} onClick={() => restart(game.seed)}>Retry route</button><button onClick={() => restart(newSeed())}>New route <span aria-hidden="true">↗</span></button></div>
            </div>}
          </div>
        </section>

        <aside className={styles['pack']} aria-label="Backpack">
          <div className={styles['packHeader']}><h2>Your pack <small>4 × 3</small></h2><span>{free} free</span></div>
          <div className={styles['packBody']}>
            <div ref={grid} className={styles['packGrid']} role="group" aria-label="Backpack placement grid, four columns and three rows" onPointerLeave={() => { if (!drag.current?.active) setHover(null); }}>
              {Array.from({ length: WIDTH * HEIGHT }, (_, index) => {
                const x = index % WIDTH;
                const y = Math.floor(index / WIDTH);
                const item = game.pack.find((item) => occupied(item, x, y));
                const valid = selection && canPlace(game.pack, selection.kind, x, y, selection.rotated, selection.id ?? -1);
                return <button key={index} data-cell={index} className={styles['cell']} style={{ gridColumn: x + 1, gridRow: y + 1 }} onPointerDown={(event) => { if (item) beginDrag(event, { kind: item.kind, id: item.id, rotated: item.rotated }, x - item.x, y - item.y); }} onPointerEnter={() => { if (selection && !drag.current?.active) setHover({ x, y }); }} onFocus={() => { if (selection) setHover({ x, y }); }} onClick={() => cell(x, y)} disabled={ended || busy} aria-label={selection ? `${valid ? 'Place' : 'Cannot place'} ${items[selection.kind].name} at column ${x + 1}, row ${y + 1}` : `${item ? items[item.kind].name : 'Empty'}, column ${x + 1}, row ${y + 1}`} />;
              })}
              {game.pack.map((item) => {
                const dimensions = size(item.kind, item.rotated);
                return <div key={item.id} data-packed={item.id} className={`${styles['packedItem']} ${selection?.id === item.id ? styles['selectedItem'] : ''}`} style={{ gridColumn: `${item.x + 1} / span ${dimensions.width}`, gridRow: `${item.y + 1} / span ${dimensions.height}`, '--item-color': items[item.kind].color } as CSSProperties} aria-hidden="true"><ItemIcon icon={items[item.kind].icon} /><span>{items[item.kind].attack ? `${items[item.kind].attack} ATK` : items[item.kind].block ? `${items[item.kind].block} BLK` : item.kind === 'relic' ? '25' : item.kind === 'tonic' ? '+8' : '11'}</span></div>;
              })}
              {selection && hover && hover.x >= 0 && hover.x < WIDTH && hover.y >= 0 && hover.y < HEIGHT && <div className={`${styles['placementPreview']} ${canPlace(game.pack, selection.kind, hover.x, hover.y, selection.rotated, selection.id ?? -1) ? styles['fits'] : styles['blocked']}`} style={{ gridColumn: `${hover.x + 1} / span ${Math.min(size(selection.kind, selection.rotated).width, WIDTH - hover.x)}`, gridRow: `${hover.y + 1} / span ${Math.min(size(selection.kind, selection.rotated).height, HEIGHT - hover.y)}` }} aria-hidden="true"><span>{canPlace(game.pack, selection.kind, hover.x, hover.y, selection.rotated, selection.id ?? -1) ? '✓' : '×'}</span></div>}
            </div>
            <div className={styles['packInfo']}>
              {selection && selectedInfo ? <>
                <strong>{selectedInfo.name} <small>{size(selection.kind, selection.rotated).width}×{size(selection.kind, selection.rotated).height}</small></strong><p>{selectedInfo.description}</p>
                <span className={styles['placementHint']}>{notice || `Tap a square to ${selection.id === null ? 'pack it' : 'move it'}.`}</span>
                <div className={styles['selectionActions']}>
                  <button onClick={() => { setSelection({ ...selection, rotated: !selection.rotated }); setNotice('Rotated. Choose a square.'); }} aria-label={`Rotate ${selectedInfo.name}`}>↻ Rotate</button>
                  {selection.id !== null && <button onClick={() => send({ type: 'discard', id: selection.id! })}>Leave</button>}
                  <button onClick={() => { setSelection(null); setNotice(''); }}>Done</button>
                </div>
              </> : <>
                <div className={styles['equipment']}><span><b>{gear.attack}</b> strike</span><span><b>{gear.block}</b> block</span></div>
                <p>{ended ? 'Only carried relics count as treasure.' : 'Drag items, or tap to move, rotate, or leave them. Only the best weapon and shield count.'}</p>
                <span className={styles['placementHint']}>{finding ? 'Choose one find to pack.' : 'Packing uses no combat turn.'}</span>
              </>}
            </div>
          </div>
        </aside>
      </div>

      <footer className={styles['footer']}>
        <span>ROUTE {game.seed.toString(36).toUpperCase()} <span className={styles['footerDetail']}>· {game.turns} turns</span></span>
        <div><button aria-pressed={!muted} onClick={() => { audio.current?.activate(); setMuted(!muted); }}>Sound {muted ? 'off' : 'on'}</button><button aria-pressed={motion} onClick={() => setMotion(!motion)}>{motion ? 'Pause motion' : 'Resume motion'}</button><button aria-pressed={expanded} onClick={() => { void immerse(); }}>{expanded ? 'Exit full view' : 'Full view'}</button><button onClick={() => restart(game.seed)}>Restart</button></div>
      </footer>
      {selection && <div data-drag-ghost className={styles['dragGhost']} style={{ width: `calc(var(--cell-width) * ${size(selection.kind, selection.rotated).width} - var(--cell-gap))`, height: `calc(var(--cell-height) * ${size(selection.kind, selection.rotated).height} - var(--cell-gap))`, '--item-color': items[selection.kind].color } as CSSProperties} aria-hidden="true"><ItemIcon icon={items[selection.kind].icon} /></div>}
      <p className={styles['screenReader']} role="status" aria-live="polite">{notice || game.message}</p>
    </div>
  );
}
