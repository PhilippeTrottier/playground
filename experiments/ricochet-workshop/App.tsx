import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { BALL, LAUNCH, clampAngle, createGame, fire, guidePoints, positionAt, traceShot, usefulAngle } from './core.ts';
import type { Game, Point, Shot } from './core.ts';
import { rooms } from './rooms.ts';
import styles from './styles.module.css';

const ringColors = ['#f9e65c', '#fb819c', '#7ff1cf', '#d8b8ff', '#ffaf6b', '#8edfff'];
function line(points: readonly Point[]): string {
  return points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
}
function bearing(angle: number): string {
  const offset = angle + 90;
  return `${offset > 0 ? '+' : ''}${offset.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}°`;
}

export function App() {
  const [roomIndex, setRoomIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [game, setGame] = useState(() => createGame(rooms[0]!));
  const [angle, setAngle] = useState(-115);
  const [history, setHistory] = useState<Game[]>([]);
  const [shot, setShot] = useState<Shot | null>(null);
  const [travel, setTravel] = useState(0);
  const [completed, setCompleted] = useState<number[]>([]);
  const [message, setMessage] = useState('Clear every ring. You have two shots.');
  const [hinted, setHinted] = useState(false);
  const aimControl = useRef<HTMLInputElement>(null);
  const room = game.room;
  const busy = shot !== null;
  const previous = history.at(-1);
  const preview = useMemo(() => guidePoints(traceShot(room, angle, [])), [room, angle]);
  const ball = shot ? positionAt(shot, travel) : LAUNCH;
  const final = !busy && game.status !== 'ready';
  const cleared = final && game.status === 'cleared';
  const lastHitCount = game.lastShot?.hits.length ?? 0;
  const contactRings = shot?.points.filter((point) =>
    point.distance <= travel && travel - point.distance < 110 && point.kind !== 'launch',
  ) ?? [];
  const eyebrow = busy ? lastHitCount + ' RING CHAIN'
    : cleared ? (roomIndex === rooms.length - 1 ? 'FINALE COMPLETE' : 'BEAUTIFUL BANK SHOT')
      : final ? 'NO SHOTS LEFT' : 'A LITTLE GEOMETRY. A BIG PAYOFF.';
  const status = busy ? 'Watch the chain…' : cleared ? 'Room cleared!' : final ? 'One more try?' : 'Line up a chain';
  const shownRemaining = busy && previous
    ? previous.remaining.filter((id) => !shot.points.some((point) => point.target === id && point.distance <= travel))
    : game.remaining;

  useEffect(() => {
    if (!shot) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const started = performance.now();
    let frame = 0;
    const finish = () => {
      setTravel(shot.distance);
      setShot(null);
    };
    const animate = (now: number) => {
      const distance = reduced ? shot.distance : Math.min(shot.distance, (now - started) * 1.3);
      setTravel(distance);
      if (distance >= shot.distance) finish();
      else frame = requestAnimationFrame(animate);
    };
    const hidden = () => {
      if (document.hidden) finish();
    };
    frame = requestAnimationFrame(animate);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [shot]);

  function changeAngle(next: number) {
    setAngle(Math.round(clampAngle(next) * 4) / 4);
    setHinted(false);
  }

  function launch() {
    if (busy || game.status !== 'ready') return;
    const next = fire(game, angle);
    setHistory([...history, game]);
    setGame(next);
    setTravel(0);
    setShot(next.lastShot);
    const count = next.lastShot?.hits.length ?? 0;
    setMessage(next.status === 'cleared'
      ? `${room.name} cleared in ${next.shotsUsed} ${next.shotsUsed === 1 ? 'shot' : 'shots'}!`
      : next.status === 'failed'
        ? `${next.remaining.length} ${next.remaining.length === 1 ? 'ring' : 'rings'} left. Undo a shot or try a new line.`
        : count > 0
          ? `${count} ${count === 1 ? 'ring' : 'rings'} collected. ${room.shots - next.shotsUsed} shot left.`
          : 'A near miss. Undo and adjust the angle, or try another line.');
    if (next.status === 'cleared') {
      setCompleted((old) => old.includes(roomIndex) ? old : [...old, roomIndex]);
    }
  }

  function selectRoom(index: number) {
    setRoomIndex(index);
    setRevision((value) => value + 1);
    setGame(createGame(rooms[index]!));
    setHistory([]);
    setShot(null);
    setTravel(0);
    setAngle(-115);
    setHinted(false);
    setMessage(`Clear every ring. You have ${rooms[index]!.shots} shots.`);
  }

  function undo() {
    if (!previous) return;
    setShot(null);
    setGame(previous);
    setHistory(history.slice(0, -1));
    setTravel(0);
    setMessage('Shot taken back. Try a different angle.');
    setHinted(false);
  }

  function hint() {
    const best = usefulAngle(game);
    setAngle(best.angle);
    setHinted(true);
    setMessage(`A useful angle is lined up for ${best.hits} ${best.hits === 1 ? 'ring' : 'rings'}. Fire when ready.`);
    aimControl.current?.focus();
  }

  function pointAim(event: PointerEvent<SVGSVGElement>) {
    if (busy || final) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 600;
    const y = (event.clientY - bounds.top) / bounds.height * 600;
    const next = y >= LAUNCH.y ? (x < LAUNCH.x ? -165 : -15) : Math.atan2(y - LAUNCH.y, x - LAUNCH.x) * 180 / Math.PI;
    changeAngle(next);
  }

  return (
    <div className={styles['root']}>
      <div className={styles['workshop']}>
        <div className={styles['roomBar']}>
          <div className={styles['roomName']}>
            <span>ROOM {String(roomIndex + 1).padStart(2, '0')} / 06</span>
            <h2>{room.name}</h2>
          </div>
          <nav className={styles['rooms']} aria-label="Choose a room">
            {rooms.map((item, index) => (
              <button key={item.name} aria-label={`Room ${index + 1}: ${item.name}${completed.includes(index) ? ', cleared' : ''}`}
                aria-current={index === roomIndex ? 'step' : undefined}
                onClick={() => selectRoom(index)}>
                {completed.includes(index) ? <span aria-hidden="true">✓</span> : index + 1}
              </button>
            ))}
          </nav>
        </div>

        <div className={styles['playArea']}>
          <section key={revision} className={styles['cabinet']} aria-label="Ricochet room">
            <div className={styles['boardTop']}>
              <span><i />{busy ? 'BALL IN PLAY' : final ? 'ROUND COMPLETE' : 'READY TO RICOCHET'}</span>
              <span>{room.targets.length - shownRemaining.length} / {room.targets.length} RINGS</span>
            </div>
            <div className={styles['boardWrap']}>
              <svg className={styles['board']} viewBox="0 0 600 600" role="img"
                aria-label={`${room.name}. ${shownRemaining.length} rings left. ${room.bumpers.length} round bumpers. Use the aim slider, or drag on the board to aim.`}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  pointAim(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) pointAim(event);
                }}>
                <defs>
                  <pattern id="ricochet-dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r="1.1" fill="#9aa9f0" opacity=".22" /></pattern>
                  <linearGradient id="ricochet-field" x2=".8" y2="1"><stop stopColor="#294dc0" /><stop offset="1" stopColor="#243c9b" /></linearGradient>
                </defs>
                <rect width="600" height="600" rx="25" fill="#172c74" />
                <rect x="18" y="18" width="564" height="564" rx="12" fill="url(#ricochet-field)" stroke="#758ce2" strokeWidth="3" />
                <rect x="28" y="28" width="544" height="544" fill="url(#ricochet-dots)" />
                <path d="M42 90V42H90M510 42H558V90M42 510V558H90M510 558H558V510" stroke="#aec5ff" fill="none" opacity=".45" strokeWidth="2" />
                <g fill="#b1c8ff" opacity=".3" fontSize="11" fontFamily="monospace" letterSpacing="3">
                  <text x="300" y="49" textAnchor="middle">EQUAL ANGLES. ENDLESS POSSIBILITIES.</text>
                  <text x="45" y="303" transform="rotate(-90 45 303)" textAnchor="middle">BOUNCE / COLLECT / REPEAT</text>
                </g>
                {room.bumpers.map((bumper, index) => {
                  const active = shot?.points.some((point) =>
                    point.kind === 'bumper'
                    && Math.abs(Math.hypot(point.x - bumper.x, point.y - bumper.y) - bumper.r - BALL) < 0.1
                    && travel >= point.distance
                    && travel - point.distance < 120,
                  );
                  return <g key={index} className={active ? styles['bumpHit'] : undefined}>
                    <circle cx={bumper.x} cy={bumper.y + 6} r={bumper.r + 3} fill="#13296a" />
                    <circle cx={bumper.x} cy={bumper.y} r={bumper.r} fill={active ? '#fff1ab' : '#fc8ca8'} stroke="#ffcbdd" strokeWidth="4" />
                    <circle cx={bumper.x} cy={bumper.y} r={bumper.r - 9} fill="none" stroke="#ac365e" strokeWidth="2" strokeDasharray="3 5" />
                    <path d={`M${bumper.x - 10} ${bumper.y}h20M${bumper.x} ${bumper.y - 10}v20`} stroke="#902b50" strokeWidth="3" />
                  </g>;
                })}
                {room.targets.map((target, index) => {
                  const live = shownRemaining.includes(target.id);
                  return <g key={target.id} opacity={live ? 1 : 0.2} className={live ? styles['ring'] : styles['collected']}>
                    {live ? <>
                      <circle cx={target.x} cy={target.y + 4} r="20" fill="#14296b" />
                      <circle cx={target.x} cy={target.y} r="17" fill="none" stroke={ringColors[index]} strokeWidth="9" />
                      <path d={`M${target.x - 7} ${target.y - 11}a13 13 0 0 1 13 0`} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
                    </> : <path d={`m${target.x - 7} ${target.y} 5 5 10-11`} fill="none" stroke={ringColors[index]} strokeWidth="3" />}
                  </g>;
                })}
                {!busy && game.lastShot && <polyline points={line(game.lastShot.points)} fill="none" stroke="#b9d0ff" strokeWidth="2" strokeDasharray="3 7" opacity=".25" />}
                {!busy && !final && <g>
                  <polyline points={line(preview)} fill="none" stroke={hinted ? '#f9e65c' : '#e5efff'} strokeWidth="2.5" strokeDasharray="5 8" opacity=".8" />
                  <circle cx={preview.at(-1)!.x} cy={preview.at(-1)!.y} r="5" fill="#fff4ad" />
                </g>}
                {shot && <>
                  <polyline points={line([...shot.points.filter((point) => point.distance < travel), ball])} fill="none" stroke="#fff0a3" strokeWidth="3" opacity=".75" />
                  {contactRings.map((point, index) => (
                    <circle
                      key={index}
                      cx={point.x}
                      cy={point.y}
                      r={7 + (travel - point.distance) * 0.16}
                      fill="none"
                      stroke={point.kind === 'target' ? '#f9e65c' : '#fff'}
                      strokeWidth="2"
                      opacity={1 - (travel - point.distance) / 110}
                    />
                  ))}
                </>}
                <circle cx="300" cy="550" r="26" fill="#142964" stroke="#8aa1ef" strokeWidth="2" />
                <g transform={`translate(300 550) rotate(${angle + 90})`}>
                  <rect x="-10" y="-35" width="20" height="33" rx="5" fill="#9af3d4" stroke="#dafcef" strokeWidth="3" />
                  <rect x="-13" y="-39" width="26" height="10" rx="3" fill="#dafcef" />
                </g>
                <circle cx="300" cy="550" r="13" fill="#f9e65c" stroke="#fff5b2" strokeWidth="3" />
                {busy && <><circle cx={ball.x} cy={ball.y} r="12" fill="#fff8cd" opacity=".18" /><circle cx={ball.x} cy={ball.y} r={BALL} fill="#fffbe6" /></>}
              </svg>
              {cleared && <div className={styles['winStamp']} aria-hidden="true"><span>✦</span> CLEAN SWEEP <span>✦</span></div>}
            </div>
            <div className={styles['boardBottom']}><span>◌ RINGS COLLECT</span><span>✚ BUMPERS BOUNCE</span></div>
          </section>

          <aside className={styles['console']} aria-label="Aim and fire">
            <div className={styles['scoreRow']}>
              <div><span>SHOTS LEFT</span><strong>{Math.max(0, room.shots - game.shotsUsed)}<small> / {room.shots}</small></strong></div>
              <div className={styles['ammo']} aria-label={`${room.shots - game.shotsUsed} shots left`}>
                {Array.from({ length: room.shots }, (_, index) => <i key={index} className={index < game.shotsUsed ? styles['used'] : undefined} />)}
              </div>
            </div>
            <div className={`${styles['status']} ${cleared ? styles['success'] : final ? styles['failure'] : ''}`} role="status" aria-live="polite">
              <span className={styles['eyebrow']}>{eyebrow}</span>
              <h3>{status}</h3>
              <p>{busy ? 'Every bounce follows the same rules. Watch where your line goes.' : message}</p>
            </div>
            <div className={styles['aimArea']}>
              <div className={styles['aimLabel']}><label htmlFor="ricochet-aim">Aim</label><output htmlFor="ricochet-aim">{bearing(angle)}</output></div>
              <div className={styles['sliderRow']}>
                <button aria-label="Aim left one degree" disabled={busy || final || angle <= -165} onClick={() => changeAngle(angle - 1)}>−</button>
                <input ref={aimControl} id="ricochet-aim" type="range" min="-165" max="-15" step="0.25" value={angle}
                  aria-valuetext={`${bearing(angle)} from straight up`} disabled={busy || final}
                  onChange={(event) => changeAngle(Number(event.target.value))} />
                <button aria-label="Aim right one degree" disabled={busy || final || angle >= -15} onClick={() => changeAngle(angle + 1)}>+</button>
              </div>
              <div className={styles['aimEnds']}><span>↖ LEFT</span><span>STRAIGHT ↑</span><span>RIGHT ↗</span></div>
            </div>
            {final ? <button className={styles['fire']}
              aria-label={cleared ? roomIndex === rooms.length - 1 ? 'Play from the top' : 'Next room' : 'Try room again'}
              onClick={() => selectRoom(cleared ? (roomIndex + 1) % rooms.length : roomIndex)}>
              {cleared ? roomIndex === rooms.length - 1 ? 'Replay rooms' : 'Next room' : 'Try again'} <span aria-hidden="true">↗</span>
            </button> : <button className={styles['fire']} onClick={launch} disabled={busy}> {busy ? 'In flight…' : 'Fire shot'} <span aria-hidden="true">↗</span></button>}
            <div className={styles['smallActions']}>
              <button onClick={undo} disabled={history.length === 0}>↶ Undo shot</button>
              <button onClick={hint} disabled={busy || final}>✧ Useful angle</button>
              <button onClick={() => selectRoom(roomIndex)}>↻ Reset</button>
            </div>
            <div className={styles['fieldNote']}><span>THE WORKSHOP NOTE</span><p>{room.note}</p><small>Drag on the board or use the slider. The dotted guide shows your first bounce.</small></div>
          </aside>
        </div>
        <footer className={styles['footer']}><span>NO CLOCK. NO RUSH.</span><span>Six small rooms for the joy of a good angle.</span><span>{completed.length} / 6 CLEARED</span></footer>
      </div>
    </div>
  );
}
