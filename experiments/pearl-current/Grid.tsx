import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { cascade, face, rare, squares, x, y } from './board.ts';
import { current, type Dive } from './core.ts';
import css from './styles.module.css';

type GridProps = {
  dive: Dive;
  path: number[];
  swap: boolean;
  choose: (i: number, drag: boolean) => void;
  cancel: () => void;
  submit: () => void;
  back: () => void;
};

function animate(grid: HTMLDivElement, before: Dive, after: Dive) {
  const move = after.log.at(-1);
  if (!move || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const switching = move.kind === 'next' && before.reef === after.reef && before.route.deep !== after.route.deep;
  if (!switching && after.log.length !== before.log.length + 1) return;
  const animations: Animation[] = [];
  const width = grid.getBoundingClientRect().width / 5;
  const travel = (node: Element, dx: number, dy: number, enter: boolean, duration: number) => {
    animations.push(node.animate([
      { transform: 'translate(' + dx * width + 'px,' + dy * width + 'px)', opacity: enter ? 0 : 1 },
      { transform: 'translate(0,0)', opacity: 1 },
    ], { duration, easing: 'cubic-bezier(.2,.7,.28,1.1)' }));
  };
  if (switching) {
    // Keep every hit target still during a rapid switch and first trace.
    grid.querySelectorAll('[data-face]').forEach((node, i) => {
      travel(node, 0, after.route.deep ? .2 : -.2, true, 165 + x(i) * 16);
    });
  } else if (move.kind === 'word' || move.kind === 'stir' || move.kind === 'swap') {
    const dir = current(before);
    const sources = move.kind === 'swap'
      ? squares.map(i => i === move.a ? move.b : i === move.b ? move.a : i)
      : cascade(move.kind === 'stir' ? squares : move.path, dir);
    grid.querySelectorAll('[data-face]').forEach((node, i) => {
      const from = sources[i]!;
      if (from < 0) {
        const distance = sources.filter((source, j) => source < 0 && (dir % 2 ? y(i) === y(j) : x(i) === x(j))).length;
        travel(node, [0, 1, 0, -1][dir]! * distance, [-1, 0, 1, 0][dir]! * distance, true, 350);
      } else if (from !== i) travel(node, x(from) - x(i), y(from) - y(i), false, 315);
    });
    const star = grid.querySelector('[data-star]');
    if (star) travel(star, x(before.star) - x(after.star), y(before.star) - y(after.star), false, 360);
    if (move.kind === 'word') {
      for (const i of move.path) {
        if (!before.pearls.includes(i)) continue;
        const bubble = grid.querySelectorAll('[data-burst]')[i]!;
        animations.push(bubble.animate([
          { transform: 'translateY(0) scale(1)', opacity: 1 },
          { transform: 'translateY(-35%) scale(1.7)', opacity: 1, offset: 0.42 },
          { transform: 'translateY(-170%) scale(.8)', opacity: 0 },
        ], { duration: 520 }));
      }
    }
  }
  return () => animations.forEach(animation => animation.cancel());
}

export function Grid({ dive, path, swap, choose, cancel, submit, back }: GridProps) {
  const grid = useRef<HTMLDivElement>(null);
  const last = useRef(dive);
  const pointer = useRef<{ id: number; tile: number } | null>(null);
  const [cursor, setCursor] = useState(0);

  function settle() {
    for (const animation of grid.current?.getAnimations({ subtree: true }) ?? []) {
      if (animation instanceof Animation && !(animation instanceof CSSTransition)) animation.finish();
    }
  }

  useLayoutEffect(() => {
    const before = last.current;
    last.current = dive;
    pointer.current = null;
    if (grid.current && before !== dive) return animate(grid.current, before, dive);
  }, [dive]);

  function press(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0 || !e.isPrimary) return;
    settle();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { id: e.pointerId, tile: i };
    setCursor(i);
    choose(i, false);
  }

  function trace(e: PointerEvent) {
    const held = pointer.current;
    if (swap || !grid.current || !held || held.id !== e.pointerId) return;
    const rect = grid.current.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width * 5;
    const v = (e.clientY - rect.top) / rect.height * 5;
    if (u < 0 || u >= 5 || v < 0 || v >= 5 || Math.hypot(u % 1 - .5, v % 1 - .5) > .46) return;
    const i = Math.floor(v) * 5 + Math.floor(u);
    if (i === held.tile) return;
    held.tile = i;
    setCursor(i);
    choose(i, true);
  }

  function keyboard(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 };
    const offset = offsets[e.key];
    if (e.key === ' ') settle();
    if (offset) {
      const to = i + offset;
      if (squares.includes(to) && Math.abs(x(to) - x(i)) <= 1) {
        setCursor(to);
        grid.current?.querySelectorAll('button')[to]?.focus();
      }
    } else if (e.key === 'Enter') submit();
    else if (e.key === 'Backspace') back();
    else if (e.key === 'Escape') cancel();
    else return;
    e.preventDefault();
  }

  return <div className={css['frame']}>
    <div className={css['grid']} ref={grid} role="group" aria-label="Letter reef. Arrows move, Space selects, Enter plays, Backspace undoes."
      onPointerMove={trace} onPointerUp={() => { pointer.current = null; }}
      onPointerCancel={() => { pointer.current = null; cancel(); }}>
      {squares.map(i => {
        const a = dive.letters.charAt(i);
        const count = dive.pearls.filter(p => p === i).length;
        const label = [face(a).toUpperCase(), 'row ' + (y(i) + 1), 'column ' + (x(i) + 1),
          count && count + (count > 1 ? ' pearls' : ' pearl'), i === dive.star && 'star start', rare.includes(a) && 'rare'].filter(Boolean).join(', ');
        return <button key={i} type="button" aria-pressed={path.includes(i)} tabIndex={cursor === i ? 0 : -1}
          aria-label={label} onPointerDown={e => press(e, i)} onKeyDown={e => keyboard(e, i)}
          onClick={e => { if (e.detail === 0) choose(i, false); }}>
          <span data-face="" className={css['face']}>{face(a).toUpperCase()}{rare.includes(a) && <small>+2</small>}</span>
          {count > 0 && <span className={css['pearls']}><i />{count === 2 && <i />}</span>}
          <span data-burst="" className={css['burst']}><i /></span>
          {i === dive.star && <span data-star="" className={css['star']}>★</span>}
          {path.includes(i) && <span className={css['order']}>{path.indexOf(i) + 1}</span>}
        </button>;
      })}
      <svg viewBox="0 0 500 500" aria-hidden="true" className={css['link']}>
        {path.slice(1).map((i, j) => {
          const from = path[j]!;
          const dx = x(i) - x(from), dy = y(i) - y(from);
          return <line key={i} x1={x(from) * 100 + 50 + dx * 31} y1={y(from) * 100 + 50 + dy * 31}
            x2={x(i) * 100 + 50 - dx * 31} y2={y(i) * 100 + 50 - dy * 31} />;
        })}
      </svg>
    </div>
  </div>;
}
