import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { COMPASS, LANES } from './board.ts';
import { refund } from './campaign.ts';
import { attack, DESIGNS, FINAL, LIFE, PERKS, SEALS, TINT, details, harmony, interest, isPlan, price,
  radius, stamp, tint, title, wage, type Find, type Kind, type Seal } from './catalog.ts';
import { Badge, Icon, Ornament } from './icons.tsx';
import { uncovered } from './planning.ts';
import { Runtime, type Action, type Ui } from './runtime.ts';
import { ARRIVAL, TYPES, health, santaGate } from './waves.ts';
import s from './styles.module.css';

type Send = (action: Action) => void;
type Props = { ui: Ui; send: Send };

function Coin({ n }: { n: number }) {
  return <span className={s['coin']}><Icon name="coin"/>{n}</span>;
}

function Status({ ui, send }: Props) {
  const { game, paused } = ui.view;
  const { book, fight } = game;
  const { wave, life, gold } = book;
  const tools = [
    { action: 'library', title: 'Discoveries', icon: 'book' },
    { action: 'help', title: 'How to play (H)', icon: 'help' },
    { action: 'mute', title: ui.muted ? 'Enable sound (M)' : 'Mute sound (M)', icon: ui.muted ? 'mute' : 'sound' },
    { action: 'full', title: ui.full ? 'Exit fullscreen' : 'Fullscreen', icon: ui.full ? 'exit' : 'expand' },
  ] as const;
  return <div className={s['status']}>
    <div className={s['meters']}>
      <strong>Wave {wave}<span> / {FINAL}</span></strong>
      <span className={s['life']} aria-label="Tree health"><Icon name="tree"/>{fight?.life ?? life}<span>/{LIFE}</span></span>
      <Coin n={gold}/>
    </div>
    <div className={s['tools']}>
      {tools.map(t => <button key={t.action} type="button" title={t.title} aria-label={t.title}
        onClick={() => send(t.action)}><Icon name={t.icon}/></button>)}
      <button type="button" aria-label={paused ? 'Resume' : 'Pause and menu'} title={paused ? 'Resume (P)' : 'Pause and menu (P)'}
        onClick={() => send('pause')}><Icon name="pause"/></button>
    </div>
  </div>;
}

function SealTag({ name }: { name: Seal }) {
  return <b style={{ color: TINT[name] }}>{SEALS[name][0]}</b>;
}

function SealLine({ seed, item }: { seed: number; item: Find }) {
  const plan = isPlan(item);
  const name = plan ? stamp(seed, item)! : tint(seed, item);
  return <span className={s['seal']}><SealTag name={name}/> · {plan ? SEALS[name][1] : '+100% base damage to matching towers'}</span>;
}

function Draft({ ui, send }: Props) {
  const { choices, book } = ui.view.game;
  const { wave, seed, picks } = book;
  const plan = isPlan(choices[0]!);
  const last = book.receipts.at(-1);
  return <section className={s['draft'] + ' ' + s['glass']} aria-label="Discoveries">
    <p className={s['eyebrow']}>{wave === 1 ? 'Christmas Eve' : 'Wave ' + wave + ' · Discovery'}</p>
    <h2>{plan ? 'Choose a tower plan' : 'Hang one ornament'}</h2>
    <p>{wave === 1 ? 'Build towers along the bright lanes. Vault through toys to boost tower hits and protect the tree for 18 waves.' :
      plan ? 'Unlock one tower for this run. Its seal sets a damage bonus.' :
        'Gain a lasting effect and boost towers with the same seal.'}</p>
    {wave > 1 && <p className={s['foot']}>Next · {ui.view.game.schedule.types.map(k => TYPES[k].title).join(', ')}</p>}
    <div className={s['options']}>
      {choices.map((key, i) => {
        const tower = isPlan(key);
        const family = tower ? stamp(seed, key)! : tint(seed, key);
        const matches = picks.filter(isPlan).filter(k => stamp(seed, k) === family);
        return <button key={key} type="button" onClick={() => send({ choose: key })}>
          <span className={s['token']} style={{ color: TINT[family] }}>
            {tower ? <Badge kind={key}/> : <Ornament seal={family}/>}
          </span>
          <span className={s['offer']}>
            <strong><kbd>{i + 1}</kbd> {title(key)} {tower && <Coin n={price(key, 1)}/>}</strong>
            <span>{details(key)}</span>
            {tower && <small>Hit {attack(seed, key, 1, picks).toFixed(1)} / {DESIGNS[key].period}s · Range {radius(key, 1, picks).toFixed(1)}</small>}
            <SealLine seed={seed} item={key}/>
            {!tower && matches.length > 0 && <small>Boosts {matches.map(p => DESIGNS[p].title).join(' and ')}</small>}
            {tower && harmony(seed, key, picks) > 1 && <small>Already boosted ×{harmony(seed, key, picks)}</small>}
          </span>
        </button>;
      })}
    </div>
    {last ? <p className={s['foot']}>Last wave · {last.towerPercent !== undefined &&
      last.towerPercent + '% tower damage · '}{last.leaks} health lost · +{last.income} coins · +{last.dividend} interest</p> :
      <p className={s['foot']}>Passed plans leave the deck. Santa comes from the {COMPASS[santaGate(seed)].toLowerCase()} on wave 18.</p>}
  </section>;
}

