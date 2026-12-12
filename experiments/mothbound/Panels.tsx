import { useEffect, useRef, useState, type ReactNode } from 'react';
import { colors } from './core.ts';
import { Moth, Flower, Feature } from './Art.tsx';
import { chapters, chapterOf, perChapter, total } from './journey.ts';
import { currents, names, type Board } from './core.ts';
import type { Logbook } from './save.ts';
import css from './styles.module.css';

const icons = {
  map: 'M3 5 9 3 15 5 21 3V19L15 21 9 19 3 21ZM9 3V19M15 5V21',
  guide: 'M9 9A3 3 0 1 1 13 11.8Q12 12 12 14M12 17V17.2M22 12A10 10 0 1 1 2 12 10 10 0 1 1 22 12Z',
  muted: 'M3 9H7L12 5V19L7 15H3ZM16 9 22 15M16 15 22 9',
  sound: 'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q24 12 19 18',
  grow: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  shrink: 'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  undo: 'M9 4 3 10 9 16M3 10H14Q21 10 21 20',
  restart: 'M4 4V10H10M4 10A8.5 8.5 0 1 1 5 17',
  hint: 'M9 17C9 13 5 13 5 9A7 7 0 0 1 19 9C19 13 15 13 15 17ZM10 21H14',
  close: 'M5 5 19 19M19 5 5 19',
  next: 'M3 12H21M14 5 21 12 14 19',
  check: 'M4 13 10 19 21 6',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>
  </svg>;
}

export function Modal({ children, close, title }: { children: ReactNode; close: () => void; title: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className={css['dialog']} ref={ref} onCancel={close} aria-label={title}>
    <div className={css['row']}><h2>{title}</h2><button aria-label="Close" onClick={close}><Icon name="close"/></button></div>
    {children}
  </dialog>;
}

export function Atlas({ book, go, erase }: { book: Logbook; go: (index: number) => void; erase: () => void }) {
  const [page, setPage] = useState(chapterOf(book.index));
  const [confirm, setConfirm] = useState(false);
  const chapter = chapters[page]!;
  return <>
    <div className={css['row']}>
      <button aria-label="Previous chapter" disabled={!page} onClick={() => setPage(page - 1)}>←</button>
      <strong>{page+1} · {chapter.name}</strong>
      <button aria-label="Next chapter" disabled={page === chapters.length-1} onClick={() => setPage(page + 1)}>→</button>
    </div>
    <p>{page*perChapter > book.best.length ? 'Finish the previous chapter to open this path.' : chapter.discovery}</p>
    <div className={css['index']}>
      {Array.from({ length: perChapter }, (_,i) => {
        const id = page * perChapter + i;
        return <button key={id} disabled={id > book.best.length} aria-current={id === book.index ? 'step' : undefined}
          aria-label={`Garden ${i+1}${book.best[id] ? ', best ' + book.best[id] + ' flights' : ''}`} onClick={() => go(id)}>
          {i+1}{book.best[id] && <small>✓ {book.best[id]}</small>}
        </button>;
      })}
    </div>
    <p>{book.best.length} of {total} lit · ✓ best flight count</p>
    {book.best.length < total && <button className={css['primary']} onClick={() => go(book.best.length)}>Continue journey <Icon name="next"/></button>}
    {confirm ? <div><p>Erase every checkpoint and best flight count on this device?</p>
      <div className={css['row']}><button onClick={() => setConfirm(false)}>Keep journey</button><button onClick={erase}>Erase all</button></div></div> :
      <button className={css['link']} onClick={() => setConfirm(true)}>Erase journey…</button>}
  </>;
}

export function Guide({ board, story }: { board: Board; story: string }) {
  return <>
    <p><em>{story}</em></p>
    <p>Land on every matching flower. Passing over one leaves it dark. Ordinary flowers stay lit after you leave.</p>
    <ul className={css['rules']}>
      {board.starts.map((_, i) => <li key={i}>
        <svg viewBox="-50 -50 100 100" width="42"><Moth who={i}/></svg>
        <span style={{color: colors[i]}}>{i+1} · {names[i]}</span>
        <svg viewBox="-50 -50 100 100" width="42"><Flower who={i} lit={false}/></svg>
      </li>)}
    </ul>
    <p>Drag a moth or select it and tap along its row or column. Stones, edges and other moths stop a flight. The small arrows show available directions.</p>
    {board.relay && <p>After each landing it is the other moth’s turn. Either moth can start. The highlighted moth is ready to fly.</p>}
    {/[xyz]/.test(board.map) && <p>Ringed flowers need a moth resting on them. Light all the flowers at the same time.</p>}
    {board.ordered && <p>Light numbered flowers in order. Leave and land again if you arrive early.</p>}
    <ul className={css['rules']}>
      {([
        ['O', 'Wells come in pairs. Exit the other well flying in the same direction.'],
        ['+', 'Striped shutters block flight. Dashed ones are open. They swap on every flight. A moth on a closed shutter can leave.'],
        ['^', 'Wind redirects a flight along the arrow.'],
        ['*', 'A shell stops a flight and breaks. Start at least one space away.'],
      ] as const).map(([tile, rule]) => (tile === '^' ? [...board.map].some(c => currents.includes(c)) : board.map.includes(tile)) &&
        <li key={tile}><svg width="48" viewBox="-50 -50 100 100"><Feature tile={tile} phase={0} broken={false}/></svg>{rule}</li>)}
    </ul>
    {/[<>^vO]/.test(board.map) && <p>Wells and wind need a clear landing. A blocked crossing keeps you on the near side.</p>}
    <p>Use arrow keys or WASD to fly, 1–3 to select and Z to undo. If stranded, undo or restart. Hint suggests a single flight.</p>
    <p>The atlas keeps your best totals and unfinished garden on this device.</p>
  </>;
}
