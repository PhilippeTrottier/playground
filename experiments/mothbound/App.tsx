import { Hatchlings } from './Places.tsx';
import { useCallback, useEffect, useLayoutEffect, useRef, useMemo, useState, type CSSProperties } from 'react';
import { Garden, type Flight } from './Garden.tsx';
import { Atlas, Guide, Icon, Modal } from './Panels.tsx';
import { Flower, Moth, Scene } from './Art.tsx';
import { boardAt, chapterOf, chapters, perChapter, total } from './journey.ts';
import { blank, decode, load, record, save, unavailable, visit, type Logbook } from './save.ts';
import { colors, owner, directions, fly, names, nextFlower, replay, type Board } from './core.ts';
import { route } from './solver.ts';
import { Chimes } from './sound.ts';
import css from './styles.module.css';

function lesson(board: Board, index: number) {
  if (index === 0) return 'Drag the moth to fly until stopped. Land on the gold flower.';
  if (index === 1) return 'Tap along a row or column to fly. Stones and edges stop you.';
  if (index === 2) return 'You must stop on a flower to light it. Try approaching from another side.';
  if (board.relay && /[xyz]/.test(board.map)) return 'Take turns and finish on both rings. Plain flowers stay lit.';
  if (board.relay) return 'Take turns. After each flight, steer the other moth.';
  if (/[xyz]/.test(board.map)) return 'Stay on the ringed flowers to keep them lit. Plain ones stay bright.';
  if (board.ordered) return 'Land on matching flowers in number order. Start at 1.';
  switch (chapterOf(index)) {
    case 0: return 'Land on every flower. They stay lit when you fly away.';
    case 1: return 'Tap a moth to steer it. Use the other as a stop. Match each flower.';
    case 3: return 'Exit the other well in the same direction. You need space to land.';
    case 4: return 'Striped shutters block you. Dashed ones let you pass. Each flight swaps them.';
    case 5: return 'Wind turns you mid-flight. Follow the arrows to a clear landing.';
    case 7: return 'A shell stops you once, then breaks. Leave room to fly into it.';
    case 12: return 'Three moths now share the garden. Match the marks on their wings.';
    default: return 'Land on every matching flower. Use another moth to stop short.';
  }
}

function currentMoth(book: Logbook) {
  const recent = book.moves.at(-1);
  return recent && boardAt(book.index).relay ? 1 - (parseInt(recent, 12) >> 2) : 0;
}

const keys = ['arrowup', 'arrowright', 'arrowdown', 'arrowleft', 'w', 'd', 's', 'a'];

