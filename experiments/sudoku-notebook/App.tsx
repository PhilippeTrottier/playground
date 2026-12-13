import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './art.tsx';
import { Board } from './Board.tsx';
import { applyPin, clock, conflicts, newInk, obstruction, record, travel, visibleNotes, write } from './core.ts';
import type { Cue, Obstruction, Reaction, Session } from './core.ts';
import { bit, col, digits, levels, row, units } from './puzzle.ts';
import { useNotebook } from './useNotebook.ts';
import styles from './styles.module.css';

function Dialog({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="page-title" className={styles['dialog']}
    onCancel={event => { event.preventDefault(); close(); }}>{children}</dialog>;
}

const finishedMessage = 'This page is finished. Choose New page to play.';
const instructions = 'Use 1–9 once per row, column and 3×3 box.';
const choosePin = 'Choose a digit on the keypad or grid to pin.';
type Notice = { text: string; id: number; warn: boolean; issue?: Obstruction };
const pinInstructions = (digit: number, pencil: boolean) =>
  pencil ? `Tap squares to add or remove note ${digit}.` : `Tap empty squares to write ${digit} in ink.`;
const difficulty = {
  Gentle: 'Find singles in squares and lines.',
  Steady: 'Trace hidden singles or locked candidates.',
  Intricate: 'Spot pairs and eliminate possibilities.',
};

export function App() {
  const { session, setSession, panel, setPanel, seconds, muted, toggleSound, pencil, setPencil,
    problem, warning, generationError, play, replacePage, fresh, cancel } = useNotebook();
  const root = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(session.current.cell);
  const [pin, setPin] = useState<number | 'choose' | null>(null);
  const [notice, setNotice] = useState<Notice>({ text: instructions, id: 0, warn: false });
  const [celebration, setCelebration] = useState<number[]>([]);
  const { page, current, past, future, bookmark } = session;
  const errors = conflicts(current.values);
  const filled = current.values.filter(Boolean).length;
  const won = filled === 81 && !errors.length;
  const changes = newInk(current.values, bookmark);
  const pinned = !won && typeof pin === 'number' ? pin : null;
  const marks = visibleNotes(current, selected);
  const status = notice.warn ? notice.text : won ? 'Every row, column and box checks out.'
    : errors.length && pin === null ? 'Duplicate digits are underlined.' : notice.text;
  const keyAction = pin !== null ? 'Pin' : pencil ? 'Note' : 'Enter';

  function respond(cue: Cue, feedback: string | Obstruction, flash: number[] = []) {
    play(cue);
    const detail = typeof feedback === 'string' ? { text: feedback } : { text: feedback.message, issue: feedback };
    setNotice(n => ({ id: n.id + 1, warn: cue === 'blocked', ...detail }));
    setCelebration(flash);
  }

  function focusCell(i: number) {
    root.current?.querySelector<HTMLButtonElement>(`[data-cell="${i}"]`)?.focus();
  }

  function select(i: number, navigating = false) {
    setSelected(i);
    if (navigating) {
      focusCell(i);
      if (notice.issue) return play('select');
    }
    if (pinned) {
      if (navigating) return respond('select', `Press Space to ${pencil ? 'toggle note' : 'write'} ${pinned}.`);
      return edit(i, applyPin(session, i, pinned, pencil));
    }
    if (!won && pin === 'choose') {
      const digit = current.values[i];
      if (digit && !navigating) return pinDigit(digit);
      return respond(navigating ? 'select' : 'blocked', choosePin);
    }
    respond('select', page.clues[i] ? 'Printed clue. Matching digits are shaded.' :
      pencil ? 'Pencil on. Choose digits to toggle notes.' :
      current.values[i] ? 'Enter a replacement or erase this digit.' : 'Choose a digit or turn on Pencil.');
  }

  function enter(n: number) {
    if (won) return respond('blocked', finishedMessage);
    if (n && pin !== null) return pinDigit(n);
    edit(selected, write(session, selected, n, pencil));
  }

  function edit(cell: number, result: Reaction) {
    const values = result.session.current.values;
    setSession(result.session);
    const finished = units.filter(unit => unit.includes(cell) &&
      unit.some(i => !current.values[i]) && new Set(unit.map(i => values[i])).size === 9 && unit.every(i => values[i]));
    if (result.cue === 'win') return respond('win', result.message, finished.flat());
    if (result.cue === 'ink' && finished.length) {
      const labels = finished.map(unit => ['Row', 'Column', 'Box'][Math.floor(units.indexOf(unit) / 9)]!);
      respond('unit', labels.join(' + ') + ' filled.', finished.flat());
    } else respond(result.cue, result.message);
  }

  function move(next: Session, target: number, text: string) {
    if (won) return respond('blocked', finishedMessage);
    if (next === session) return respond('blocked', 'No more edits in that direction.');
    setSession(next);
    setSelected(target);
    if (document.activeElement?.hasAttribute('data-cell')) focusCell(target);
    respond('undo', text);
  }

  function history(forward: boolean) {
    const next = travel(session, forward);
    move(next, forward ? next.current.cell : current.cell, forward ? 'Edit redone.' : 'Edit undone.');
  }

  function tool() {
    if (won) return respond('blocked', finishedMessage);
    setPencil(!pencil);
    if (pinned) return respond('pencil', pinInstructions(pinned, !pencil));
    if (pin === 'choose') return respond('pencil', choosePin);
    respond('pencil', pencil ? 'Ink on. Digits fill the square.' : 'Pencil on. Choose digits to toggle notes.');
  }

  function pinDigit(n: number) {
    setPin(n);
    respond('pin', pinInstructions(n, pencil));
  }

  function togglePin() {
    if (won) return respond('blocked', finishedMessage);
    if (pin !== null) {
      setPin(null);
      return respond('unpin', 'Unpinned. Choose a square, then a digit.');
    }
    const digit = current.values[selected];
    if (digit) return pinDigit(digit);
    setPin('choose');
    respond('select', choosePin);
  }

  function check() {
    if (errors.length) return respond('blocked', 'Remove the underlined duplicates first.');
    setSession({ ...session, checks: session.checks + 1 });
    const issue = obstruction(current.values);
    if (issue) return respond('blocked', issue);
    respond('check', 'No local conflicts. Entries may still be wrong.');
  }

  function ready(cell: number) {
    setPin(null);
    setSelected(cell);
    setCelebration([]);
    setNotice(n => ({ text: instructions, id: n.id + 1, warn: false }));
  }

  function pause() {
    if (won) return;
    setPanel('pause');
    play('select');
  }

  function expand() {
    play('select');
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => setExpanded(false));
    } else if (expanded) setExpanded(false);
    else {
      setExpanded(true);
      if (document.fullscreenEnabled) void root.current?.requestFullscreen().catch(() => undefined);
    }
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (panel || event.altKey || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof Element && target !== document.body && !root.current?.contains(target)) return;
    const k = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && k === 'z') history(event.shiftKey);
    else if (modifier && k === 'y') history(true);
    else if (modifier) return;
    else if (pinned && event.repeat && k === 'enter' && target instanceof Element && target.hasAttribute('data-cell')) {
      event.preventDefault();
      return;
    }
    else if (k === 'escape' && expanded) expand();
    else if (k === 'escape') pause();
    else if (k === 'p' && !event.repeat) tool();
    else if (k === 'k' && !event.repeat) {
      focusCell(selected);
      togglePin();
    } else if (k === 'backspace' || k === 'delete') enter(0);
    else if (/^[0-9]$/.test(k)) {
      if (pin !== null && !won) focusCell(selected);
      if (!event.repeat) enter(Number(k));
    } else {
      const dx = Number(k === 'arrowright') - Number(k === 'arrowleft');
      const dy = Number(k === 'arrowdown') - Number(k === 'arrowup');
      if (!dx && !dy) return;
      select(((row(selected) + dy + 9) % 9) * 9 + (col(selected) + dx + 9) % 9, true);
    }
    event.preventDefault();
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e);
    const changed = () => setExpanded(document.fullscreenElement === root.current);
    document.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', changed);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', changed);
    };
  }, []);

  return <div ref={root} className={styles['pond'] + (expanded ? ' ' + styles['expanded'] : '')}>
    <div aria-hidden="true" className={styles['artwork']} />
    <div className={styles['book']}>
      <header className={styles['top']}>
        <strong>{page.level}</strong>
        <span className={styles['time']}><Icon name="clock" />{clock(seconds)}</span>
        {!won && <button aria-label="Pause and bookmarks" title="Pause and bookmarks" onClick={pause}><Icon name="pause" /></button>}
        <button aria-label={muted ? 'Turn sound on' : 'Mute sound'} title={muted ? 'Sound on' : 'Mute sound'}
          onClick={toggleSound}><Icon name={muted ? 'mute' : 'sound'} /></button>
        <button aria-label={expanded ? 'Exit expanded view' : 'Expand view'} title={expanded ? 'Exit expanded view' : 'Expand view'}
          onClick={expand}><Icon name={expanded ? 'shrink' : 'expand'} /></button>
      </header>
      <div className={styles['paper']}>
        <Board frame={current} selected={selected} select={select} errors={errors} pinned={pinned}
          clues={page.clues} celebration={celebration} issue={notice.issue} changes={won ? [] : changes} />
      </div>
      <div className={styles['progress']}>
        <span>{filled} / 81 filled</span>
        <progress max="81" value={filled} aria-label="Squares filled" />
        {!won && <button className={bookmark ? styles['saved'] : ''} onClick={pause}
          aria-label={bookmark ? 'Manage saved bookmark' : 'Bookmark'} title="Manage bookmark">
          <Icon name="bookmark" />{bookmark ? 'Saved' : 'Bookmark'}
        </button>}
      </div>
      <div className={styles['message']} role="status">
        <span key={notice.id} className={notice.warn || errors.length ? styles['warning'] : styles['info']}>{status}</span>
      </div>
      {won ? <section className={styles['result']} aria-live="polite">
        <div aria-hidden="true" className={styles['seal']}><Icon name="check" /></div>
        <div>
          <h2>Page complete</h2>
          <p>{81 - page.clues.filter(Boolean).length} squares solved · {session.checks === 0 ? 'No checks used' :
            session.checks === 1 ? '1 check' : session.checks + ' checks'}</p>
        </div>
      </section> : <>
        <div className={styles['keys']} role="group" aria-label={pin !== null ? 'Pin a digit' : pencil ? 'Pencil notes' : 'Enter a digit'}>
          {digits.map(n => {
            const left = 9 - current.values.filter(v => v === n).length;
            const pressed = pin !== null ? pinned === n : pencil ? Boolean(marks & bit(n)) : undefined;
            return <button key={n} aria-pressed={pressed} aria-label={`${keyAction} ${n}, ${Math.max(0, left)} left`}
              className={pinned === n ? styles['pinned'] : left <= 0 ? styles['used'] : ''} onClick={() => enter(n)}>
              {pinned === n && <Icon name="pin" />}
              {n}<small aria-hidden="true">{left > 0 ? left : left === 0 ? '✓' : '!'}</small>
            </button>;
          })}
        </div>
        <div className={styles['tools']}>
          <button aria-keyshortcuts="P" aria-pressed={pencil} onClick={tool}><Icon name="pencil" />Pencil</button>
          <button aria-keyshortcuts="K" aria-pressed={pin !== null} onClick={togglePin}
            title={pin === null ? 'Pin a digit for repeated entry (K)' : 'Unpin digit (K)'}>
            <Icon name="pin" />{pin === null ? 'Pin' : 'Unpin'}
          </button>
          <button aria-keyshortcuts="Backspace Delete 0" onClick={() => enter(0)}><Icon name="erase" />Erase</button>
          <button aria-keyshortcuts="Control+Z Meta+Z" aria-disabled={!past.length} onClick={() => history(false)}><Icon name="undo" />Undo</button>
          <button aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" aria-disabled={!future.length} onClick={() => history(true)}><Icon name="redo" />Redo</button>
        </div>
      </>}
      <div className={styles['actions']}>
        {!won && <button onClick={check} title="Check for duplicates and blocked spaces"><Icon name="check" />Check</button>}
        <button className={styles['primary']} onClick={() => { play('select'); setPanel('new'); }}><Icon name="plus" />New page</button>
      </div>
      <span role="alert" ref={warning} className={styles['problem']}>{problem}</span>
    </div>
    {panel && <Dialog key={panel} close={cancel}>
      {panel === 'pause' && <>
        <h2 id="page-title">Paused</h2>
        <p>{page.level} · {clock(seconds)} · {filled} of 81 filled</p>
        {bookmark && <p>Bookmark at {bookmark.values.filter(Boolean).length} filled squares.
          {' '}{changes.length} {changes.length === 1 ? 'new or replaced digit' : 'new or replaced digits'} in purple.</p>}
        <button className={styles['primary']} onClick={() => { play('select'); cancel(); }}>Resume</button>
        <button onClick={() => {
          setSession({ ...session, bookmark: { ...current, cell: selected } });
          respond('check', 'Bookmark saved. New ink will be purple.');
          cancel();
        }}><Icon name="bookmark" />{bookmark ? 'Replace bookmark' : 'Set bookmark'}</button>
        {bookmark && <button onClick={() => {
          setPin(null);
          move(record(session, bookmark), bookmark.cell, 'Bookmark restored. Undo to go back.');
          cancel();
        }}>Return to bookmark</button>}
        <button onClick={() => setPanel('restart')}>Restart this page</button>
        <p>Use 1–9 once per row, column and box. Small key counts show how many of each digit remain. Check looks for repeats and blocked spaces only.</p>
      </>}
      {panel === 'restart' && <>
        <h2 id="page-title">Start over?</h2>
        <p>Clear entries, notes, bookmark and clock. Keep this same puzzle.</p>
        <button className={styles['primary']} onClick={() => replacePage(page, ready)}>Restart page</button>
        <button onClick={cancel}>Cancel</button>
      </>}
      {panel === 'new' && <>
        <h2 id="page-title">Choose a page</h2>
        <p>{won ? 'Each new puzzle has one solution.' : 'Choosing a level replaces this puzzle, its notes and bookmark.'}</p>
        {generationError && <p role="alert">Couldn’t prepare a page. Try again or keep your puzzle.</p>}
        {levels.map(level => <button key={level} className={styles['level']} onClick={() => fresh(level, ready)}>
          <strong>{level}</strong><span>{difficulty[level]}</span>
        </button>)}
        <button onClick={cancel}>Cancel</button>
      </>}
      {panel === 'busy' && <>
        <h2 id="page-title">Preparing a page…</h2>
        <button onClick={cancel}>Cancel</button>
      </>}
    </Dialog>}
  </div>;
}