function Forecast({ ui, send }: Props) {
  const { game } = ui.view;
  const { schedule, book } = game;
  const pay = interest(book.gold, book.picks);
  const gaps = book.wave <= 4 ? uncovered(game) : [];
  const boss = book.wave === FINAL;
  const last = book.receipts.at(-1);
  return <aside className={s['forecast'] + ' ' + s['glass']}>
    <p className={s['eyebrow']}>Incoming</p>
    <h2>{schedule.name}</h2>
    <div className={s['gates']}>{schedule.gates.map(g => <span key={g}>
      <i style={{ backgroundColor: LANES[g] }}/>{COMPASS[g]}</span>)}</div>
    {gaps.length > 0 && <strong className={s['gap']}>No tower in range · {gaps.map(g => COMPASS[g][0]).join(', ')}</strong>}
    <div className={s['toys']}>
      {schedule.types.map(k => <div key={k}>
        <b>{schedule.spawns.filter(p => p.toy === k).length} {TYPES[k].title}
          <small aria-label={TYPES[k].leak + ' tree damage'}>−{TYPES[k].leak}<Icon name="tree"/></small></b>
        <span>{health(schedule, k)} HP · {TYPES[k].tip}</span>
      </div>)}
    </div>
    <div className={s['pay']}>
      <strong>{boss ? 'Final wave' : 'Clear reward'}</strong>
      {boss ? <p>Spend the bank now. Santa enters from the {COMPASS[santaGate(book.seed)].toLowerCase()}.</p> :
        <><p>+{wage(book.wave)} coins <b>+{pay} interest</b></p>
        <p>{book.picks.includes('bank') ? '16% on savings, up to 20.' : '10% on savings, up to 12.'}</p></>}
    </div>
    {book.wave <= 2 && <p className={s['tactics']}>Skate with WASD. Stars and bell fire automatically. Vault through toys with Space to double the next tower hit.</p>}
    {last && <p className={s['foot']}>Last wave · {last.leaks} health lost<br/>
      {last.towerPercent !== undefined && <>{last.towerPercent}% tower damage<br/></>}
      +{last.income} pay · +{last.dividend} interest</p>}
    <button type="button" className={s['link']} onClick={() => send('library')}>Plans & ornaments →</button>
  </aside>;
}

