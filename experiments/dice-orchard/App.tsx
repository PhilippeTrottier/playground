import { useEffect, useRef, useState } from 'react';
import { act, bustChance, createGame, DAYS, fruit, GOAL, PICKS, total } from './core.ts';
import type { BasketSize, Face, Game } from './core.ts';
import styles from './styles.module.css';

function Fruit({ face, className }: { face: Face; className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {face === 'apple' && <>
        <path d="M32 22c-20-14-31 8-21 26 5 10 13 9 21 6 8 3 16 4 21-6 10-18-1-40-21-26Z" fill="#c9573e" />
        <path d="M18 28c-4 4-5 10-3 15" stroke="#efab7d" strokeWidth="3" strokeLinecap="round" />
        <path d="m32 22 2-13" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M35 18c1-10 10-12 17-9-1 8-7 13-17 9Z" fill="#4f754d" />
      </>}
      {face === 'pear' && <>
        <path d="M24 19c-1 15-14 18-14 31 0 16 44 16 44 0 0-13-13-16-14-31-1-11-15-11-16 0Z" fill="#b5ba54" />
        <path d="M21 36c-4 5-7 9-6 14" stroke="#e3df95" strokeWidth="3" strokeLinecap="round" />
        <path d="m32 14 4-10" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M36 11c4-8 13-6 16-3-4 6-11 8-16 3Z" fill="#4f754d" />
      </>}
      {face === 'plum' && <>
        <path d="M33 20c-21-9-30 11-21 27 10 19 29 17 39-1 10-19 0-33-18-26Z" fill="#796081" />
        <path d="M33 23c-7 9-9 22-5 31" stroke="#54465f" strokeWidth="2" />
        <path d="M19 28c-4 3-5 7-5 11" stroke="#b7a0b9" strokeWidth="3" strokeLinecap="round" />
        <path d="m33 21 3-13" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M36 16c1-9 10-10 16-5-3 7-9 9-16 5Z" fill="#4f754d" />
      </>}
      {face === 'crow' && <>
        <path d="M12 43c-2-15 7-23 20-22 1-14 18-16 22-3l8 5-10 5c-1 15-14 24-32 21l-13 7 5-13Z" fill="#37483e" />
        <path d="M17 38c6 3 14 2 21-4-3 12-13 13-21 4Z" fill="#6b7a6d" />
        <circle cx="46" cy="19" r="2" fill="#f5eccd" />
        <path d="m29 48-2 9m12-10 2 10" stroke="#37483e" strokeWidth="3" strokeLinecap="round" />
      </>}
    </svg>
  );
}

function Orchard({ crows }: { crows: number }) {
  return (
    <svg className={styles['orchard']} viewBox="0 0 850 260" aria-hidden="true">
      <defs>
        <pattern id="orchard-hatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(24)">
          <path d="M0 0v9" stroke="#768260" strokeOpacity=".14" strokeWidth="2" />
        </pattern>
      </defs>
      <circle cx="550" cy="80" r="33" fill="#e5b960" />
      <path d="M0 205Q130 135 286 197T590 179T850 190V260H0Z" fill="#b9c3a2" />
      <path d="M0 238Q215 169 410 219T850 224V260H0Z" fill="#94a57e" />
      <path d="M0 240Q300 179 850 240V260H0Z" fill="url(#orchard-hatch)" />
      <path d="M325 260q60-50 145-47l55 47" fill="#d5ccab" />
      {[{ x: 205, y: 177, scale: .8 }, { x: 700, y: 177, scale: .72 }, { x: 450, y: 190, scale: .48 }].map(({ x, y, scale }) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path d="M-6 86 0-20 7 86m-6-37-24-27M2 30l25-24" stroke="#7d7151" strokeWidth="8" fill="none" />
          <path d="M-67-5c-18-28 1-61 32-63 9-37 59-38 73-8 37-1 54 37 34 64 15 27-10 55-40 49-28 20-52 6-60-8-35 9-59-14-39-34Z" fill="#6e855e" />
          <path d="M-63-20c-9-25 10-43 32-44 13-30 47-27 59-4-39-7-57 15-58 39-13-7-23-6-33 9Z" fill="#8a9b70" />
          {[[-39, -29], [15, -51], [42, 0], [-14, 12]].map(([fx, fy], i) => <circle key={i} cx={fx} cy={fy} r="8" fill="#d87951" />)}
        </g>
      ))}
      <path d="M491 74q12-11 24 0m15-13q9-8 18 0M242 49q13-11 26 0" stroke="#f9f3df" strokeWidth="10" strokeLinecap="round" fill="none" />
      {crows > 0 && <path d="m568 137 11-6 9 6 12-7" stroke="#37483e" strokeWidth="4" fill="none" strokeLinecap="round" />}
      {crows > 1 && <path d="m604 127 10-5 9 5 10-5" stroke="#37483e" strokeWidth="3" fill="none" strokeLinecap="round" />}
      <path d="M0 255h850" stroke="#697a58" strokeWidth="2" />
    </svg>
  );
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

