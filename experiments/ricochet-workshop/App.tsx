import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import { BALL, LAUNCH, clampAngle, createGame, fire, positionAt } from './core.ts';
import type { Game, Point, Room, Shot, Waypoint } from './core.ts';
import { advanceFlight, flightTail, newFlight } from './flight.ts';
import { difficulties, difficultyNames, parseChallenge } from './rooms.ts';
import type { Challenge, Difficulty } from './rooms.ts';
import { WorkshopSound } from './sound.ts';
import styles from './styles.module.css';

const colors = ['#ffe660', '#ff8dad', '#7ff1cf', '#d6b7ff', '#ffb16b', '#8edfff'];
const line = (points: readonly Point[]): string => points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
const bearing = (angle: number): string => `${angle + 90 > 0 ? '+' : ''}${Number((angle + 90).toFixed(2))}°`;
const muteKey = storageKey('ricochet-workshop', 'muted');

function savedMute(): boolean {
  try { return localStorage.getItem(muteKey) === 'true'; } catch { return false; }
}

function Flight({ shot, paused, onContact, onComplete }: { shot: Shot; paused: boolean; onContact: (event: Waypoint) => void; onComplete: () => void }) {
  const group = useRef<SVGGElement>(null);
  const ball = useRef<SVGGElement>(null);
  const trail = useRef<SVGPolylineElement>(null);
  const effects = useRef<SVGGElement>(null);
  const clock = useRef(newFlight());
  const ending = useRef(0);
  const contact = useEffectEvent(onContact);
  const complete = useEffectEvent(onComplete);

  useEffect(() => {
    if (paused) return;
    let frame = 0;
    let previous = performance.now();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = (now: number) => {
      const delta = Math.max(0, Math.min(64, now - previous));
      previous = now;
      const next = advanceFlight(shot, clock.current, delta);
      clock.current = next.clock;
      next.events.forEach(contact);
      const point = positionAt(shot, clock.current.distance);
      ball.current?.setAttribute('transform', `translate(${point.x} ${point.y})`);
      group.current?.setAttribute('data-distance', String(clock.current.distance));
      if (!reduced) trail.current?.setAttribute('points', line(flightTail(shot, clock.current.distance)));
      const recent = shot.points.filter((item) => item.kind !== 'launch' && item.kind !== 'end' && item.distance <= clock.current.distance && clock.current.distance - item.distance < 120).slice(-8);
      [...(effects.current?.children ?? [])].forEach((element, index) => {
        const hit = recent[index];
        const age = hit ? (clock.current.distance - hit.distance) / 120 : 1;
        element.setAttribute('opacity', reduced ? '0' : String(1 - age));
        if (!hit) return;
        element.setAttribute('cx', String(hit.x));
        element.setAttribute('cy', String(hit.y));
        element.setAttribute('r', String(8 + age * 25));
        element.setAttribute('stroke', hit.kind === 'target' ? '#ffe660' : hit.kind === 'bumper' ? '#ff96b4' : '#c4e4ff');
      });
      if (clock.current.done) {
        ending.current += delta;
        group.current?.setAttribute('opacity', String(Math.max(0, 1 - ending.current / 180)));
        if (ending.current >= 180) { complete(); return; }
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [shot, paused]);

  return <g ref={group} data-flight="active" data-distance="0" pointerEvents="none">
    <polyline ref={trail} fill="none" stroke="#fff0a3" strokeWidth="4" strokeLinecap="round" opacity=".65" />
    <g ref={effects} fill="none" strokeWidth="2.5">{Array.from({ length: 8 }, (_, index) => <circle key={index} opacity="0" />)}</g>
    <g ref={ball} transform={`translate(${LAUNCH.x} ${LAUNCH.y})`} data-ball="flight"><circle r="13" fill="#fff6b6" opacity=".24" /><circle r={BALL} fill="#fffde8" stroke="#fff" strokeWidth="1.5" /></g>
  </g>;
}

function Session({ challenge, room }: { challenge: Challenge; room: Room }) {
  const [game, setGame] = useState(() => createGame(room));
  const [angle, setAngle] = useState(-115);
  const [history, setHistory] = useState<Game[]>([]);
  const [flight, setFlight] = useState<{ next: Game; shot: Shot; id: number } | null>(null);
  const [hits, setHits] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(savedMute);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState('Clear every ring. Drag the field to aim.');
  const root = useRef<HTMLDivElement>(null);
  const sound = useRef<WorkshopSound | null>(null);
  const shotNumber = useRef(0);
  const busy = flight !== null;
  const final = !busy && game.status !== 'ready';
  const remaining = busy ? game.remaining.filter((id) => !hits.includes(id)) : game.remaining;
  const shotsLeft = Math.max(0, room.shots - game.shotsUsed - (busy ? 1 : 0));

  useEffect(() => {
    const audio = new WorkshopSound();
    sound.current = audio;
    const hidden = () => { if (document.hidden) { setPaused(true); audio.stop(); } };
    const fullscreen = () => { if (document.fullscreenElement === root.current) setExpanded(true); else setExpanded(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement) setExpanded(false); };
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', escape);
    return () => {
      audio.dispose();
      sound.current = null;
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  useEffect(() => { sound.current?.setMuted(muted); }, [muted]);

  function activate() { sound.current?.activate(); }
  function changeAngle(next: number) { setAngle(Math.round(clampAngle(next) * 4) / 4); }
  function launch() {
    if (busy || game.status !== 'ready') return;
    activate();
    const next = fire(game, angle);
    if (!next.lastShot) return;
    setHistory([...history, game]);
    setHits([]);
    setPaused(false);
    setFlight({ next, shot: next.lastShot, id: ++shotNumber.current });
    setMessage('Ball in flight');
    sound.current?.play('launch');
  }
  function contact(event: Waypoint) {
    if (event.kind === 'target' && event.target) {
      const id = event.target;
      const chain = flight?.shot.hits.indexOf(id) ?? 0;
      setHits((old) => [...old, id]);
      sound.current?.play('target', chain);
    } else if (event.kind === 'wall' || event.kind === 'bumper') sound.current?.play(event.kind);
  }
  function finish() {
    if (!flight) return;
    const next = flight.next;
    const count = flight.shot.hits.length;
    setGame(next);
    setFlight(null);
    setMessage(next.status === 'cleared' ? `All rings in ${next.shotsUsed} shots. Try a fresh room.`
      : next.status === 'failed' ? `${next.remaining.length} ${next.remaining.length === 1 ? 'ring' : 'rings'} left. Undo or restart to try another line.`
        : count === 0 ? 'No rings this time. Adjust your angle or undo.' : `${count} collected. ${next.remaining.length} to go.`);
    if (next.status === 'cleared') sound.current?.play('success');
    else if (next.status === 'failed') sound.current?.play('failure');
    else if (count === 0) sound.current?.play('miss');
  }
  function reset() {
    activate();
    sound.current?.stop();
    sound.current?.play('reset');
    setFlight(null); setPaused(false); setHits([]); setHistory([]); setGame(createGame(room));
    setMessage('Room restarted. Aim for a chain.');
  }
  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    activate(); sound.current?.stop(); sound.current?.play('reset');
    setFlight(null); setPaused(false); setHits([]); setGame(previous); setHistory(history.slice(0, -1));
    setMessage('Shot taken back. Try a different angle.');
  }
  function pause() {
    activate(); sound.current?.stop(); setPaused(!paused);
  }
  function toggleSound() {
    activate(); sound.current?.setMuted(!muted); setMuted(!muted);
    try { localStorage.setItem(muteKey, String(!muted)); } catch { /* Sound still works without storage. */ }
    if (muted) sound.current?.play('reset');
  }
  async function immerse() {
    activate();
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setExpanded(false);
    } else {
      setExpanded(true);
      await root.current?.requestFullscreen?.().catch(() => undefined);
    }
  }
  function newRoom(difficulty: Difficulty = challenge.difficulty) {
    updateQuery({ seed: String(challenge.seed % 999999999 + 1), level: difficulty }, 'push');
  }
  function pointAim(event: PointerEvent<SVGSVGElement>) {
    if (busy || final) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 600;
    const y = (event.clientY - bounds.top) / bounds.height * 600;
    changeAngle(y >= LAUNCH.y ? (x < LAUNCH.x ? -165 : -15) : Math.atan2(y - LAUNCH.y, x - LAUNCH.x) * 180 / Math.PI);
  }

  return <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`}>
    <div className={styles['workshop']}>
      <div className={styles['toolbar']}>
        <div><h2>{room.name}</h2><span>ROOM #{challenge.seed}</span></div>
        <div className={styles['tools']}>
          <button onClick={toggleSound} aria-label={muted ? 'Unmute sound' : 'Mute sound'}>{muted ? 'Sound off' : 'Sound on'}</button>
          <button onClick={() => { void immerse(); }} aria-label={expanded ? 'Exit expanded view' : 'Expand game'}>{expanded ? 'Exit ↙' : 'Expand ↗'}</button>
        </div>
      </div>
      <div className={styles['playArea']}>
        <section className={styles['cabinet']} aria-label="Ricochet room">
          <div className={styles['boardTop']}><span>{busy ? paused ? 'PAUSED' : 'BALL IN PLAY' : game.status === 'cleared' ? 'ROOM CLEAR' : 'AIM & FIRE'}</span><span>{room.targets.length - remaining.length} / {room.targets.length} RINGS</span></div>
          <div className={styles['boardWrap']}>
            <svg className={styles['board']} viewBox="0 0 600 600" role="img" aria-label={`${remaining.length} ${remaining.length === 1 ? 'ring' : 'rings'} left. ${room.bumpers.length} round bumpers. Drag to aim, or use the Aim slider.`}
              onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); activate(); pointAim(event); }}
              onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pointAim(event); }}>
              <defs><pattern id="ricochet-dots" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r="1" fill="#9bbaed" opacity=".24" /></pattern><linearGradient id="ricochet-field" x2=".8" y2="1"><stop stopColor="#2058ad" /><stop offset="1" stopColor="#243780" /></linearGradient></defs>
              <rect width="600" height="600" rx="24" fill="#152862" />
              <rect x="19" y="19" width="562" height="562" fill="url(#ricochet-field)" stroke="#91b8ef" strokeWidth="2" />
              <rect x="26" y="26" width="548" height="548" fill="url(#ricochet-dots)" />
              <path d="M35 80V35H80M520 35H565V80M35 520V565H80M520 565H565V520" stroke="#83e1d2" strokeWidth="3" fill="none" opacity=".55" />
              {room.bumpers.map((bumper, index) => <g key={index}>
                <circle cx={bumper.x} cy={bumper.y + 6} r={bumper.r + 2} fill="#14265b" />
                <circle cx={bumper.x} cy={bumper.y} r={bumper.r - 2} fill="#e36e99" stroke="#ffc5dc" strokeWidth="4" />
                <circle cx={bumper.x} cy={bumper.y} r={bumper.r - 9} fill="#c75683" stroke="#f8a9c8" strokeWidth="1.5" strokeDasharray="3 6" />
                <path d={`M${bumper.x - 9} ${bumper.y}h18M${bumper.x} ${bumper.y - 9}v18`} stroke="#ffcfdf" strokeWidth="3" />
              </g>)}
              {room.targets.map((target, index) => <g key={target.id} data-ring={target.id} data-live={remaining.includes(target.id)} className={remaining.includes(target.id) ? styles['ring'] : styles['collected']}>
                {remaining.includes(target.id) ? <><circle cx={target.x} cy={target.y + 4} r="18" fill="#142a65" /><circle cx={target.x} cy={target.y} r="14" fill="none" stroke={colors[index]} strokeWidth="6" /><path d={`M${target.x - 7} ${target.y - 11}a13 13 0 0 1 13 0`} stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /></> : <path d={`m${target.x - 7} ${target.y} 5 5 10-11`} fill="none" stroke={colors[index]} strokeWidth="3" />}
              </g>)}
              <circle cx="300" cy="550" r="27" fill="#142964" stroke="#86b6d9" strokeWidth="2" />
              <g transform={`translate(300 550) rotate(${angle + 90})`} opacity={busy ? 0.4 : 1}>
                <rect x="-10" y="-35" width="20" height="33" rx="5" fill="#7ce6c4" stroke="#d0fff0" strokeWidth="2" /><rect x="-13" y="-39" width="26" height="9" rx="3" fill="#c9ffee" />
                {!busy && !final && <path d="M0-48V-70m-5 5 5-5 5 5" stroke="#f9f5cc" strokeWidth="2" fill="none" />}
              </g>
              {!busy && <circle cx="300" cy="550" r={BALL} fill="#fffbd6" />}
              {flight && <Flight key={flight.id} shot={flight.shot} paused={paused} onContact={contact} onComplete={finish} />}
            </svg>
            {busy && paused && <div className={styles['pauseOverlay']}><strong>Flight paused</strong><button onClick={pause}>Resume flight</button></div>}
            {final && <div className={`${styles['outcome']} ${game.status === 'cleared' ? styles['win'] : ''}`}><span>{game.status === 'cleared' ? '✦ Room clear' : 'Try another line'}</span></div>}
          </div>
          <div className={styles['boardBottom']}><span>◌ COLLECT RINGS</span><span>✚ BUMPERS REFLECT</span></div>
        </section>
        <div className={styles['controls']}>
          <div className={styles['roundInfo']}><span>{difficultyNames[challenge.difficulty]}</span><span><strong>{shotsLeft}</strong> {shotsLeft === 1 ? 'shot' : 'shots'} left</span></div>
          <div className={styles['status']} role="status" aria-live="polite"><p>{busy ? paused ? 'Resume when you’re ready.' : `${hits.length} collected this shot…` : message}</p></div>
          <div className={styles['aimArea']}><div className={styles['aimLabel']}><label htmlFor="ricochet-aim">Aim</label><output htmlFor="ricochet-aim">{bearing(angle)}</output></div>
            <div className={styles['sliderRow']}>
              <button aria-label="Aim left a quarter degree" disabled={busy || final || angle <= -165} onClick={() => changeAngle(angle - 0.25)}>−</button>
              <input id="ricochet-aim" type="range" min="-165" max="-15" step="0.25" value={angle}
                aria-valuetext={`${bearing(angle)} from straight up`} disabled={busy || final}
                onChange={(event) => changeAngle(Number(event.target.value))} />
              <button aria-label="Aim right a quarter degree" disabled={busy || final || angle >= -15} onClick={() => changeAngle(angle + 0.25)}>+</button>
            </div>
          </div>
          <div className={styles['fireRow']}>
            <button className={styles['fire']} disabled={busy} onClick={final ? game.status === 'cleared' ? () => newRoom() : reset : launch}>
              {final ? game.status === 'cleared' ? 'Next room ↗' : 'Try again ↻' : busy ? 'In flight…' : 'Fire shot ↗'}
            </button>
            <button disabled={!busy} onClick={pause} aria-label={paused && busy ? 'Resume flight' : 'Pause flight'}>{paused && busy ? '▶' : 'Ⅱ'}</button>
          </div>
          <div className={styles['secondary']}>
            <div className={styles['smallActions']}>
              <button onClick={undo} disabled={history.length === 0}>↶ Undo shot</button>
              <button onClick={reset}>↻ Restart</button>
            </div>
            <div className={styles['roomControls']}>
              <label><span>Challenge</span>
                <select aria-label="Challenge difficulty" value={challenge.difficulty} onChange={(event) => newRoom(event.target.value as Difficulty)}>
                  {difficulties.map((value) => <option key={value} value={value}>{difficultyNames[value]}</option>)}
                </select>
              </label>
              <button onClick={() => newRoom()}>New room</button>
            </div>
          </div>
          <p className={styles['tip']}>{challenge.difficulty === 'casual' ? 'Four rings, three shots. Undo freely while you learn the banks.' : challenge.difficulty === 'standard' ? 'Five rings, two shots. Build chains on both sides of the field.' : 'Six rings, two shots. Plan two complementary chains.'}</p>
        </div>
      </div>
    </div>
  </div>;
}

export function App() {
  const query = useQueryString();
  const challenge = useMemo(() => parseChallenge(query), [query]);
  const key = `${challenge.seed}-${challenge.difficulty}`;
  const [built, setBuilt] = useState<{ key: string; room?: Room; error?: string } | null>(null);
  useEffect(() => {
    const worker = new Worker(new URL('./room.worker.ts', import.meta.url), { type: 'module' });
    let active = true;
    worker.onmessage = (event: MessageEvent<{ room?: Room; error?: string }>) => { if (active) setBuilt({ key, ...event.data }); };
    worker.onerror = (event) => { event.preventDefault(); if (active) setBuilt({ key, error: 'The room builder stopped. Try a new room.' }); };
    worker.postMessage(challenge);
    return () => { active = false; worker.terminate(); };
  }, [key, challenge]);
  if (built?.key === key && built.room) return <Session key={key} challenge={challenge} room={built.room} />;
  return <div className={styles['root']}><div className={styles['loading']} role="status"><p>{built?.key === key && built.error ? built.error : 'Building your room…'}</p><button onClick={() => updateQuery({ seed: String(challenge.seed % 999999999 + 1), level: challenge.difficulty }, 'push')}>New room</button></div></div>;
}