function Shop({ ui, send }: Props) {
  const { game, tool, selected } = ui.view;
  const { book, history } = game;
  const { gold, picks } = book;
  const tower = book.towers[selected];
  const kind = tower?.kind ?? tool;
  const level = tower?.level ?? 1;
  const next = tower ? price(tower.kind, level + 1) : 0;
  const stock: Kind[] = ['cane', ...picks.filter(isPlan)];
  function preview(compare: 'upgrade' | 'sell') {
    return {
      onPointerEnter: () => send({ compare }),
      onFocus: () => send({ compare }),
      onPointerLeave: () => send({ compare: 'inspect' }),
      onBlur: () => send({ compare: 'inspect' }),
    };
  }
  return <aside className={s['shop'] + ' ' + s['glass']}>
    <div className={s['shopTitle']}><h2>{tower ? 'Tower' : 'Build'}</h2>
      <button type="button" disabled={!history.length} title="Undo (Z)" onClick={() => send('undo')}><Icon name="undo"/> Undo</button></div>
    {!tower && <div className={s['stock']}>
      <button type="button" aria-pressed={!tool} onClick={() => send('inspect')}>
        <kbd>0</kbd><Icon name="cursor"/> Inspect / upgrade
      </button>
      {stock.map((k, i) => <button type="button" key={k} aria-pressed={tool === k} onClick={() => send({ tool: k })}>
        <kbd>{i + 1}</kbd><Badge kind={k}/>{DESIGNS[k].title}<Coin n={price(k, 1)}/>
      </button>)}
    </div>}
    {kind ? <div className={s['spec']}>
      {tower && <h3><Badge kind={kind}/> {DESIGNS[kind].title} · {level}/3</h3>}
      <p>{DESIGNS[kind].effect}</p>
      {kind !== 'cane' && <SealLine seed={book.seed} item={kind}/>}
      <p className={s['numbers']}>Hit {attack(book.seed, kind, level, picks).toFixed(1)} / {DESIGNS[kind].period}s · Range {radius(kind, level, picks).toFixed(1)}</p>
      {kind !== 'cane' && harmony(book.seed, kind, picks) > 1 && <p>Ornaments ×{harmony(book.seed, kind, picks)}</p>}
      {tower && <div className={s['manage']}>
        {tower.casts !== undefined && <p>Last wave · {tower.casts} attacks</p>}
        {level < 3 ? <>
          <p>Upgrade to {attack(book.seed, kind, level + 1, picks).toFixed(1)} damage and {radius(kind, level + 1, picks).toFixed(1)} range.</p>
          <button type="button" {...preview('upgrade')} onClick={() => send('upgrade')} aria-disabled={next > gold}>
            Upgrade <Coin n={next}/><kbd>U</kbd></button>
        </> : <b>Fully upgraded</b>}
        <button type="button" {...preview('sell')} onClick={() => send('sell')}>Sell <Coin n={refund(tower)}/><kbd>Del</kbd></button>
        <button type="button" onClick={() => send('inspect')}>← Build</button>
      </div>}
    </div> : <p>Select a built tower to upgrade or sell it. Pick a plan to preview its range and the new routes.</p>}
    {!tower && tool && book.wave <= 4 && <p className={s['foot']}>Click an empty 2 × 2 space. Keep a path from every gate. Esc to inspect.</p>}
    <button className={s['primary']} type="button" onClick={() => send('launch')}>Start wave {book.wave} <kbd>L</kbd></button>
  </aside>;
}

function PlanReadout({ ui }: { ui: Ui }) {
  const { game, selected, preview } = ui.view;
  if (!preview) return null;
  const { action, balance, dividend, covered, delta } = preview;
  const shortened = COMPASS.filter((_, g) => delta[g]! < 0).map(name => name[0]).join(' · ');
  const lanes = covered.map(g => COMPASS[g][0]).join(' · ');
  const coverage = lanes ? 'In range · ' + lanes : 'No active route in range';
  const shortcuts = shortened ? 'Shorter routes · ' + shortened : 'No routes shortened';
  const options = game.book.towers[selected]?.level === 3 ? 'Sell' : 'Upgrade or Sell';
  const after = action === 'build' ? 'If built' : action === 'upgrade' ? 'If upgraded' : 'If sold';
  return <div className={s['projection']} role="status">
    <strong>{action === 'sell' ? shortcuts : coverage}</strong>
    {action === 'inspect' ? <span>{ui.notice || 'Hover or focus ' + options + ' to preview'}</span> :
      balance < 0 ? <span>{-balance} coins short</span> :
        <span>{after} · {balance} coins{dividend !== null && ' · +' + dividend + ' interest'}</span>}
  </div>;
}