function message(game: Game): { title: string; text: string } {
  const result = game.results.at(-1);
  if (game.status === 'finished') return total(game) >= GOAL
    ? { title: 'A splendid season.', text: `The market stall is full. You brought home ${total(game)} points in six mornings.` }
    : { title: 'The season is gathered.', text: `${total(game)} points made it to market. A full stall takes ${GOAL} — try another approach next season.` };
  if (game.status === 'day-over') {
    if (result?.reason === 'crows') return { title: 'The crows got there first.', text: `${result.lost} points scattered. Your earlier harvests are safe. Tomorrow is a fresh start.` };
    if (result?.reason === 'full') return { title: 'A full morning’s work.', text: `All four picks are in. ${game.haul} points have gone safely to market.` };
    return { title: 'Home before the crows.', text: `${game.haul} points banked. A good day to know when to stop.` };
  }
  if (game.picks === 0) return { title: 'A fresh morning.', text: 'Choose your first pick. Three crows in one day will take the whole basket.' };
  if (game.crows === 2) return { title: 'Two crows are watching.', text: `You gathered +${game.lastGain}. One more crow takes today’s basket. Bank it, or take a chance?` };
  return { title: game.crows === 1 ? 'A crow has company in mind.' : 'The branches are generous.', text: `You gathered +${game.lastGain}. Bank your basket, or pick again. The fourth safe pick banks automatically.` };
}

function RiskButton({ count, game, onPick }: { count: BasketSize; game: Game; onPick: (count: BasketSize) => void }) {
  const chance = bustChance(game.crows, count);
  return (
    <button className={styles['pickButton']} onClick={() => onPick(count)}>
      <span className={styles['pickTitle']}>{count === 3 ? 'Small pick' : 'Large pick'} <span aria-hidden="true">↗</span></span>
      <span className={styles['pickMeta']}>{count} dice <span>·</span> <strong>{(chance * 100).toFixed(1)}% crow bust</strong></span>
    </button>
  );
}

