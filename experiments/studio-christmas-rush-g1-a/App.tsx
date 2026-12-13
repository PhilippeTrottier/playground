import { useEffect, useRef, useState } from 'react';
import { restore, save } from './bookmark.ts';
import { bargains, profiles, start, upgrades } from './core.ts';
import { play, readSeed, view, type View } from './play.ts';
import { wish } from './wishes.ts';
import s from './styles.module.css';

const rewards = { ...upgrades, ...bargains };
const symbols = {
  pause: 'M7 4V20M17 4V20',
  expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  shrink: 'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  bookmark: 'M6 3Q5 3 5 5V21L12 16L19 21V5Q19 3 18 3Z',
  sound: 'M3 9H6L11 4V20L6 15H3Z M15 8Q19 12 15 16M18 4Q25 12 18 20',
  muted: 'M3 9H6L11 4V20L6 15H3Z M16 9L22 15M22 9L16 15',
  play: 'M6 4L20 12L6 20Z',
  bell: 'M4 17Q7 15 7 10Q7 5 12 5Q17 5 17 10Q17 15 20 17ZM11 20Q12 22 13 20M12 5V2',
};
function Icon({ name }: { name: keyof typeof symbols; }) {
  return <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
    <path d={symbols[name]} strokeWidth={name === 'pause' ? 4 : 2.2} strokeLinecap="round" strokeLinejoin="round" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" />
  </svg>;
}
function Health({ info }: { info: View; }) {
  return <div className={s['health']}>
    <div aria-label={info.hp + ' of ' + info.max + ' hearts'} className={s['hearts']}>
      {Array.from({ length: info.max }, (_, i) => <svg viewBox="0 0 28 26" key={i} aria-hidden="true">
        <path d="M14 24Q1 15 1 8C1 1 9 -1 14 6C20 -2 27 2 27 8Q27 15 14 24Z" fill={i < info.hp ? '#ed4d42' : '#533a47'} stroke={i < info.hp ? '#ffd79a' : '#927063'} strokeWidth="1.5" />
        {i < info.hp && <path d="M5 9Q5 5 9 5" stroke="#fff1c2" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
      </svg>)}
    </div>
    <div className={s['level']}>
      <Icon name="bell" /><b>Lv. {info.level + 1}</b>
      <span className={s['meter']}><i style={{ width: Math.min(100, info.xp / info.target * 100) + '%' }} /></span>
      <span>{info.xp}/{info.target}</span>
    </div>
  </div>;
}
function Collected({ info }: { info: View; }) {
  const list = [...new Set(info.history)];
  if (!list.length) return null;
  return <p className={s['history']}>{list.map(k => {
    const n = info.history.filter(v => v === k).length;
    return rewards[k][0] + (n > 1 ? ' ×' + n : '');
  }).join(' · ')}</p>;
}

export function App() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const control = useRef<ReturnType<typeof play> | null>(null);
  const [seed] = useState(readSeed);
  const [info, setInfo] = useState(() => view(start(seed), 'intro'));
  const [full, setFull] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState(false);
  const { scene } = info;
  useEffect(() => {
    const game = play(canvas.current!, seed, setInfo);
    control.current = game;
    const resize = () => setFull(document.fullscreenElement === root.current);
    const lost = (e: Event) => { e.preventDefault(); game.menu('pause'); setProblem(true); };
    const target = canvas.current!;
    target.addEventListener('contextlost', lost);
    document.addEventListener('fullscreenchange', resize);
    return () => {
      document.removeEventListener('fullscreenchange', resize);
      target.removeEventListener('contextlost', lost);
      control.current = null;
      game.stop();
    };
  }, [seed]);
  function toggleView() {
    if (full) void document.exitFullscreen().catch(() => { });
    else if (expanded) setExpanded(false);
    else if (document.fullscreenEnabled && root.current) void root.current.requestFullscreen().catch(() => setExpanded(true));
    else setExpanded(true);
  }
  function download() {
    const game = control.current;
    if (!game) return;
    const url = URL.createObjectURL(new Blob([save(game.snapshot(), note)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'clock-square-' + info.seed + '-' + info.time.replace(':', 'm') + '.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 6000);
    setMessage('Bookmark prepared for download.');
  }
  async function load(file: File) {
    try {
      if (file.size > 1500000) throw new Error('Large file');
      const data = restore(await file.text());
      if (!control.current) return;
      setNote(data.note);
      control.current.load(data.game);
      setMessage('Bookmark opened.');
    } catch { setMessage('Choose a bookmark saved from this edition of Clock Square.'); }
  }
  const close = () => control.current?.back();
  const more = scene === 'bookmark' || scene === 'playtest';
  const enlarged = full || expanded;
  return <div ref={root} className={s['root'] + ' ' + (expanded ? s['expanded'] : '')}>
    <canvas className={s['field']} ref={canvas} tabIndex={0} aria-label="Clock Square. Steer with WASD or the left stick. Stars fire ahead and return to you." />
    <div className={s['head']}>
      <Health info={info} />
      <div className={s['clock']}>
        <div>{info.demo ? 'Practice' : 'Midnight in'}</div>
        <strong>{info.time}</strong>
      </div>
      <div className={s['controls']}>
        <button aria-label={scene === 'pause' ? 'Continue' : 'Pause'} title={scene === 'pause' ? 'Resume (P)' : 'Pause (P)'} disabled={scene !== 'active' && scene !== 'pause'} onClick={() => control.current?.menu('pause')}>
          <Icon name={scene === 'pause' ? 'play' : 'pause'} />
        </button>
        <button aria-label={info.muted ? 'Enable sound' : 'Mute'} title={info.muted ? 'Enable sound (M)' : 'Mute (M)'} onClick={() => control.current?.mute()}>
          <Icon name={info.muted ? 'muted' : 'sound'} />
        </button>
        <button aria-label={enlarged ? 'Exit fullscreen' : 'Fullscreen'} title={enlarged ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleView}>
          <Icon name={enlarged ? 'shrink' : 'expand'} />
        </button>
        <button title="Bookmark (B)" onClick={() => { setMessage(''); control.current?.menu('bookmark'); }}>
          <Icon name="bookmark" /><span>Bookmark</span>
        </button>
        <button className={s['test']} onClick={() => control.current?.menu('playtest')}>Playtest</button>
      </div>
    </div>
    {scene === 'intro' && <div className={s['picker']}>
      <button aria-label="Previous skater" title="Previous skater (Q)" onClick={() => control.current?.nextHero(-1)}>‹</button>
      <button aria-label="Next skater" title="Next skater (E)" onClick={() => control.current?.nextHero(1)}>›</button>
    </div>}
    {scene === 'intro' && <div className={s['opening']}>
      <div className={s['invite']}>
        <div className={s['kicker']}>Clock Square · Christmas Eve</div>
        <h2>Save Christmas!</h2>
        <p>Outrun Scrooge’s clerks until midnight. Collect bells to grow.</p>
        <p><strong>WASD</strong> or <strong>left stick</strong> to move and aim. Stars fly back to you.</p>
        <p aria-live="polite" className={s['perk']}><b>{profiles[info.hero][0]}</b> · {profiles[info.hero][1]}</p>
        <button className={s['primary']} onClick={() => control.current?.resume()}><Icon name="play" /> Start skating</button>
      </div>
    </div>}
    {scene !== 'active' && scene !== 'intro' && <div className={s['scrim']}>
      <section className={s['panel'] + ' ' + (scene === 'choice' ? s['wide'] : '')} aria-labelledby="scene-title" role="dialog">
        {scene === 'pause' && <>
          <div className={s['kicker']}>{info.demo ? 'Playtest · ' : ''}Seed {info.seed}</div>
          <h2 id="scene-title">Time stands still</h2>
          <p>Steer with WASD or the left stick. Turn after a throw to sweep returning stars through the crowd. Collect golden bells to level up.</p>
          {note && <p className={s['note']}>{note}</p>}
          <Collected info={info} />
          <button className={s['primary']} onClick={close}><Icon name="play" /> {info.choices.length ? 'See choices' : 'Resume'}</button>
          <button onClick={() => { setNote(''); control.current?.nextHero(0); }}>Start over</button>
        </>}
        {scene === 'choice' && <>
          <div className={s['kicker']}>{info.choices[0]! in bargains ? 'A parcel from Scrooge' : 'Level ' + (info.level + 2)}</div>
          <h2 id="scene-title">{info.choices[0]! in bargains ? 'Read the fine print' : 'Pick a Christmas wish'}</h2>
          <div className={s['options']}>{info.choices.map((k, i) =>
            <button key={k} onClick={() => control.current?.pick(k)}>
              <span>{i + 1}</span>
              <canvas width="144" height="120" aria-hidden="true" ref={element => { if (element) wish(element, k); }} />
              <b>{rewards[k][0]}</b>
              <small>{rewards[k][1]}</small>
            </button>
          )}</div>
          <p>Choose with 1–3 or the D-pad and A.</p>
          <Collected info={info} />
        </>}
        {scene === 'playtest' && <>
          <div className={s['kicker']}>Practice · Seed {info.seed}</div>
          <h2 id="scene-title">Playtest</h2>
          <p>Replace this run with a paused scene. Practice has no lasting effects.</p>
          <div className={s['scenes']}>
            {([[64, 'First parcel', 'A gift sits just to your left.'], [460, 'Rush hour', 'Face an entire office at once.'], [894, 'Six seconds left', 'Hold out for the final chime.']] as const).map(([time, title, desc]) =>
              <button key={time} onClick={() => { setNote(''); control.current?.startOver(time); }}><b>{title}</b> {desc}</button>
            )}
          </div>
        </>}
        {scene === 'bookmark' && <>
          <div className={s['kicker']}>Clock Square · {info.time}</div>
          <h2 id="scene-title">Bookmark</h2>
          <label>Note for this moment
            <textarea maxLength={600} value={note} onChange={e => setNote(e.target.value)} placeholder="What do you want to try next?" />
          </label>
          <button className={s['primary']} onClick={download}>Download bookmark</button>
          <label className={s['file']}>Open file
            <input type="file" accept=".json,application/json" onChange={e => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = '';
            }} />
          </label>
          <p aria-live="polite">{message || 'Opening a file replaces the run. Use this same edition.'}</p>
        </>}
        {more && <button onClick={close}>Back</button>}
        {(scene === 'won' || scene === 'lost') && <>
          <div className={s['kicker']}>{info.demo ? 'Practice · ' : ''}Seed {info.seed}</div>
          <h2 id="scene-title">{scene === 'won' ? 'Christmas is saved!' : 'Caught in the paperwork'}</h2>
          <p>{scene === 'won' ? 'Midnight! Every parcel is on its way.' : info.time + ' left until midnight.'}</p>
          <p><strong>{info.kills}</strong> clerks sent home · <strong>{info.returns}</strong> on the return</p>
          <Collected info={info} />
          <button className={s['primary']} onClick={() => { setNote(''); control.current?.startOver(0); }}>Play again</button>
          <button onClick={() => { setNote(''); control.current?.startOver(0, true); }}>New seed</button>
          <button onClick={() => { setNote(''); control.current?.nextHero(0); }}>Change skater</button>
        </>}
      </section>
    </div>}
    <p className={s['mobile']}>Play on a desktop with a keyboard or controller. Widen the window to see the square.</p>
    {problem && <div className={s['scrim']}><div className={s['panel']}>The picture was interrupted. <button onClick={() => location.reload()}>Reload game</button></div></div>}
  </div>;
}