function Fight({ ui }: { ui: Ui }) {
  const b = ui.view.game.fight!;
  const { hero, boss, wave, nextSpawn: next } = b;
  const ready = hero.bell >= b.chargeMax;
  const charged = Math.floor(hero.bell);
  const starts = b.time < 1.57 && b.book.wave !== FINAL;
  const approach = b.book.wave === FINAL && b.time < ARRIVAL;
  if (ui.result) {
    const before = b.book.life;
    const bonus = interest(b.book.gold, b.book.picks);
    const last = b.book.wave === FINAL || b.life === 0;
    return <div className={s['begin'] + ' ' + s['result']} role="status">
      {ui.result}
      <span>Towers dealt {b.towerPercent}% of damage</span>
      <span>{b.kills} stopped · {before - b.life} tree health lost</span>
      {!last && <span>+{wage(b.book.wave)} coins · +{bonus} interest</span>}
    </div>;
  }
  return <>
    <div className={s['progress']}>
      {boss ? <>
        <strong>Santa Claus · {boss.phase}/3</strong>
        <div className={s['bar']}><i style={{ width: 100 * boss.santa.hp / boss.santa.max + '%' }}/></div>
        {boss.spell > 0 && <span>Skate to {boss.stars.length} gold stars · {Math.ceil(boss.spell)}s<br/>Missed stars heal Santa</span>}
      </> : <>
        <strong>{approach ? ui.view.skip || ui.view.reduced ? 'Santa Claus' : 'Santa Claus · Move to skip' :
          <>Stopped · Towers {b.damage.towerKills} · Fox {b.kills - b.damage.towerKills}</>}</strong>
        <span>{approach ? COMPASS[santaGate(b.book.seed)] + ' gate · ' + Math.ceil(ARRIVAL - b.time) + 's' :
          next ? b.pending + ' incoming · ' + COMPASS[next.gate] +
            (next.at > b.time ? ' in ' + Math.ceil(next.at - b.time) + 's' : ' queued') : 'Last group'}</span>
      </>}
    </div>
    <div className={s['skills']}>
      <div><Icon name="star"/><span><b>Auto stars</b><small>Towers +{b.book.picks.includes('ribbon') ? 90 : 45}%</small></span></div>
      <div><Icon name="shoe"/><span><b>Space</b><small>{hero.vaultCd ? Math.max(.1, hero.vaultCd).toFixed(1) + 's' : 'Vault · ×2 hit'}</small></span></div>
      <div className={ready ? s['charged'] : ''}><Icon name="bell"/><span><b>Auto bell</b>
        <small>{ready ? 'Move closer' : charged + ' / ' + b.chargeMax + ' hits'}</small></span></div>
    </div>
    <p className={s['drive']}>WASD skate · Q/E turn · C face threat<br/>Hold click to focus · Right drag to look</p>
    {starts && !boss && <div className={s['begin']}>{wave.name}<span>{COMPASS[wave.gates[0]!]} gate</span></div>}
  </>;
}

function Help() {
  return <section className={s['text']}>
    <h2>Protect the tree</h2>
    <p>Stop the toys before they reach the center. Empty health ends the run. If Santa gets through, you lose even at full health.</p>
    <h3>Build between waves</h3>
    <p>Place 2 × 2 towers next to wrapped gifts to change routes. Gate numbers show steps to the tree and any change. Bright lanes are active this wave. Gold edges show where the tower can fire, even over walls.</p>
    <p>Early forecasts flag gates where no tower can reach the route. Gold flashes on the map show towers firing.</p>
    <p>Inspect a tower and hover or focus Upgrade or Sell to preview the change. A sale can open a shortcut. Move away to see the current layout.</p>
    <p>Use 1–5 to pick a tower, arrows to move, Enter to place. Use 0 to inspect, then select a tower to upgrade (U) or sell (Delete). Z undoes changes on this turn. L launches.</p>
    <h3>Skate and cast</h3>
    <p>WASD or arrows move relative to the camera. Turn with Q/E or right drag, C faces the lead toy or closest gold star. The wheel zooms. Stars fire automatically at the nearest toy within 5.7 cells. Hold the left mouse button over a toy to focus it.</p>
    <p>Stars mark toys for +45% tower damage and bypass armor. Press Space to vault walls or dodge red ice falls. Vaulting through a toy marks and damages it. The next tower hit within 4s deals double damage. A double ring shows your landing. Ice briefly freezes you and drains three bell hits.</p>
    <p>Stars charge the bell. At full charge it rings automatically when a vulnerable toy is nearby, hitting and freezing the group. Chilled toys take extra bell damage. Toys can pass through you. They never damage towers.</p>
    <h3>Make a build</h3>
    <p>Each plan has a colored seal with a condition for extra damage. Every matching ornament adds 100% base damage to those towers. Toys pick up speed after 18 steps. Santa stops twice to recover. Collect his gold stars before the clock runs out and vault over red shock waves.</p>
  </section>;
}

