import { useEffect, useRef, useState } from 'react';
import { act, cardName, createGame, hint, legalColumns, rankName, snapshot, suits } from './core.ts';
import type { Action } from './core.ts';
import { createTable } from './scene.ts';
import type { HitBox, TableScene } from './scene.ts';
import styles from './styles.module.css';

function boxStyle(box: HitBox) {
  return { left: box.x, top: box.y, width: Math.max(44, box.width + 4), height: box.height + 4 };
}
function freshSeed() { return crypto.getRandomValues(new Uint32Array(1))[0] ?? 31; }

export function App() {
  const [game, setGame] = useState(() => createGame(2));
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [selected, setSelected] = useState<number>();
  const [notice, setNotice] = useState('A small card game for a sunny moment.');
  const [error, setError] = useState('');
  const [layout, setLayout] = useState<{ columns: HitBox[]; stock: HitBox }>({ columns: [], stock: { x: 0, y: 0, width: 0, height: 0 } });
  const host = useRef<HTMLDivElement>(null);
  const table = useRef<TableScene | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const voices = useRef(new Set<OscillatorNode>());
  const valid = legalColumns(game);
  const discard = game.waste.at(-1)!;
  const ended = game.status !== 'playing';
  const previousRank = discard.rank === 1 ? 13 : discard.rank - 1;
  const nextRank = discard.rank === 13 ? 1 : discard.rank + 1;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    function fail(message: string) { setError(message); }
    try {
      table.current = createTable(element, {
        fail,
        layout(columns, stock) { setLayout({ columns, stock }); },
      });
    } catch {
      fail('This card table needs WebGL 2. Try a current browser with graphics acceleration enabled, then reload.');
    }
    return () => { table.current?.dispose(); table.current = null; };
  }, []);
  useEffect(() => { table.current?.update(game, selected, paused || !started); }, [game, selected, paused, started]);
  useEffect(() => {
    const active = voices.current;
    return () => {
      for (const voice of active) voice.stop();
      active.clear();
      void audio.current?.close().catch(() => undefined);
    };
  }, []);

  function note(kind: 'play' | 'draw' | 'restart' | 'win', chain = 0) {
    if (!sound || !audio.current) return;
    const context = audio.current;
    void context.resume().catch(() => undefined);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    const frequency = kind === 'draw' ? 220 : kind === 'restart' ? 330 : kind === 'win' ? 880 : 390 * 2 ** (Math.min(chain, 12) / 12);
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.18, now + .10);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.10, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .25);
    oscillator.connect(gain); gain.connect(context.destination);
    voices.current.add(oscillator);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); voices.current.delete(oscillator); };
    oscillator.start(now); oscillator.stop(now + .26);
  }
  function toggleSound() {
    if (sound) {
      for (const oscillator of voices.current) oscillator.stop();
      voices.current.clear();
      setSound(false);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => setSound(true)).catch(() => setNotice('Sound is unavailable. You can keep playing quietly.'));
    } catch { setNotice('Sound is unavailable. You can keep playing quietly.'); }
  }
  function send(action: Action) {
    if (!started || paused) return;
    const next = act(game, action);
    if (next === game) {
      setNotice('Choose a bottom card one rank above or below the discard. Suits do not matter.');
      return;
    }
    setGame(next);
    setSelected(undefined);
    const top = next.waste.at(-1)!;
    setNotice(action.type === 'undo' ? 'One move back. Try another path.' : action.type === 'draw'
      ? `Drew ${cardName(top)}. ${legalColumns(next).length ? 'A new path is open.' : 'No matching cards yet.'}`
      : `${cardName(top)} played. ${next.chain > 1 ? `${next.chain}-card chain!` : 'What will you uncover?'}`);
    if (action.type !== 'undo') note(next.status === 'won' ? 'win' : action.type, next.chain);
  }
  function restart(seed: number) {
    setGame(createGame(seed));
    setSelected(undefined);
    setPaused(false);
    setStarted(true);
    setNotice(seed === game.seed ? 'The same cards, a fresh perspective.' : 'Fresh cards. See where they lead.');
    note('restart');
  }
  function showHint() {
    const column = hint(game);
    setSelected(column);
    setNotice(column === undefined ? (game.stock.length ? 'No matching bottom card. Draw to open a new path.' : 'No moves remain. Undo to explore another path.')
      : `Try column ${column + 1}: ${cardName(game.columns[column]!.at(-1)!)}. Look at the cards it uncovers.`);
  }

  return (
    <div className={styles['root']} data-status={game.status} data-snapshot={snapshot(game)}>
      <div className={styles['topline']}>
        <div className={styles['progress']} aria-label={`${game.removed} of 35 cards cleared`}>
          <span className={styles['sun']} aria-hidden="true">✳</span>
          <div><span className={styles['eyebrow']}>A TABLE TO YOURSELF</span><strong>{game.removed}<small> / 35 cleared</small></strong></div>
          <div className={styles['track']} aria-hidden="true"><i style={{ width: `${game.removed / 35 * 100}%` }} /></div>
        </div>
        <div className={styles['dealActions']}>
          <button disabled={!!error} onClick={() => restart(game.seed)} aria-label="Replay this deal">↻ <span>Replay</span></button>
          <button disabled={!!error} className={styles['newDeal']} onClick={() => restart(freshSeed())}>New deal <span aria-hidden="true">↗</span></button>
        </div>
      </div>

      <section className={styles['table']} aria-label="Golf solitaire card table">
        <div className={styles['tableLabel']}><span>THE GARDEN TABLE</span><span>GOLF · DEAL {game.seed}</span></div>
        <div ref={host} className={styles['scene']}>
          {layout.columns.map((box, column) => {
            const cards = game.columns[column]!;
            const card = cards.at(-1);
            const playable = valid.includes(column);
            return <button
              key={column}
              className={`${styles['cardTarget']} ${playable ? styles['playable'] : ''} ${selected === column ? styles['hinted'] : ''}`}
              style={boxStyle(box)}
              disabled={!started || paused || ended || !card || !!error}
              aria-label={`Column ${column + 1}: ${card ? cardName(card) : 'empty'}. ${card ? playable ? 'Playable.' : 'Not a match.' : ''} ${cards.length > 1 ? `Behind: ${cards.slice(0, -1).reverse().map(cardName).join(', ')}.` : ''}`}
              onClick={() => send({ type: 'play', column })}
              onPointerEnter={() => table.current?.hover(column)}
              onPointerLeave={() => table.current?.hover(undefined)}
              onFocus={() => table.current?.hover(column)}
              onBlur={() => table.current?.hover(undefined)}
            ><span className={styles['srOnly']}>{card ? rankName(card.rank) : 'Empty'}</span>{selected === column && <span className={styles['hintFlag']}>TRY</span>}</button>;
          })}
          {layout.stock.width > 0 && <>
            <button
              className={`${styles['cardTarget']} ${styles['stock']}`}
              style={boxStyle(layout.stock)}
              aria-label={`Draw a card. ${game.stock.length} remaining`}
              disabled={!started || paused || ended || !game.stock.length || !!error}
              onClick={() => send({ type: 'draw' })}
            ><span className={styles['stockLabel']}>{game.stock.length ? `DRAW · ${game.stock.length}` : 'EMPTY'}</span></button>
            <div className={styles['discardLabel']} style={{ left: layout.stock.x + layout.stock.width * 1.96, top: layout.stock.y + layout.stock.height / 2 + 20 }}>DISCARD</div>
          </>}
        </div>
        <div className={styles['tableFoot']}><span>ONE RANK UP. ONE RANK DOWN.</span><span>♠ ♥ ♣ ♦</span></div>
        {error && <div className={styles['curtain']} role="alert"><span aria-hidden="true">☀</span><h2>The table needs a little help.</h2><p>{error}</p></div>}
        {paused && !error && <div className={styles['curtain']}><span aria-hidden="true">☕</span><h2>A little breather.</h2><p>Your cards will be right here.</p><button onClick={() => setPaused(false)}>Back to the table ↗</button></div>}
        {ended && !paused && !error && <div className={`${styles['outcome']} ${game.status === 'won' ? styles['won'] : ''}`} role="status">
          <span className={styles['outcomeIcon']} aria-hidden="true">{game.status === 'won' ? '✳' : '❧'}</span>
          <div><h2>{game.status === 'won' ? 'A clean table. Beautifully played.' : 'Every path has its ending.'}</h2><p>{game.status === 'won' ? `All 35 cleared · longest chain ${game.bestChain}.` : `${game.removed} cleared · ${35 - game.removed} left. Undo for another path, or try a fresh deal.`}</p></div>
          <button onClick={() => restart(freshSeed())}>Another deal ↗</button>
        </div>}
      </section>

      <div className={styles['console']}>
        {!started ? <div className={styles['welcome']}>
          <div><h2>Find your next little chain.</h2><p>Play a bottom card ±1 from the discard. A ↔ K wraps. Clear all seven columns.</p></div>
          <button disabled={!!error} className={styles['primary']} onClick={() => { setStarted(true); setNotice('Gold outlines show matching bottom cards. Pick one, or draw.'); }}>Take a seat <span aria-hidden="true">↗</span></button>
        </div> : <div className={styles['reading']}>
          <div className={styles['nextRanks']} aria-label={`Discard ${cardName(discard)}. Play ${rankName(previousRank)} or ${rankName(nextRank)}`}>
            <span>PLAY</span><strong>{rankName(previousRank)}</strong><span>or</span><strong>{rankName(nextRank)}</strong><span className={styles['fromDiscard']}>on {rankName(discard.rank)}{suits[discard.suit]}</span>
          </div>
          <p>{ended ? game.status === 'won' ? 'A lovely finish. Ready for another?' : 'No draws or matching cards remain.' : valid.length ? `${valid.length} matching ${valid.length === 1 ? 'card' : 'cards'} · ${game.chain ? `${game.chain} in this chain` : 'find your line'}` : 'No match · draw to find a new path'}</p>
          <span className={styles['chain']}>BEST CHAIN <b>{game.bestChain}</b></span>
        </div>}
        <div className={styles['controlRow']}>
          <div className={styles['tools']}>
            <button disabled={!started || paused || !game.history.length || !!error} onClick={() => send({ type: 'undo' })}>↶ Undo</button>
            <button disabled={!started || paused || ended || !!error} onClick={showHint}>✧ Hint</button>
            <button disabled={!started || !!error} aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? '▶ Resume' : 'Ⅱ Pause'}</button>
            <button aria-pressed={sound} onClick={toggleSound}>{sound ? '♪ Sound on' : '♪ Sound off'}</button>
          </div>
          <p className={styles['notice']} aria-live="polite">{notice}</p>
        </div>
      </div>
    </div>
  );
}
