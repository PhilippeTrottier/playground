import { useEffect, useMemo, useRef, useState } from 'react';
import { Cat, Icon, Street } from './Art.tsx';
import { Board } from './Board.tsx';
import type { Notice, Tool } from './Board.tsx';
import { change, describe, inspect } from './core.ts';
import type { Quilt } from './core.ts';
import { atSeam, boardAt, chapterAt, perChapter, stitch, total } from './journey.ts';
import { Panels } from './Panels.tsx';
import type { Panel } from './Panels.tsx';
import { blank, disabled, load, record, save, visit } from './save.ts';
import type { Book } from './save.ts';
import { deduce, solve } from './solve.ts';
import { makeAudio } from './sound.ts';
import type { Cue } from './sound.ts';
import styles from './styles.module.css';

function instruction(board: Quilt) {
  const notes: string[] = [];
  if (board.clues.includes('#')) notes.push('Buttons block squares.');
  if (/[0-4]/.test(board.clues)) notes.push('Bells count all neighbours.');
  if (/[A-E]/.test(board.clues)) notes.push('Diamonds count diagonals.');
  if (/[a-c]/.test(board.clues)) notes.push('One cat per letter pair.');
  return notes.join(' ');
}

function hint(board: Quilt, state: string): Notice {
  const answer = solve(board);
  const mistake = board.cells.find(i => state[i] === 'o' && answer.state[i] !== 'o' ||
    state[i] === 'x' && answer.state[i] === 'o');
  if (mistake !== undefined) return { bad: true, targets: [mistake],
    text: 'This mark prevents a solution. Lift the highlighted ' + (state[mistake] === 'x' ? 'cross.' : 'cat.') };
  const next = deduce(board, state, true);
  if (typeof next === 'string') {
    const i = board.cells.find(i => answer.state[i] === 'o' && state[i] !== 'o')!;
    return { text: 'All clues together force a cat here.', targets: [i], mark: 'o' };
  }
  return { text: next.why, targets: next.targets, mark: next.mark, focus: next.group.cells };
}