function Library({ ui }: { ui: Ui }) {
  const { book } = ui.view.game;
  return <section className={s['text']}>
    <h2>Discoveries</h2>
    <p>Santa enters at the {COMPASS[santaGate(book.seed)].toLowerCase()} gate on wave 18. Matched colors boost towers all night.</p>
    {book.picks.length === 0 && <p>Choose a plan to start your collection.</p>}
    {book.picks.map(key => <div className={s['entry']} key={key}>
      {isPlan(key) ? <Badge kind={key}/> : <span style={{ color: TINT[tint(book.seed, key)] }}><Ornament seal={tint(book.seed, key)}/></span>}
      <div><strong>{title(key)}</strong>
        <p>{isPlan(key) ? DESIGNS[key].effect : PERKS[key][1]}</p>
        <SealLine item={key} seed={book.seed}/>
      </div>
    </div>)}
  </section>;
}

function SeedForm({ send }: { send: Send }) {
  const [value, setValue] = useState('');
  const valid = /^\d{1,10}$/.test(value) && Number(value) <= 4294967295;
  return <form className={s['seed']} onSubmit={e => {
    e.preventDefault();
    if (valid) send({ seed: Number(value) });
  }}>
    <input aria-label="Seed number" placeholder="Enter seed · 0 to 4294967295" value={value}
      onChange={e => setValue(e.target.value.trim())} inputMode="numeric" maxLength={10}/>
    <button type="submit" disabled={!valid}>Play seed</button>
  </form>;
}

function Menu({ ui, send }: Props) {
  const { book } = ui.view.game;
  const custom = typeof ui.confirm === 'number';
  const confirm = ui.confirm;
  return <div className={s['shade']}>
    <section className={s['modal'] + ' ' + s['glass']} role="dialog" aria-label="Run menu">
      {confirm !== null ? <>
        <h2>Replace this run?</h2>
        <p>Your checkpoint at wave {book.wave} will be replaced.</p>
        <button className={s['primary']} type="button" onClick={() => send(typeof confirm === 'number' ? { seed: confirm } : confirm)}>
          {custom ? 'Play seed ' + confirm : confirm === 'fresh' ? 'New run' : 'Restart this seed'}</button>
        <button type="button" onClick={() => send('cancel')}>Keep playing this run</button>
      </> : <>
        {ui.panel === 'menu' && <>
          <h2>Paused</h2>
          <p>Seed {book.seed} · Wave {book.wave}</p>
          <p>{ui.saved ? 'Refresh returns to the last planning checkpoint on this device.' : 'Storage unavailable. Refresh starts over.'}</p>
          <div className={s['menuButtons']}>
            <button type="button" onClick={() => send('help')}>How to play</button>
            <button type="button" onClick={() => send('library')}>Discoveries</button>
            <button type="button" onClick={() => send('mute')}>Sound {ui.muted ? 'off' : 'on'}</button>
            <button type="button" onClick={() => send('music')}>Music {ui.music ? 'on' : 'off'}</button>
            <button type="button" onClick={() => send('restart')}>Restart seed</button>
            <button type="button" onClick={() => send('fresh')}>New run</button>
          </div>
          <SeedForm send={send}/>
        </>}
        {ui.panel === 'help' && <Help/>}
        {ui.panel === 'library' && <Library ui={ui}/>}
        <button className={s['primary']} type="button" onClick={() => send('pause')}>Resume <kbd>P</kbd></button>
      </>}
    </section>
  </div>;
}

