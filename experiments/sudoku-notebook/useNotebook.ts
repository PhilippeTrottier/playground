import { useEffect, useRef, useState } from 'react';
import { storageKey } from '../../src/shared/storage.ts';
import { Sounds } from './audio.ts';
import { complete, restore, start } from './core.ts';
import type { Cue, Page, Saved } from './core.ts';
import { generate } from './puzzle.ts';
import type { Level } from './puzzle.ts';

const key = storageKey('sudoku-notebook', 'page');
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

function load() {
  let problem = '';
  try {
    const raw = localStorage.getItem(key);
    const saved = raw && restore(raw);
    if (saved) return { ...saved, problem, resumed: true };
    if (raw) problem = 'Unreadable save. Opened a fresh page.';
  } catch {
    problem = 'Storage unavailable. Keep this tab open.';
  }
  const session = start({ level: 'Steady', clues: generate(seed(), 'Steady') });
  return { session, problem, seconds: 0, muted: false, pencil: false, resumed: false };
}

export type Panel = 'pause' | 'new' | 'restart' | 'busy' | null;

export function useNotebook() {
  const [initial] = useState(load);
  const [session, setSession] = useState(initial.session);
  const [panel, setPanel] = useState<Panel>(initial.resumed && !complete(initial.session.current.values) &&
    (initial.session.past.length || initial.session.future.length) ? 'pause' : null);
  const [seconds, setSeconds] = useState(initial.seconds);
  const [muted, setMuted] = useState(initial.muted);
  const [pencil, setPencil] = useState(initial.pencil);
  const warning = useRef<HTMLSpanElement>(null);
  const [generationError, setGenerationError] = useState(false);
  const worker = useRef<Worker | null>(null);
  const sounds = useRef<Sounds | null>(null);
  const won = complete(session.current.values);
  const running = panel === null && !won &&
    (seconds > 0 || session.past.length > 0 || session.future.length > 0);

  function play(cue: Cue) {
    if (!muted) (sounds.current ??= new Sounds()).play(cue);
  }
  function toggleSound() {
    if (muted) (sounds.current ??= new Sounds()).play('check');
    else sounds.current?.stop();
    setMuted(!muted);
  }

  useEffect(() => {
    function hide() {
      if (document.hidden) {
        sounds.current?.stop();
        if (!won) setPanel(p => p ?? 'pause');
      }
    }
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [won]);

  useEffect(() => {
    return () => {
      worker.current?.terminate();
      sounds.current?.dispose();
      sounds.current = null;
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const then = performance.now();
    let last = 0;
    const id = window.setInterval(() => {
      const now = Math.floor((performance.now() - then) / 1000);
      const delta = now - last;
      if (delta > 0) setSeconds(t => t + delta);
      last = now;
    }, 500);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    const save: Saved = { version: 1, session, seconds, muted, pencil };
    try {
      localStorage.setItem(key, JSON.stringify(save));
    } catch {
      if (warning.current) warning.current.textContent = 'Cannot save. Keep this tab open.';
    }
  }, [session, seconds, muted, pencil]);

  function replacePage(page: Page, ready: (cell: number) => void) {
    const next = start(page);
    setPencil(false);
    setSession(next);
    setSeconds(0);
    setPanel(null);
    play('page');
    ready(next.current.cell);
  }

  function cancel() {
    worker.current?.terminate();
    worker.current = null;
    setPanel(null);
    setGenerationError(false);
  }

  function fresh(level: Level, ready: (cell: number) => void) {
    setPanel('busy');
    setGenerationError(false);
    function fail() {
      cancel();
      setGenerationError(true);
      setPanel('new');
    }
    try {
      const task = new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' });
      worker.current = task;
      task.onmessage = ({ data }: MessageEvent<Page | null>) => {
        if (worker.current !== task) return;
        if (!data) return fail();
        task.terminate();
        worker.current = null;
        replacePage(data, ready);
      };
      task.onerror = () => {
        if (worker.current === task) fail();
      };
      task.postMessage({ level, seed: seed() });
    } catch {
      fail();
    }
  }
  return { session, setSession, panel, setPanel, seconds, muted, toggleSound, pencil, setPencil,
    problem: initial.problem, warning, generationError, play, replacePage, fresh, cancel };
}
