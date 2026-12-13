import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useQueryString } from '../../src/shared/query-state.ts'
import { descriptions, names, type Scene } from './core.ts'
import { scenes } from './bookmark.ts'
import { readSeed, Session } from './session.ts'
import styles from './styles.module.css'

const captions: Record<Scene, string> = {
  'Opening': 'First snow · Learn the ribbon',
  'Sealed present': 'Circle the guarded parcel',
  'Tax parade': 'A procession of crown auditors',
  'Gift rush': 'One parcel away from an upgrade',
  'Last chime': 'Fifteen seconds until midnight'
}

function Score({ state }: { state: ReturnType<Session['snapshot']> }) {
  const { health, max, level, required, xp, time } = state
  return <>
    <div className={styles['score']}>
      <span className={styles['hearts']} aria-label={health + ' of ' + max + ' hearts'}>
        {max > 7 ? '♥ ' + health + ' / ' + max : <>
          {'♥'.repeat(health)}<span>{'♥'.repeat(max - health)}</span>
        </>}
      </span>
      <div className={styles['level']}>
        <span>★ Lv. {level}</span>
        <meter min={0} max={required} value={xp} aria-label="Experience" />
        <span>{xp}/{required}</span>
      </div>
    </div>
    <div className={styles['timer']} aria-label={time + ' to midnight'}>{time}</div>
  </>
}

