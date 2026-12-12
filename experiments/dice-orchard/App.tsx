import { useEffect, useRef, useState } from 'react';
import { act, bustChance, createGame, crowCount, currentOrder, DAYS, fruit, GOAL, ROLLS, rollIndices, scoreHand, total } from './core.ts';
import type { Face, Game } from './core.ts';
import { Fruit, Orchard } from './Art.tsx';
import { OrchardAudio } from './audio.ts';
import styles from './styles.module.css';
type Phase = 'rolling' | 'banking' | 'scattering' | null;
function randomSeed() { return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1; }
function describe(game: Game): string {
  const result = game.results.at(-1);
  if (game.status === 'finished') return total(game) >= GOAL ? `Market filled · ${total(game)} points` : `Season complete · ${total(game)} of ${GOAL} points`;
  if (game.status === 'day-over') return result?.reason === 'crows' ? `Three crows · ${result.lost} points lost today` : `${result?.score ?? 0} points delivered to market`;
  if (!game.rolls) return 'Roll five dice. Then tap fruit to hold it.';
  if (rollIndices(game).length === 0) return 'All fruit held. Bank this hand, or release a die.';
  return 'Tap fruit to hold or release. Crows stay locked.';
}

export function App() {
  const [game, setGame] = useState(() => createGame(randomSeed()));
  const [phase, setPhase] = useState<Phase>(null);
  const [moving, setMoving] = useState<number[]>([]);
  const [sound, setSound] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [rules, setRules] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const actionArea = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pending = useRef<Game | null>(null);
  const busy = useRef(false);
  const audio = useRef<OrchardAudio | null>(null);
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function playerAudio() { audio.current ??= new OrchardAudio(); audio.current.activate(); return audio.current; }
  function clearMotion() { timers.current.forEach(clearTimeout); timers.current = []; pending.current = null; busy.current = false; }
  function schedule(callback: () => void, delay: number) { timers.current.push(setTimeout(callback, delay)); }

  useEffect(() => {
    const onHidden = () => {
      if (!document.hidden) return;
      audio.current?.stop();
      if (pending.current) { setGame(pending.current); pending.current = null; }
      timers.current.forEach(clearTimeout); timers.current = []; busy.current = false; setPhase(null);
    };
    const onFullscreen = () => setExpanded(document.fullscreenElement === root.current);
    document.addEventListener('visibilitychange', onHidden);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      timers.current.forEach(clearTimeout); audio.current?.dispose(); audio.current = null;
      document.removeEventListener('visibilitychange', onHidden); document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, []);
  useEffect(() => {
    if (game.status !== 'playing' && phase === null) actionArea.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [game.status, phase]);
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement) setExpanded(false); };
    window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape);
  }, [expanded]);

  const active = game.status === 'playing';
  const finished = game.status === 'finished';
  const order = currentOrder(game);
  const hand = scoreHand(game.dice, order);
  const result = game.results.at(-1);
  const arrivingScore = phase && result?.day === game.day ? result.score : 0;
  const score = total(game) - arrivingScore;
  const crows = crowCount(game);
  const indices = rollIndices(game);
  const busted = !active && result?.reason === 'crows';
  const shownDice: Face[] = game.dice.length ? game.dice : ['apple', 'pear', 'plum', 'apple', 'pear'];
  const risk = bustChance(crows, indices.length);
  const displayScore = busted ? 0 : hand.total;
  const delivered = !active && !busted && !phase;
  const orderMet = hand.order > 0 && !busted;

  function finishRoll(next: Game) {
    const soundPlayer = audio.current;
    soundPlayer?.play(crowCount(next) > crows ? 'crow' : 'land');
    if (next.status !== 'playing') {
      const lost = next.results.at(-1)?.reason === 'crows';
      setPhase(lost ? 'scattering' : 'banking');
      if (!lost) soundPlayer?.play('bank');
      schedule(() => { setPhase(null); busy.current = false; pending.current = null; if (next.status === 'finished' && total(next) >= GOAL) audio.current?.play('combo'); }, reduce() ? 80 : 580);
    } else {
      if (scoreHand(next.dice, currentOrder(next)).bonus >= 12) soundPlayer?.play('combo');
      setPhase(null); busy.current = false; pending.current = null;
    }
  }
  function roll() {
    if (busy.current || !active || !indices.length) return;
    const soundPlayer = playerAudio(); soundPlayer.play('roll');
    const next = act(game, { type: 'roll' });
    busy.current = true; pending.current = next; setMoving(indices); setPhase('rolling');
    schedule(() => setGame(next), reduce() ? 30 : 260);
    schedule(() => finishRoll(next), reduce() ? 100 : 600);
  }
  function hold(index: number) {
    if (busy.current || !active || !game.rolls || game.dice[index] === 'crow') return;
    playerAudio().play(game.held[index] ? 'release' : 'hold');
    setGame(act(game, { type: 'hold', index }));
  }
  function bank() {
    if (busy.current || !active || !game.rolls) return;
    playerAudio().play('bank');
    const next = act(game, { type: 'bank' }); pending.current = next; busy.current = true; setPhase('banking');
    schedule(() => { setGame(next); setPhase(null); pending.current = null; busy.current = false; if (next.status === 'finished' && total(next) >= GOAL) audio.current?.play('combo'); }, reduce() ? 80 : 580);
  }
  function nextDay() { clearMotion(); playerAudio().play('next'); setPhase(null); setGame(act(game, { type: 'next' })); }
  function restart(replay = false) { clearMotion(); audio.current?.stop(); playerAudio().play('restart'); setPhase(null); setGame(createGame(replay ? game.seed : randomSeed())); setConfirmRestart(false); }
  function toggleSound() { const enabled = !sound; setSound(enabled); audio.current ??= new OrchardAudio(); audio.current.setEnabled(enabled); if (enabled) audio.current.play('hold'); }
  async function toggleExpanded() {
    if (document.fullscreenElement === root.current) { await document.exitFullscreen().catch(() => undefined); setExpanded(false); }
    else if (expanded) setExpanded(false);
    else { setExpanded(true); if (root.current?.requestFullscreen) await root.current.requestFullscreen().catch(() => undefined); }
  }

  return <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={phase ?? 'idle'}>
    <section className={styles['board']} aria-label="Orchard game">
      <div className={styles['toolbar']}>
        <span className={styles['dayLabel']}>☀ Day {game.day}<small> / {DAYS}</small></span>
        <span className={styles['market']} aria-label={`Market ${score} of ${GOAL} points`}>MARKET <strong key={score} className={delivered ? styles['received'] : undefined}>{score}<small> / {GOAL}</small></strong></span>
        <div className={styles['tools']}>
          <button onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Mute sound' : 'Enable sound'} title={sound ? 'Mute sound' : 'Enable sound'}>{sound ? '♪' : '♪̸'}<span>{sound ? 'On' : 'Off'}</span></button>
          <button onClick={() => { void toggleExpanded(); }} aria-label={expanded ? 'Exit expanded view' : 'Expand game'} title={expanded ? 'Exit expanded view' : 'Expand game'}>{expanded ? '↙' : '⛶'}</button>
        </div>
      </div>
      <div className={`${styles['scene']} ${busted ? styles['spoiled'] : ''}`}>
        <Orchard crows={crows} />
        <div className={styles['order']} data-met={orderMet}>
          <span>MARKET ORDER <b>+{order.bonus}</b></span>
          <strong>{order.text}</strong>
          <div className={styles['progress']}>
            {Array.from({ length: order.target }, (_, i) => <i key={i} data-filled={!busted && i < hand.matched} />)}
            <small>{busted ? 'Lost' : orderMet ? '✓ Met' : `${hand.matched} / ${order.target}`}</small>
          </div>
        </div>
        <div className={styles['crowWatch']} aria-label={`${Math.min(crows, 3)} of 3 locked crows`}>
          <div>{[0, 1, 2].map(i => <Fruit key={i} face="crow" className={i < crows ? styles['activeCrow'] : styles['emptyCrow']} />)}</div><span>3 crows lose today’s hand</span>
        </div>
        <div className={styles['basket']} aria-label={`Current hand ${displayScore} points`}>
          <svg viewBox="0 0 180 85" aria-hidden="true"><path d="M39 31C37-6 142-6 141 31" stroke="#94502b" strokeWidth="9" fill="none"/><path d="m17 25 13 54h120l13-54Z" fill="#e9a04c" stroke="#9a582e" strokeWidth="3"/><path d="M25 43h129M30 62h121M51 28l7 49m32-49v49m38-49-7 49" stroke="#ba7437" strokeWidth="3"/></svg>
          <strong key={game.rolls} className={game.rolls ? styles['tally'] : undefined}>{displayScore}<small>pts</small></strong>
          <span>{busted ? 'Basket lost' : !game.rolls ? 'Today’s basket' : hand.combo}</span>
        </div>
        {(phase === 'banking' || phase === 'scattering') && <div className={`${styles['transfer']} ${phase === 'scattering' ? styles['scatter'] : ''}`} aria-hidden="true">{shownDice.filter(face => face !== 'crow').map((face, i) => <Fruit key={i} face={face} className={styles[`flying${i}`]} />)}</div>}
      </div>
      <div className={styles['tray']} aria-label="Dice. Tap fruit to hold or release.">
        {shownDice.map((face, index) => {
          const held = !!game.held[index]; const locked = game.rolls > 0 && face === 'crow';
          return <button key={index} onClick={() => hold(index)} onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) hold(index); } }} onKeyUp={event => { if (event.key === ' ' || event.key === 'Enter') event.preventDefault(); }} className={`${styles['die']} ${held ? styles['held'] : ''} ${locked ? styles['crowDie'] : ''} ${phase === 'rolling' && moving.includes(index) ? styles['rolling'] : ''}`}
            aria-label={`Die ${index + 1}: ${fruit[face].name}${locked ? ', locked crow' : !active ? busted ? ', lost' : ', banked' : game.rolls ? held ? ', held' : ', will reroll' : ', not rolled'}`}
            style={{ animationDelay: `${index * 14}ms` }} aria-pressed={held} disabled={!active || !game.rolls || locked || phase !== null} data-index={index}>
            <Fruit face={face} /><span>{fruit[face].name}</span><small>{locked ? 'LOCKED' : !game.rolls ? '—' : !active ? busted ? 'LOST' : 'BANKED' : held ? 'HELD' : 'HOLD'}</small>
          </button>;
        })}
      </div>
      <div className={styles['turn']}>
        <div className={styles['handInfo']}>
          <span>{!game.rolls ? 'Pairs · triples · full houses' : busted ? 'Earlier deliveries are safe' : `${hand.base} fruit + ${hand.bonus} combination${hand.order ? ` + ${hand.order} order` : ''}`}</span>
          <span className={styles['rollTrack']} aria-label={`${game.rolls} of ${ROLLS} rolls used`}>ROLLS {Array.from({ length: ROLLS }, (_, i) => <i key={i} className={i < game.rolls ? styles['usedRoll'] : ''} />)}</span>
        </div>
        <p className={styles['status']} role="status" aria-live="polite" aria-atomic="true">{phase === 'rolling' ? 'Dice rolling…' : phase === 'banking' ? 'Delivering to market…' : phase === 'scattering' ? 'The crows scatter the basket…' : describe(game)}</p>
        <div ref={actionArea} className={styles['actions']}>
          {active ? <>
            <button className={styles['rollButton']} onClick={roll}
              onKeyDown={event => { if (event.repeat && event.key === 'Enter') event.preventDefault(); }}
              disabled={!indices.length} aria-disabled={phase !== null || !indices.length}>
              <strong>{!indices.length ? 'All held' : game.rolls ? `Reroll ${indices.length} ${indices.length === 1 ? 'die' : 'dice'}` : 'Roll five dice'}</strong>
              <small>{!indices.length ? 'Release a die to reroll' : game.rolls ? `${ROLLS - game.rolls} left · ${(risk * 100).toFixed(1)}% bust risk` : '4 rolls at most · crows stay locked'}</small>
            </button>
            <button className={styles['bankButton']} onClick={bank} disabled={!game.rolls || phase !== null}><span>Bank hand</span><strong>{hand.total}<small> pts →</small></strong></button>
          </> : finished ? <><button className={styles['rollButton']} onClick={() => restart()} disabled={phase !== null}><strong>New season →</strong><small>{score >= GOAL ? `${score - GOAL} above the goal` : `${GOAL - score} short of the goal`}</small></button><button className={styles['secondaryButton']} onClick={() => restart(true)} disabled={phase !== null}>Replay season</button></> : <button className={styles['rollButton']} onClick={nextDay} disabled={phase !== null}><strong>Day {game.day + 1} →</strong><small>{result?.reason === 'full' ? 'Fourth roll delivered automatically' : 'New dice · new market order'}</small></button>}
        </div>
      </div>
      <div className={styles['bottomBar']}>
        <button onClick={() => setRules(!rules)} aria-expanded={rules}>Payouts {rules ? '−' : '+'}</button>
        <span>{finished ? '6 days complete' : 'Bank any roll · fourth roll banks automatically'}</span>
        <button onClick={() => setConfirmRestart(!confirmRestart)} aria-expanded={confirmRestart}>New season ↻</button>
      </div>
      {confirmRestart && <div className={styles['restartConfirm']}><span>Leave this season?</span><button onClick={() => restart()}>Start fresh</button><button onClick={() => setConfirmRestart(false)}>Keep playing</button></div>}
      {rules && <div className={styles['payouts']}><p>Fruit: apple 1 · pear 2 · plum 3. Add the best combination bonus, then the market order if met.</p><dl>{[['Pair', 4], ['Fruit trio¹', 8], ['Two pairs', 12], ['Three of a kind', 12], ['Full house', 22], ['Four of a kind', 24], ['Five of a kind', 40]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>+{value}</dd></div>)}</dl><small>¹ All three fruit types. Full house = three of one fruit + two of another. Each die: 2 apples, 2 pears, 1 plum, 1 crow.</small></div>}
    </section>
    <details className={styles['ledger']}><summary>Season deliveries <span>{score} / {GOAL}</span></summary><ol>{Array.from({ length: DAYS }, (_, i) => <li key={i}><span>Day {i + 1}</span><span>{game.results[i]?.combo ?? (game.day === i + 1 ? 'In the orchard' : '—')}</span><strong>{game.results[i]?.score ?? '—'}</strong></li>)}</ol></details>
  </div>;
}