function End({ ui, send }: Props) {
  const { book, phase } = ui.view.game;
  const wins = phase === 'won';
  const final = ui.view.game.fight!;
  const last = final.events.find(e => e.type === 'leak' && e.source === 'santa');
  const time = Math.floor(book.receipts.reduce((sum, r) => sum + r.seconds, 0));
  return <div className={s['shade']}>
    <section className={s['modal'] + ' ' + s['glass']} aria-label="Run result">
      <p className={s['eyebrow']}>Wave {book.wave} · Seed {book.seed}</p>
      <h2>{wins ? 'The tree is safe' : 'The tree went dark'}</h2>
      <p>{wins ? 'Santa’s spell broke. ' + book.life + ' tree health left.' :
        last ? 'Santa reached the tree.' : book.wave === FINAL ? 'The last parade reached the tree.' : 'The toys reached the tree too many times.'}</p>
      <p>{book.receipts.reduce((sum, r) => sum + r.kills, 0)} toys stopped · {book.receipts.reduce((sum, r) => sum + r.dividend, 0)} interest earned</p>
      {book.wave === FINAL && <p>{final.damage.collected} / 6 gold stars collected</p>}
      <p>Towers dealt {final.towerPercent}% of damage this wave</p>
      <p>{Math.floor(time / 60)}m {time % 60}s skating · {book.towers.length} towers</p>
      <button type="button" className={s['primary']} onClick={() => send('fresh')}>New run</button>
      <button type="button" onClick={() => send('restart')}>Replay this seed</button>
    </section>
  </div>;
}

function Interface({ ui, send }: Props) {
  const { game, paused } = ui.view;
  const phase = game.phase;
  return <>
    <Status ui={ui} send={send}/>
    {paused ? <Menu ui={ui} send={send}/> :
      phase === 'draft' ? <Draft ui={ui} send={send}/> :
        phase === 'plan' ? <><Forecast ui={ui} send={send}/><Shop ui={ui} send={send}/></> :
          phase === 'fight' ? <Fight ui={ui}/> : <End ui={ui} send={send}/>}
    {!paused && ui.view.preview?.paths ? <PlanReadout ui={ui}/> :
      <div className={s['notice']} role="status">{ui.audioError ? 'Audio unavailable' : ui.notice}</div>}
  </>;
}

function Game() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hud = useRef<HTMLCanvasElement>(null);
  const run = useRef<Runtime | null>(null);
  const [ui, setUi] = useState<Ui | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    try {
      const runtime = new Runtime(node, canvas.current!, hud.current!, setUi, setError);
      run.current = runtime;
      return () => {
        runtime.dispose();
        run.current = null;
      };
    } catch {
      setError('A WebGL 2 graphics context could not start. Enable hardware acceleration or try another browser.');
    }
  }, []);
  function send(action: Action) { run.current?.action(action); }
  function recover() {
    setError('');
    retry(n => n + 1);
  }
  return <div className={s['root'] + (ui?.expanded ? ' ' + s['expanded'] : '')} key={attempt} ref={attach}>
    <canvas ref={canvas} className={s['surface']} tabIndex={0}
      aria-label="Defense field. H opens controls. P pauses. Use numbers to choose, arrows and Enter to build."/>
    <div className={s['vignette']}/>
    <canvas ref={hud} className={s['hud']} aria-hidden="true"/>
    {error ? <div className={s['shade']}><div className={s['modal'] + ' ' + s['glass']} role="alert">
      <h2>Graphics unavailable</h2><p>{error}</p>
      <button type="button" onClick={recover}>Retry</button>
    </div></div> : ui ? <Interface ui={ui} send={send}/> : <span className={s['notice']}>Preparing the rink…</span>}
  </div>;
}

const small = matchMedia('(max-width: 919px)');
function subscribe(update: () => void) {
  small.addEventListener('change', update);
  return () => small.removeEventListener('change', update);
}

export function App() {
  const narrow = useSyncExternalStore(subscribe, () => small.matches);
  return narrow ? <section className={s['compact']}>
    <Badge kind="fir"/>
    <h2>Play on a larger screen</h2>
    <p>This 3D game needs a keyboard, a desktop browser with WebGL 2 and a window at least 920 pixels wide. A mouse helps you focus individual toys.</p>
    <p>Draft tower plans, weave a maze and skate out to intercept Santa’s parade over 18 waves.</p>
  </section> : <Game/>;
}