export function App() {
  const [{ book, warning }, setSession] = useState(() => load());
  const { index, state } = book;
  const board = useMemo(() => boardAt(index), [index]);
  const analysis = useMemo(() => inspect(board, state), [board, state]);
  const area = chapterAt(index);
  const [tool, choose] = useState<Tool>('o');
  const [notice, say] = useState<Notice>({ text: '' });
  const [panel, show] = useState<Panel | null>(null);
  const [past, setPast] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);
  const [wide, setWide] = useState(false);
  const [native, setNative] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [sound] = useState(makeAudio);
  const expanded = native || wide;
  const final = index === total - 1;
  const extra = instruction(board);
  const count = board.count;
  const patch = board.groups[board.size * 2]!.need;
  const goal = board.size * count;
  const { cats, won, problem } = analysis;

  useEffect(() => {
    const fullscreen = () => setNative(document.fullscreenElement === root.current);
    const hide = () => { if (document.hidden) sound.stop(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && !panel) setWide(false); };
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('visibilitychange', hide);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('visibilitychange', hide);
      document.removeEventListener('keydown', escape);
    };
  }, [panel, sound]);
  useEffect(() => () => sound.dispose(), [sound]);

  function play(cue: Cue) { if (book.sound) sound.play(cue); }
  function store(next: Book, erase = false) {
    setSession({ book: next, warning: save(next, erase) ? '' : disabled });
  }
  function expand() {
    play('open');
    if (native) void document.exitFullscreen().catch(() => undefined);
    else if (wide) setWide(false);
    else if (root.current?.requestFullscreen) void root.current.requestFullscreen().catch(() => setWide(true));
    else setWide(true);
  }
  function open(next: Panel) { play('open'); show(next); }
  function resetUI() {
    setPast([]); setFuture([]); say({ text: '' }); choose('o'); show(null);
  }
  function go(i: number) {
    play('open');
    store(visit(book, i));
    resetUI();
  }
  function commit(next: string, cue: Cue, more = false) {
    if (!more) setPast([...past.slice(-149), state]);
    setFuture([]);
    say({ text: '' });
    const check = inspect(board, next);
    play(check.won ? atSeam(index) ? 'chapter' : 'win' : check.problem && !problem ? 'reject' : cue);
    store(record(book, next));
  }
  function history(back: boolean, cancel = false) {
    const stack = back ? past : future;
    if (!stack.length || won) return;
    setPast(back ? past.slice(0, -1) : [...past, state]);
    setFuture(back ? [...future, state] : future.slice(0, -1));
    say({ text: cancel ? 'Stroke cancelled.' : '' });
    play(back ? 'undo' : 'redo');
    store(record(book, stack.at(-1)!));
  }
  function act(i: number, mode: Tool | '.') {
    if (won) return;
    const current = state[i]!;
    const blocked = analysis.block.get(i);
    const mark = current === mode ? '.' : mode;
    if (current === '#') {
      const group = board.groups.find(g => g.anchor === i);
      say({ text: describe(board, i), focus: group?.cells ?? [], targets: [i] });
      play(group ? 'hint' : 'reject');
      return;
    }
    if (current === '.' && (blocked || mark === '.')) {
      say({ text: blocked ?? 'This square is already empty.', bad: true, targets: [i] });
      play('reject');
      return;
    }
    if (current === 'o' && mark === 'x' || current === 'x' && mark === 'o') {
      commit(change(state, [i], '.'), current === 'o' ? 'lift' : 'erase');
      return;
    }
    commit(change(state, [i], mark), mark === 'o' ? 'cat' : mark === 'x' ? 'cross' :
      current === 'o' ? 'lift' : 'erase');
  }
  function selectTool(mode: Tool) {
    choose(mode); play('open');
    say({ text: mode === 'x' ? 'Drag to cross out squares. Start on a cross to erase.' : 'Tap a square to place or lift a cat.' });
  }

  const tip = tool === 'x' ? 'Drag to cross out squares. Start on a cross to erase.' :
    index === 0 && !cats.length ? 'Tap a square to place a cat. Tap again to lift it.' :
      index === 0 ? 'Dots show where cats can’t sit. Tap a cat to lift it.' :
        extra || (stitch(index) === 1 ? area.story : 'Use Cross to mark a square you’ve ruled out.');
  return <div ref={root} className={styles['root']} data-wide={wide} data-expanded={expanded}
    onKeyDown={e => {
      if (panel || e.altKey || e.ctrlKey || e.metaKey || won) return;
      const key = e.key.toLowerCase();
      if (key === 'z' || key === 'y') { e.preventDefault(); history(key === 'z'); }
    }}>
    <div className={styles['layout']}>
      <div className={styles['top']}>
        <button onClick={() => open('album')}><Icon name="album"/>Album</button>
        <span title="Chapter">{Math.floor(index / perChapter) + 1} / 9</span>
        <button onClick={() => open('guide')} title="Field guide" aria-label="Field guide"><Icon name="guide"/></button>
        <button title={book.sound ? 'Mute' : 'Sound on'} aria-label={book.sound ? 'Mute' : 'Sound on'} onClick={() => {
          if (book.sound) sound.stop(); else sound.play('open');
          store({ ...book, sound: !book.sound });
        }}><Icon name={book.sound ? 'on' : 'off'}/></button>
        <button onClick={expand} aria-label={expanded ? 'Exit full view' : 'Full view'} title={expanded ? 'Exit full view' : 'Full view'}>
          <Icon name={expanded ? 'shrink' : 'expand'}/>
        </button>
      </div>
      <Board key={index} board={board} state={state} analysis={analysis} notice={notice} tool={tool}
        index={index} act={act}
        sweep={(path, mark) => commit(change(state, path, mark), mark === 'x' ? 'cross' : 'erase', true)}
        cancel={() => history(true, true)}/>
      <div className={styles['card']}>
        <Street index={index} won={won}/>
        <div className={styles['ribbon']} aria-hidden="true">
          {Array.from({ length: perChapter }, (_, n) => <i key={n} data-sewn={n < stitch(index) - (won ? 0 : 1)}/>)}
        </div>
        <div className={styles['caption']}>
          <Cat coat={area.coat} sleeping={won}/>
          <div><span>Quilt {stitch(index)} of {perChapter}</span>
            <h2>{area.title}</h2></div>
          <strong aria-label={`${cats.length} of ${goal} cats`}><Icon name="cat"/>{cats.length}/{goal}</strong>
        </div>
        <div className={styles['rules']}>
          <strong>{count} {count === 1 ? 'cat' : 'cats'} per row{patch === count ? ', column and patch.' : ' and column · 1 per patch.'}</strong>
          <span>Cats can’t touch, even diagonally.</span>
        </div>
        {!won && <div className={styles['tools']}>
          <div className={styles['modes']}>
            <button aria-pressed={tool === 'o'} onClick={() => selectTool('o')}><Icon name="cat"/> Cat</button>
            <button aria-pressed={tool === 'x'} onClick={() => selectTool('x')}><Icon name="cross"/> Cross</button>
          </div>
          <div className={styles['actions']}>
            <button aria-label="Undo" title="Undo" onClick={() => history(true)} disabled={!past.length}><Icon name="undo"/>Undo</button>
            <button aria-label="Redo" title="Redo" onClick={() => history(false)} disabled={!future.length}><Icon name="redo"/>Redo</button>
            <button aria-label="Hint" title="Hint" onClick={() => { play('hint'); say(hint(board, state)); }}><Icon name="hint"/>Hint</button>
            <button aria-label="Clear" title="Clear" onClick={() => open('restart')} disabled={state === board.start}><Icon name="reset"/>Clear</button>
          </div>
        </div>}
        <div className={styles['message']} data-won={won} role="status" data-bad={!!problem || !!notice.bad}>
          {won ? <>
            <strong>{final ? 'Winter blanket complete!' : atSeam(index) ? area.title + ' complete!' : 'All ' + goal + ' cats tucked in!'}</strong>
            {atSeam(index) && !final && <span>{area.end}</span>}
            <button className={styles['primary']} onClick={() => final ? open('ending') : go(index + 1)}>
              {final ? 'See ending' : atSeam(index) ? 'Visit ' + chapterAt(index + 1).title : 'Next quilt'}<Icon name="next"/>
            </button>
          </> : notice.text || problem || tip}
        </div>
        {warning && <div role="alert" className={styles['warning']}>{warning}</div>}
      </div>
    </div>
    {panel && <Panels key={panel} book={book} panel={panel} close={() => show(null)} go={go} open={open}
      erase={() => { play('reset'); store(blank(), true); resetUI(); }}
      restart={() => { show(null); commit(board.start, 'reset'); }}/>}
  </div>;
}
