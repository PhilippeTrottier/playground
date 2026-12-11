import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { act, canPlace, createGame, enemies, equipment, HEIGHT, intent, items, MAX_HEALTH, occupied, ROOM_COUNT, size, snapshot, WIDTH } from './core.ts';
import type { Action, ItemKind } from './core.ts';
import { ItemIcon } from './icons.tsx';
import { createDungeonScene } from './scene.ts';
import type { DungeonScene } from './scene.ts';
import styles from './styles.module.css';

interface Selection { kind: ItemKind; id: number | null; rotated: boolean }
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
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<DungeonScene | null>(null);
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

  function send(action: Action) {
    setGame((current) => act(current, action));
    setNotice('');
    setSelection(null);
  }
  function restart(seed: number) {
    setGame(createGame(seed));
    setSelection(null);
    setNotice('A fresh lantern. Your pack is reset.');
  }
  function choose(kind: ItemKind, id: number | null, rotated = false) {
    setSelection((current) => current?.id === id && current.kind === kind ? null : { kind, id, rotated });
    setNotice(id === null ? 'Choose a glowing square.' : 'Tap a square to move it.');
  }
  function cell(x: number, y: number) {
    if (ended) return;
    if (selection) {
      if (!canPlace(game.pack, selection.kind, x, y, selection.rotated, selection.id ?? -1)) {
        setNotice('Doesn’t fit. Rotate or make room.');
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

  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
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
            {game.phase === 'camp' && <span className={styles['sceneStamp']}>✦ REFUGE · +6 HEALTH</span>}
            {game.phase === 'loot' && <span className={styles['sceneStamp']}>✧ CHAMBER CLEARED</span>}
          </div>

          <div className={styles['encounter']}>
            {game.phase === 'ready' && <div className={styles['welcome']}>
              <div><span className={styles['eyebrow']}>A SMALL DUNGEON, A GOOD JOURNEY</span><h2>Pack light. Fight clever.</h2><p>Read each enemy’s next move. Guard to build focus, then strike. Make room for something worth bringing home.</p></div>
              <button className={styles['primary']} onClick={() => send({ type: 'start' })}>Light the lantern <span aria-hidden="true">↗</span></button>
            </div>}

            {game.phase === 'combat' && <>
              <div className={styles['intent']}>
                <div><span className={styles['eyebrow']}>ENEMY’S NEXT MOVE</span><strong>{next.name}</strong></div>
                <span className={next.damage ? styles['dangerPill'] : styles['safePill']}>{next.damage ? `${next.damage} damage` : next.armor ? `${next.armor} armor` : 'No attack'}</span>
              </div>
              <div className={styles['combatActions']}>
                <button className={styles['strike']} onClick={() => send({ type: 'strike' })}><ItemIcon icon="blade" /><span><strong>Strike</strong><small>{strikeDamage} damage{game.focus ? ` · +${game.focus} focus` : ''}</small></span></button>
                <button className={styles['guard']} onClick={() => send({ type: 'guard' })}><ItemIcon icon="shield" /><span><strong>Guard</strong><small>Block {gear.block} · focus +2</small></span><b>{game.focus}/4</b></button>
                <button className={styles['supply']} disabled={!tonicCount || game.health === MAX_HEALTH} onClick={() => send({ type: 'use', kind: 'tonic' })}><ItemIcon icon="tonic" /><span>Tonic <small>+8 health</small></span><b>×{tonicCount}</b></button>
                <button className={styles['supply']} disabled={!bombCount} onClick={() => send({ type: 'use', kind: 'bomb' })}><ItemIcon icon="bomb" /><span>Spark jar <small>11 damage</small></span><b>×{bombCount}</b></button>
              </div>
              <p className={styles['turnNote']}>{game.turns ? game.message : 'You act first. A finishing blow prevents the enemy’s move.'}</p>
            </>}

            {finding && <>
              <div className={styles['findHeading']}><h2>{game.phase === 'camp' ? 'A little breathing room.' : 'One find for the road.'}</h2><span>{game.phase === 'camp' ? 'Health restored · choose one' : 'Choose one · then place it'}</span></div>
              <div className={styles['finds']}>
                {game.offers.map((kind) => <button key={kind} aria-pressed={selection?.id === null && selection.kind === kind} className={styles['find']} onClick={() => choose(kind, null)} style={{ '--item-color': items[kind].color } as CSSProperties}>
                  <ItemIcon icon={items[kind].icon} /><span><strong>{items[kind].name}</strong><small>{itemStat(kind)} · {items[kind].width}×{items[kind].height}</small></span>
                </button>)}
              </div>
              <div className={styles['findBottom']}><span>{selection?.id === null ? '↓ Place your find in the pack.' : 'Rearrange or leave items to make space.'}</span><button onClick={() => send({ type: 'skip' })}>Leave finds & go <span aria-hidden="true">→</span></button></div>
            </>}

            {ended && <div className={styles['outcome']}>
              <div><span className={styles['eyebrow']}>{game.phase === 'won' ? 'THE ROOTKEEPER IS DEFEATED' : `THE JOURNEY ENDED IN CHAMBER ${game.room + 1}`}</span><h2>{game.phase === 'won' ? 'A lantern for the way home.' : 'Your light can return.'}</h2><p>{game.phase === 'won' ? `${gear.treasure} treasure brought home · ${game.health} health · ${game.turns} turns.` : 'Try the same route with a different pack, or discover a new one.'}</p></div>
              <div className={styles['outcomeActions']}><button className={styles['primary']} onClick={() => restart(game.seed)}>Retry route</button><button onClick={() => restart(newSeed())}>New route <span aria-hidden="true">↗</span></button></div>
            </div>}
          </div>
        </section>

        <aside className={styles['pack']} aria-label="Backpack">
          <div className={styles['packHeader']}><h2>Your pack <small>4 × 3</small></h2><span>{free} free</span></div>
          <div className={styles['packBody']}>
            <div className={styles['packGrid']} role="group" aria-label="Backpack placement grid, four columns and three rows">
              {Array.from({ length: WIDTH * HEIGHT }, (_, index) => {
                const x = index % WIDTH;
                const y = Math.floor(index / WIDTH);
                const item = game.pack.find((item) => occupied(item, x, y));
                const valid = selection && canPlace(game.pack, selection.kind, x, y, selection.rotated, selection.id ?? -1);
                return <button key={index} className={`${styles['cell']} ${valid ? styles['validCell'] : ''}`} style={{ gridColumn: x + 1, gridRow: y + 1 }} onClick={() => cell(x, y)} disabled={ended} aria-label={selection ? `${valid ? 'Place' : 'Cannot place'} ${items[selection.kind].name} at column ${x + 1}, row ${y + 1}` : `${item ? items[item.kind].name : 'Empty'}, column ${x + 1}, row ${y + 1}`} />;
              })}
              {game.pack.map((item) => {
                const dimensions = size(item.kind, item.rotated);
                return <div key={item.id} className={`${styles['packedItem']} ${selection?.id === item.id ? styles['selectedItem'] : ''}`} style={{ gridColumn: `${item.x + 1} / span ${dimensions.width}`, gridRow: `${item.y + 1} / span ${dimensions.height}`, '--item-color': items[item.kind].color } as CSSProperties} aria-hidden="true"><ItemIcon icon={items[item.kind].icon} /><span>{items[item.kind].attack ? `${items[item.kind].attack} ATK` : items[item.kind].block ? `${items[item.kind].block} BLK` : item.kind === 'relic' ? '25' : item.kind === 'tonic' ? '+8' : '11'}</span></div>;
              })}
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
                <p>{ended ? 'A small pack tells a whole story.' : 'Tap an item to inspect, rotate, move, or leave it. Only your best weapon and shield count.'}</p>
                <span className={styles['placementHint']}>{finding ? 'Choose a find to start packing.' : 'No clock. Take your time.'}</span>
              </>}
            </div>
          </div>
        </aside>
      </div>

      <footer className={styles['footer']}>
        <span>ROUTE {game.seed.toString(36).toUpperCase()} <span className={styles['footerDetail']}>· {game.turns} turns</span></span>
        <div><button aria-pressed={motion} onClick={() => setMotion(!motion)}>{motion ? 'Pause motion' : 'Resume motion'}</button><button onClick={() => restart(game.seed)}>Restart</button></div>
      </footer>
      <p className={styles['screenReader']} role="status" aria-live="polite">{notice || game.message}</p>
    </div>
  );
}