export function App() {
  const [initial] = useState(() => load());
  const [book, setBook] = useState(initial.data);
  const [warning, setWarning] = useState(initial.warning);
  const [audio] = useState(() => new Chimes());
  const [selected, setSelected] = useState(() => currentMoth(initial.data));
  const [panel, setPanel] = useState<'Atlas' | 'Field guide'>();
  const [message, setMessage] = useState({ text: '', id: 0 });
  const [flight, setFlight] = useState<Flight>();
  const [hint, setHint] = useState<number>();
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const queued = useRef<number[]>([]);
  const { index, moves } = book;
  const board = useMemo(() => boardAt(index), [index]);
  const states = useMemo(() => replay(board, decode(moves))!, [board, moves]);
  const state = states.at(-1)!;
  const chapter = chapterOf(index);
  const grove = index % perChapter;
  const story = chapters[chapter]!;
  const solved = board.all === state.lit;
  const complete = solved && !flight;
  const stranded = !solved && !flight && state.moths.every((_,who) =>
    directions.every((_,dir) => typeof fly(board, state, who*4+dir) === 'string'));
  const finale = index === total-1;
  const chapterEnd = grove === perChapter - 1;
  const shown = flight?.before ?? state;
  const lit = board.flowers.filter((_,i) => (shown.lit & (1 << i)) !== 0).length;

  const store = useCallback((data: Logbook, erase = false) => {
    setBook(data);
    setWarning(save(data,erase) ? '' : unavailable);
  }, []);
  const tell = useCallback((text = '') => {
    setMessage(old => ({ text, id: old.id + 1 }));
    setHint(undefined);
  }, []);
  const reject = useCallback((text: string) => {
    tell(text);
    if (book.sound) audio.play('blocked');
  }, [tell, book.sound, audio]);
  function select(who: number) {
    if (who >= board.starts.length) return;
    if (state.passed === who + 1) { reject('The other moth flies this turn.'); return; }
    setSelected(who);
    tell(`${names[who]} selected. Swipe or tap in a straight line.`);
    if (book.sound && who !== selected) audio.play('choose', who);
  }
  const launch = useCallback((move: number) => {
    const path: number[] = [];
    const next = fly(board, state, move, path);
    const who = move >> 2;
    if (typeof next === 'string') {
      queued.current = [];
      reject(next);
      return;
    }
    setSelected(board.relay ? 1-who : who);
    const trail = [state.moths[who]!, ...path];
    tell();
    store(record(book, moves + move.toString(12), next.lit === board.all));
    setFlight({ who, trail, before: state, reverse: false });
    if (book.sound) {
      audio.play('lift', who);
      if (path.some(p => board.map[p] === 'O')) audio.play('well');
      else if (path.some(p => '^>v<'.includes(board.map[p]!))) audio.play('wind');
    }
  }, [audio, board, book, moves, reject, state, store, tell]);

  function push(move: number) {
    if (solved) return;
    if (board.relay && flight) { reject('Let the moth land to pass the turn.'); return; }
    if (!flight) launch(move);
    else if (queued.current.length < 2) {
      queued.current.push(move);
      tell(`Next flight · ${names[move >> 2]} ${directions[move % 4]}`);
    } else reject('Two flights queued. Let them land first.');
  }

  const arrive = useCallback((action: Flight) => {
    setFlight(undefined);
    const { who, before } = action;
    const cell = state.moths[who]!;
    if (!action.reverse) {
      if (book.sound) {
        if (board.phases) audio.play('shutter');
        if (before.broken !== state.broken) audio.play('break');
        audio.play(solved ? chapterEnd ? 'moon' : 'finish' : (state.lit & ~before.lit) ? 'light' : 'land', who, chapter);
      }
      const flower = board.flowers.indexOf(cell);
      if (solved) queued.current = [];
      else if ((before.lit & ~state.lit) !== 0) tell('The ring went dark when you left it.');
      else if (before.lit !== state.lit && 'xyz'.includes(board.map[cell]!)) tell('Ring lit. Stay here to keep it bright.');
      else if (before.lit !== state.lit && board.relay) tell('Flower lit. Pass to the other moth.');
      else if (before.lit !== state.lit) tell(`${names[who]} lit a flower. It stays bright when you leave.`);
      else if (flower !== -1 && !(state.lit & (1 << flower))) {
        tell(board.ordered && nextFlower(state) !== flower ? `Light flower ${nextFlower(state)+1} first.` :
          `That flower needs ${names[owner(board.map[cell]!)]}.`);
      } else if (before.broken !== state.broken) tell('Shell broken. Undo to bring it back.');
      else if (action.trail.some(p => board.flowers.includes(p) && !(state.lit & (1 << board.flowers.indexOf(p))))) {
        tell('You flew past. Stop on the flower to light it.');
      } else tell();
    }
    const next = queued.current.shift();
    if (next !== undefined) launch(next);
  }, [audio, board, book.sound, chapter, chapterEnd, launch, solved, state, tell]);

  function undo() {
    if (!moves.length) { reject('No flights to undo.'); return; }
    queued.current = [];
    const move = parseInt(moves.at(-1)!, 12);
    const who = move >> 2;
    const before = states.at(-2)!;
    const trail = [before.moths[who]!];
    fly(board, before, move, trail);
    store({ ...book, moves: moves.slice(0,-1) });
    setSelected(who);
    setFlight({ who, trail: trail.reverse(), before: state, reverse: true });
    tell('Flight undone.');
    if (book.sound) audio.play('undo', who);
  }

  function change(data: Logbook, erase = false) {
    queued.current = [];
    setPanel(undefined);
    setFlight(undefined);
    setSelected(currentMoth(data));
    tell();
    store(data, erase);
    if (book.sound && (data.index !== book.index || panel)) audio.play('open');
  }

  function restart() {
    change({ ...book, moves: '' });
    if (book.sound) audio.play('reset');
    tell('Garden restored.');
  }

  function help() {
    const answer = route(board, state);
    if (typeof answer === 'string') {
      reject(answer === 'limit' ? 'Long search. Undo a few flights or restart to get a hint.' : 'No route from here. Undo or restart this garden.');
      return;
    }
    const move = answer.steps[0]!;
    setSelected(move >> 2);
    if (book.sound) audio.play('choose', move >> 2);
    tell(`Hint · Fly ${names[move >> 2]} ${directions[move % 4]}.`);
    setHint(move);
  }

  function open(name: typeof panel) {
    queued.current = [];
    setPanel(name);
    if (book.sound) audio.play('open');
  }

  async function expand() {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (expanded) { setExpanded(false); return; }
    setExpanded(true);
    try { await root.current?.requestFullscreen?.(); }
    catch { /* The fixed, scrollable view remains available. */ }
  }

  useEffect(() => {
    const onFull = () => setExpanded(document.fullscreenElement === root.current);
    const onHidden = () => {
      if (document.hidden) {
        audio.hush();
        queued.current = [];
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      document.removeEventListener('fullscreenchange', onFull);
      audio.dispose();
    };
  }, [audio]);

  useLayoutEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (panel || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
      if (e.key === 'Escape' && !document.fullscreenElement && expanded) { setExpanded(false); return; }
      const key = e.key.toLowerCase();
      const dir = keys.indexOf(key);
      if (dir === -1 && !['1','2','3','z'].includes(key)) return;
      if (document.activeElement?.closest('.pg-about, .pg-topbar')) return;
      if (book.sound) audio.enable();
      e.preventDefault();
      if (e.repeat) return;
      if (key === 'z') undo();
      else if (!solved && dir >= 0) push(4*selected + dir%4);
      else if (!solved && Number(key) <= board.starts.length) select(Number(key)-1);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });

  return <div ref={root} className={`${css['game']} ${expanded ? css['expanded'] : ''}`}
    style={{ '--tint': story.tint } as CSSProperties}
    onPointerDownCapture={() => { if (book.sound) audio.enable(); }}
    onKeyDownCapture={() => { if (book.sound) audio.enable(); }}>
    <div className={css['landscape']}><Scene sky={story.sky} tint={story.tint} chapter={chapter} home={finale && complete}/></div>
    <div className={css['stage']}>
      <div className={css['frame']}>
        <Garden key={index} board={board} state={state} selected={selected} flight={flight} hint={hint}
          onFly={push} onSelect={select} onArrive={arrive} feedback={reject}/>
      </div>
      <div className={css['hud']}>
        <div className={css['toolbar']}>
          <button onClick={() => open('Atlas')}><Icon name="map"/> Atlas</button>
          <button title="Field guide" aria-label="Field guide" onClick={() => open('Field guide')}><Icon name="guide"/></button>
          <button title={book.sound ? 'Mute' : 'Enable sound'} aria-label={book.sound ? 'Mute' : 'Enable sound'}
            onClick={() => {
              if (book.sound) audio.hush();
              else { audio.enable(); audio.play('choose'); }
              store({ ...book, sound: !book.sound });
            }}><Icon name={book.sound ? 'sound' : 'muted'}/></button>
          <button title={expanded ? 'Exit full view' : 'Full view'} aria-label={expanded ? 'Exit full view' : 'Full view'}
            onClick={() => { void expand(); }}><Icon name={expanded ? 'shrink' : 'grow'}/></button>
        </div>
        <header className={css['heading']}>
          <div className={css['kicker']}>Chapter {chapter+1} <span>✦</span> Garden {grove+1} of {perChapter}</div>
          <h2>{story.name}</h2>
          <div className={css['progress']} aria-hidden="true">
            {Array.from({ length: perChapter }, (_,i) => <i key={i} data-state={i === grove ? 'now' : chapter*perChapter+i < book.best.length ? 'lit' : ''}/>)}
          </div>
        </header>
        {complete ? <div className={css['outcome']} role="status">
          <div className={css['emblem']}>
            {finale ? <Hatchlings/> : <Icon name="check"/>}
            <h3>{finale ? 'The moon is home' : chapterEnd ? 'Chapter complete' : 'Garden alight'}</h3>
          </div>
          {chapterEnd && <p>{story.ending}</p>}
          <small>{finale ? `All ${total} gardens lit · ${book.best.reduce((a,b) => a+b,0)} best flights` :
            `${moves.length} flights · Best ${book.best[index]}`}</small>
          {finale ? <button className={css['primary']} onClick={() => open('Atlas')}>Revisit the gardens <Icon name="map"/></button> :
            <button className={css['primary']} onClick={() => change(visit(book,index+1))}>
              {chapterEnd ? chapters[chapter+1]!.name : 'Next garden'} <Icon name="next"/>
            </button>}
          <button className={css['link']} onClick={restart}>Play again</button>
        </div> : <>
          <div className={css['readout']}>
            <div className={css['row']}>
              <span>{lit} / {board.flowers.length} lit</span>
              <div className={css['flowers']}>{board.flowers.map((cell,i) => <svg width="32" key={cell} viewBox="-40 -40 80 80" aria-hidden="true">
                <Flower who={owner(board.map[cell]!)} lit={!!(shown.lit & (1 << i))}/>
              </svg>)}</div>
              <span>{moves.length} {moves.length === 1 ? 'flight' : 'flights'}</span>
            </div>
            <p key={message.id} className={message.text ? css['feedback'] : undefined} aria-live="polite">
              {stranded ? 'No legal flight. Undo a move or restart this garden.' : message.text || lesson(board,index)}
            </p>
          </div>
          <div className={css['controls']}>
            {board.starts.length > 1 && <div className={css['moths']}>
              {board.starts.map((_,i) => <button key={i} disabled={state.passed === i+1} onClick={() => select(i)} aria-pressed={selected === i} style={{color: colors[i]}}>
                <svg viewBox="-50 -45 100 90" width="31" aria-hidden="true"><Moth who={i}/></svg>{names[i]}
              </button>)}
            </div>}
            <div className={css['actions']}>
              <button onClick={undo} disabled={!moves.length}><Icon name="undo"/>Undo</button>
              <button onClick={restart}><Icon name="restart"/>Restart</button>
              <button onClick={help} disabled={!!flight}><Icon name="hint"/>Hint</button>
            </div>
          </div>
          <div className={css['footer']}>{grove === 0 ? story.discovery : 'Arrows to fly · Z to undo'}</div>
        </>}
        {warning && <p className={css['warning']} role="alert">{warning}</p>}
      </div>
    </div>
    {panel && <Modal title={panel} close={() => open(undefined)}>
      {panel === 'Atlas' ? <Atlas book={book} go={id => change(visit(book,id))} erase={() => change(blank(),true)}/> : <Guide board={board} story={story.discovery}/>}
    </Modal>}
  </div>;
}
