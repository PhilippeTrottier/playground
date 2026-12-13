import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { side, squares, x, y } from './board.ts';
import { value } from './core.ts';
import css from './styles.module.css';

interface GridProps {
  letters: string;
  path: number[];
  flash: number[];
  choose: (i: number) => void;
  cancel: () => void;
  submit: () => void;
  back: () => void;
  type: (letter: string) => void;
}

export function Grid({ letters, path, flash, choose, cancel, submit, back, type }: GridProps) {
  const grid = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; tile: number; u: number; v: number; moved: boolean } | null>(null);
  const [cursor, setCursor] = useState(0);

  useLayoutEffect(() => {
    grid.current?.querySelector('button')?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (!grid.current || !flash.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pearls = grid.current.querySelectorAll('[data-burst]');
    const animations = flash.map((i, index) => pearls[i]!.animate([
      { transform: 'translateY(0) scale(.5)', opacity: 0 },
      { transform: 'translateY(-35%) scale(1.15)', opacity: 1, offset: .32 },
      { transform: 'translateY(-165%) scale(.65)', opacity: 0 },
    ], { duration: 420, delay: index * 35 }));
    return () => animations.forEach(a => a.cancel());
  }, [flash]);

  function press(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = { id: e.pointerId, tile: i, u: x(i) + .5, v: y(i) + .5, moved: false };
    setCursor(i);
    choose(i);
  }

  // Sample the segment between events so fast swipes still cross the
  // intervening tiles. Leave the corners open for diagonal strokes.
  function trace(e: PointerEvent) {
    const held = pointer.current;
    if (!grid.current || !held || held.id !== e.pointerId) return;
    const rect = grid.current.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width * side;
    const v = (e.clientY - rect.top) / rect.height * side;
    const steps = Math.min(100, Math.ceil(Math.hypot(u - held.u, v - held.v) * 5));
    for (let n = 1; n <= steps; n++) {
      const a = held.u + (u - held.u) * n / steps, b = held.v + (v - held.v) * n / steps;
      if (a < 0 || a >= side || b < 0 || b >= side || Math.hypot(a % 1 - .5, b % 1 - .5) > .42) continue;
      const i = Math.floor(b) * side + Math.floor(a);
      if (i === held.tile) continue;
      held.tile = i;
      held.moved = true;
      setCursor(i);
      choose(i);
    }
    held.u = u;
    held.v = v;
  }

  function keyboard(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -side, ArrowDown: side };
    const offset = offsets[e.key];
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (offset) {
      const to = i + offset;
      if (squares.includes(to) && Math.abs(x(to) - x(i)) <= 1) {
        setCursor(to);
        grid.current?.querySelectorAll('button')[to]?.focus();
      }
    } else if (e.key === 'Enter') submit();
    else if (e.key === 'Backspace') back();
    else if (e.key === 'Escape') cancel();
    else if (/^[a-z]$/i.test(e.key)) type(e.key.toLowerCase());
    else return;
    e.preventDefault();
  }

  return <div className={css['frame']}>
    <div className={css['grid']} ref={grid} role="group"
      aria-label="Letter reef. Type a word or move with arrows and select with Space. Enter plays, Backspace undoes."
      onPointerMove={trace} onPointerUp={e => {
        if (pointer.current?.id !== e.pointerId) return;
        trace(e);
        if (pointer.current.moved) submit();
        pointer.current = null;
      }}
      onPointerCancel={e => {
        if (pointer.current?.id !== e.pointerId) return;
        pointer.current = null;
        cancel();
      }}>
      {squares.map(i => {
        const a = letters.charAt(i);
        const label = [a.toUpperCase(), value(a) + (value(a) === 1 ? ' point' : ' points'),
          'row ' + (y(i) + 1), 'column ' + (x(i) + 1)].join(', ');
        return <button key={i} type="button" aria-pressed={path.includes(i)} tabIndex={cursor === i ? 0 : -1}
          aria-label={label} onPointerDown={e => press(e, i)} onKeyDown={e => keyboard(e, i)}
          onClick={e => { if (e.detail === 0) choose(i); }}>
          <span className={css['face']}>{a.toUpperCase()}<small>{value(a)}</small></span>
          <span data-burst="" className={css['burst']}><i /></span>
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