function Game({ query }: { query: string }) {
  const [session] = useState(() => new Session(readSeed(query)))
  const s = useSyncExternalStore(session.subscribe, session.snapshot)
  const [fullscreen, setFullscreen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const note = useRef<HTMLTextAreaElement>(null)
  const full = expanded || fullscreen
  const active = s.panel === 'live'

  useEffect(() => {
    if (canvas.current) return session.mount(canvas.current)
  }, [session])

  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])

  function toggleFullscreen() {
    if (expanded) setExpanded(false)
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    else if (!document.fullscreenEnabled) setExpanded(true)
    else void root.current?.requestFullscreen().catch(() => setExpanded(true))
  }

  const resumeText = !s.started || (s.fromPause && (s.panel === 'playtest' || s.panel === 'bookmark')) ? 'Back' : s.choices.length ? 'Back to gifts' : s.won || !s.health ? 'View results' : 'Resume'
  const hint = s.scene === 'Opening' && s.time.length === 5 && s.time >= '14:45'
  const build = s.build.map((n, i) => n ? names[i] + (n > 1 ? ' ×' + n : '') : '').filter(Boolean).join(' · ')

  return <div ref={root} className={styles['frame'] + (expanded ? ' ' + styles['expanded'] : '')}>
    <canvas ref={canvas} className={styles['canvas']}
      aria-label="Nettle’s ice rink. Move with WASD or the left stick. Cross your ribbon to wrap tax collectors."
      onPointerDown={e => {
        const box = e.currentTarget.getBoundingClientRect()
        session.ripple((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
      }} />
    {s.started && <Score state={s} />}
    <div className={styles['tools']}>
      {active && <button onClick={() => session.open('pause')} title="Pause (P)">Pause</button>}
      <button aria-pressed={s.panel === 'playtest'} onClick={() => session.open('playtest')}>Playtest</button>
      <button aria-pressed={s.panel === 'bookmark'} onClick={() => session.open('bookmark')}>Bookmark</button>
      <button aria-pressed={!s.muted} onClick={() => session.sound()}>Sound {s.muted ? 'off' : 'on'}</button>
      <button onClick={toggleFullscreen}>{full ? 'Exit full' : 'Full screen'}</button>
    </div>
    {!s.ready && <div className={styles['loading']}>{s.message || 'Lighting the lanterns…'}</div>}
    {s.ready && s.panel === 'start' && <div className={styles['opening']}>
      <div className={styles['kicker']}>✦ &nbsp; Christmas Eve &nbsp; ✦</div>
      <h2>Run, Nettle!</h2>
      <p>Scrooge sent his tax collectors.<br/>Keep Christmas alive for <b>15 minutes.</b></p>
      <p><strong>Cross your ribbon</strong> to wrap everyone<br/>inside the loop into presents.</p>
      <button className={styles['primary']} onClick={() => session.begin()}>Take the ice</button>
      <div className={styles['keys']}><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or left stick</div>
      <small>Bells fire the way you move.</small>
    </div>}

    {active && hint && <div className={styles['tip']}>
      <b>WASD</b> or left stick &nbsp; · &nbsp; Cross the red ribbon to wrap a crowd
    </div>}
    {active && !hint && <div className={styles['tip']}>
      {s.carol ? <><b>Grand carol</b> &nbsp; · &nbsp; Bonus bells for {s.carol}s</> :
        <><b>{s.wrapped % 8} / 8</b> wrapped &nbsp; · &nbsp; Earn a heart and a carol</>}
    </div>}
    {s.ready && !active && s.panel !== 'start' && <div className={styles['veil']} data-celebration={s.panel === 'result' && s.won}>
      <section className={styles['page'] + (s.panel === 'upgrade' ? ' ' + styles['wide'] : '')}>
        {s.panel === 'pause' && <>
          <div className={styles['eyebrow']}>Paused &nbsp; ✦ &nbsp; Seed {s.seed}</div>
          <h2>{s.scene === 'Opening' ? 'Catch your breath' : s.scene}</h2>
          {s.note && <p className={styles['note']}>{s.note}</p>}
          <p>Move with WASD or the left stick. Bells follow your last direction. Circle the crowd and cross your red ribbon to wrap it.</p>
          {build && <p className={styles['build']}>{build}</p>}
          <div className={styles['row']}>
            <button className={styles['primary']} onClick={() => session.resume()}>{resumeText}</button>
            <button onClick={() => session.begin(s.scene)}>Restart</button>
            <button onClick={() => session.home()}>Leave run</button>
          </div>
        </>}
        {s.panel === 'playtest' && <>
          <div className={styles['eyebrow']}>Playtest &nbsp; ✦ &nbsp; Seed {s.seed}</div>
          <h2>Pick a scene</h2>
          <p>Each scene replaces the current run and starts paused. No progress carries over.</p>
          <div className={styles['scenes']}>
            {scenes.map(scene => <button key={scene} onClick={() => session.begin(scene, true)}>
              <b>{scene}</b><small>{captions[scene]}</small>
            </button>)}
          </div>
          <button onClick={() => session.resume()}>{resumeText}</button>
        </>}
        {s.panel === 'bookmark' && <>
          <div className={styles['eyebrow']}>Bookmark &nbsp; ✦ &nbsp; Seed {s.seed}</div>
          <h2>Mark this moment</h2>
          <p>Keep a copy of this scene. Open it in the same version to replace the current run.</p>
          <label>Your note (optional)
            <textarea ref={note} maxLength={280} rows={2} defaultValue={s.note} />
          </label>
          <input type="file" ref={input} hidden accept=".json,application/json" onChange={e => {
            const file = e.currentTarget.files?.[0]
            if (file) void session.restore(file)
            e.currentTarget.value = ''
          }}/>
          {s.message && <p role="status">{s.message}</p>}
          <div className={styles['row']}>
            <button className={styles['primary']} onClick={() => session.bookmark(note.current?.value ?? '')}>Download</button>
            <button onClick={() => input.current?.click()}>Open file</button>
            <button onClick={() => session.resume()}>{resumeText}</button>
          </div>
        </>}
        {s.panel === 'upgrade' && <>
          <div className={styles['eyebrow']}>{s.sealed ? 'Sealed present' : 'Level ' + (s.level + 1)} &nbsp; ✦ &nbsp; Clock stopped</div>
          <h2>{s.sealed ? 'A price for every gift' : 'Choose a gift'}</h2>
          <div className={styles['gifts']}>
            {s.choices.map((id, index) => <button key={id} data-selected={s.selected === index}
              onClick={() => session.upgrade(index)}>
              <span className={styles['numeral']}>{index + 1}</span>
              <span className={styles['badge']} style={{ backgroundPosition: ((id % 7) * 100 / 6) + '% ' + (id > 6 ? '100%' : '0%') }} />
              <b>{names[id]}</b>
              <span>{descriptions[id]}</span>
              <small>{s.sealed ? 'Binding for this run' : id > 10 ? 'Use now' : s.build[id] ? 'Rank ' + (s.build[id] + 1) : 'New'}</small>
            </button>)}
          </div>
          <small>Choose with 1–3, or use the stick and A.</small>
        </>}
        {s.panel === 'result' && <>
          <div className={styles['eyebrow']}>{s.won ? 'Midnight' : 'Office of Seasonal Compliance'}</div>
          {s.won && <div className={styles['celebration']} />}
          <h2>{s.won ? 'Merry Christmas!' : 'Christmas impounded'}</h2>
          <p>{s.won ? 'Nettle delivered every last gift. Even Scrooge got one.' : 'Out of hearts. The clerks filed your ribbon under “Excessive Cheer”.'}</p>
          <p><b>{s.scene === 'Opening' ? s.elapsed + ' on the ice' : s.scene + ' practice'}</b> &nbsp; · &nbsp; <b>{s.wrapped}</b> wrapped<br/>Biggest loop &nbsp; <b>{s.record}</b> &nbsp; · &nbsp; Seed {s.seed}</p>
          {build && <p className={styles['build']}>{build}</p>}
          <div className={styles['row']}>
            <button className={styles['primary']} onClick={() => session.begin(s.scene)}>Replay</button>
            <button onClick={() => session.begin('Opening', false, readSeed(''))}>Fresh run</button>
            <button onClick={() => session.home()}>Back</button>
          </div>
        </>}
      </section>
    </div>}
    <div className={styles['desktop']}>This game needs a desktop display. Use WASD or a gamepad to skate.</div>
  </div>
}

export function App() {
  const query = useQueryString()
  return <Game key={query} query={query}/>
}