export function App() {
  const [game, setGame] = useState(() => createGame(randomSeed()));
  const [confirmRestart, setConfirmRestart] = useState(false);
  const actionArea = useRef<HTMLDivElement>(null);

  // Move keyboard focus to the new action when the old controls leave the DOM.
  useEffect(() => {
    if (game.status !== 'playing' || game.day > 1) {
      actionArea.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }
  }, [game.status, game.day]);

  const score = total(game);
  const copy = message(game);
  const active = game.status === 'playing';
  const finished = game.status === 'finished';
  const result = game.results.at(-1);
  const busted = !active && result?.reason === 'crows';
  const basketLabel = finished ? 'SEASON HARVEST' : active ? 'IN YOUR BASKET' : busted ? 'LOST TO THE CROWS' : 'SAFELY BANKED';
  const basketScore = finished ? score : busted ? result.lost : game.haul;
  const dice: Face[] = game.dice.length ? game.dice : ['apple', 'pear', 'plum', 'apple', 'pear'];

  function pick(count: BasketSize) {
    setGame((current) => act(current, { type: 'pick', dice: count }));
  }

  function bank() {
    setGame((current) => act(current, { type: 'bank' }));
  }

  function nextDay() {
    setGame((current) => act(current, { type: 'next' }));
  }

  function restart(replay = false) {
    setGame(createGame(replay ? game.seed : randomSeed()));
    setConfirmRestart(false);
  }

  return (
    <div className={styles['root']}>
      <header className={styles['header']}>
        <div>
          <p className={styles['eyebrow']}>
            <span aria-hidden="true">✳</span> A little game of good judgment
          </p>
          <h1>Dice <em>Orchard</em><span aria-hidden="true">.</span></h1>
          <p className={styles['subtitle']}>Six mornings. A basket of possibilities.</p>
        </div>
        <div className={styles['seasonStamp']} aria-label={`Market goal: ${GOAL} points in six days`}>
          <span>THE AUTUMN MARKET</span>
          <strong>{GOAL}</strong>
          <span>POINT HARVEST</span>
        </div>
      </header>

      <div className={styles['gameLayout']}>
        <section className={styles['board']} aria-label="Today's orchard">
          <div className={styles['dayBar']}>
            <span className={styles['dayLabel']}>
              <span aria-hidden="true">☀</span> Day {game.day} <span>/ {DAYS}</span>
            </span>
            <span className={styles['mobileStall']}>MARKET <strong>{score} / {GOAL}</strong></span>
            <span className={styles['pickTrack']} aria-label={`${game.picks} of ${PICKS} picks used`}>
              <span>PICKS</span>
              {Array.from({ length: PICKS }, (_, index) => (
                <i key={index} className={index < game.picks ? styles['usedPick'] : ''} />
              ))}
            </span>
          </div>
          <div className={styles['scene']}>
            <div className={styles['basketReadout']}>
              <span>{basketLabel}</span>
              <strong>{basketScore}<small>pts</small></strong>
            </div>
            <div
              className={styles['crowWatch']}
              aria-label={`${Math.min(game.crows, 3)} of 3 crows. Three crows loses today's basket.`}
            >
              <span>CROW WATCH</span>
              <div>
                {[0, 1, 2].map((index) => (
                  <Fruit
                    key={index}
                    face="crow"
                    className={index < game.crows ? styles['activeCrow'] : styles['emptyCrow']}
                  />
                ))}
              </div>
              <small>{game.crows >= 3 ? 'They took the basket' : `${3 - game.crows} away from a bust`}</small>
            </div>
            <Orchard crows={game.crows} />
          </div>
          <div
            className={`${styles['diceTray']} ${!game.dice.length ? styles['waitingTray'] : ''}`}
            aria-label={game.dice.length ? 'Last pick' : 'Fruit you can gather'}
          >
            {dice.map((face, index) => (
              <div
                className={`${styles['die']} ${face === 'crow' ? styles['crowDie'] : ''}`}
                key={`${game.day}-${game.picks}-${index}`}
                style={{ animationDelay: `${index * 45}ms` }}
              >
                <Fruit face={face} />
                <span>{fruit[face].name} <b>{face === 'crow' ? '!' : `+${fruit[face].value}`}</b></span>
              </div>
            ))}
            {!game.dice.length && <p>Your first pick is waiting below</p>}
          </div>
          <div className={styles['turnArea']}>
            <div className={styles['turnMessage']} role="status" aria-live="polite" aria-atomic="true">
              <h2>{copy.title}</h2>
              <p>{copy.text}</p>
            </div>
            <div ref={actionArea}>
              {active ? (
                <div className={styles['actions']}>
                  <RiskButton count={3} game={game} onPick={pick} />
                  <RiskButton count={5} game={game} onPick={pick} />
                  <button className={styles['bankButton']} disabled={game.picks === 0} onClick={bank}>
                    <span>Bank basket</span>
                    <strong>{game.haul} pts <span aria-hidden="true">→</span></strong>
                  </button>
                </div>
              ) : (
                <div className={styles['dayActions']}>
                  {finished ? (
                    <>
                      <button className={styles['nextButton']} onClick={() => restart()}>
                        A new season <span aria-hidden="true">→</span>
                      </button>
                      <button className={styles['replayButton']} onClick={() => restart(true)}>
                        Replay this season
                      </button>
                    </>
                  ) : (
                    <button className={styles['nextButton']} onClick={nextDay}>
                      Into day {game.day + 1} <span aria-hidden="true">→</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className={styles['noTimer']}>No timer. Pick a little. Think a little.</p>
          </div>
        </section>

        <aside className={styles['ledger']} aria-label="Harvest ledger">
          <div className={styles['ledgerHeading']}>
            <span aria-hidden="true">✳</span>
            <p>FROM TREE<br /><strong>TO MARKET</strong></p>
            <span>No. 06</span>
          </div>
          <div className={styles['total']}>
            <span>YOUR MARKET STALL</span>
            <strong>{score}<small> / {GOAL}</small></strong>
            <div
              className={styles['progress']}
              role="progressbar"
              aria-label="Market stall goal"
              aria-valuenow={Math.min(score, GOAL)}
              aria-valuemin={0}
              aria-valuemax={GOAL}
            >
              <div style={{ width: `${Math.min(100, score / GOAL * 100)}%` }} />
            </div>
            <p>{score >= GOAL ? 'The stall is full. Everything else is a bonus.' : `${GOAL - score} points to a full stall`}</p>
          </div>
          <ol className={styles['dayList']}>
            {Array.from({ length: DAYS }, (_, index) => {
              const day = game.results[index];
              const current = !day && game.day === index + 1;
              const dayTitle = day
                ? day.reason === 'crows' ? 'Crow day' : day.reason === 'full' ? 'Full morning' : 'Basket banked'
                : current ? 'In the orchard' : 'A new morning';
              return (
                <li key={index} className={current ? styles['currentDay'] : ''} aria-current={current ? 'step' : undefined}>
                  <span className={styles['dayNumber']}>{String(index + 1).padStart(2, '0')}</span>
                  <span>
                    {dayTitle}
                    {day && (
                      <small>
                        {day.picks} {day.picks === 1 ? 'pick' : 'picks'} · {day.crows} {day.crows === 1 ? 'crow' : 'crows'}
                      </small>
                    )}
                  </span>
                  <strong>{day ? day.score : '—'}</strong>
                </li>
              );
            })}
          </ol>
          <div className={styles['fieldNotes']}>
            <h2>The field notes</h2>
            <p>Each die has two apples, two pears, one plum, and one crow.</p>
            <div className={styles['fruitKey']}>
              {(['apple', 'pear', 'plum'] as const).map((face) => (
                <span key={face}>
                  <Fruit face={face} />
                  <b>{fruit[face].value}</b>
                  <small>{fruit[face].name}</small>
                </span>
              ))}
            </div>
            <p><strong>Three crows end the day.</strong> Only today’s basket is lost. Four safe picks bank it automatically.</p>
          </div>
          {confirmRestart ? (
            <div className={styles['restartConfirm']}>
              <p>Leave this harvest and start fresh?</p>
              <button onClick={() => restart()}>Start fresh</button>
              <button onClick={() => setConfirmRestart(false)}>Keep playing</button>
            </div>
          ) : (
            <button className={styles['restartButton']} onClick={() => setConfirmRestart(true)}>
              Start a new season <span aria-hidden="true">↻</span>
            </button>
          )}
        </aside>
      </div>
      <footer className={styles['footer']}>
        <span>ORCHARD RULE No. 1</span> A small harvest at home is better than a grand one with the crows.
      </footer>
    </div>
  );
}
