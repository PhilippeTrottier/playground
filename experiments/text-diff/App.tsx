import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import type { Comparison, CompareRequest, CompareResponse, Line } from './core.ts';
import { inputError, readSettings } from './settings.ts';
import { exportComparison } from './format.ts';
import styles from './styles.module.css';
import { createFileInput } from './file-input.ts';
import { createComparisonWorker } from './worker.ts';

const example = [
  'A little room for curiosity\n\nBring a notebook.\nMeet at the old station at 9.\nTake the familiar path.\n\nLeave room for a detour.\n',
  'A little room for curiosity\n\nBring a notebook and a camera.\nMeet at the old station at 10.\nTake the scenic path.\nStop for coffee.\n\nLeave room for a detour.\n',
] as const;

type Outcome = {
  request: CompareRequest;
  status: 'working' | 'done' | 'error';
  result?: Comparison;
  error?: string;
};

function useComparison(request: CompareRequest) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => {
    let worker: Worker | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      const error = inputError(request.original) ?? inputError(request.revised);
      if (error) {
        setOutcome({ request, status: 'error', error });
        return;
      }
      setOutcome({ request, status: 'working' });
      try {
        worker = createComparisonWorker();
        worker.onmessage = (event: MessageEvent<CompareResponse>) => {
          clearTimeout(watchdog);
          worker?.terminate();
          setOutcome(
            event.data.ok
              ? { request, status: 'done', result: event.data.comparison }
              : { request, status: 'error', error: event.data.error },
          );
        };
        worker.onerror = () => {
          clearTimeout(watchdog);
          worker?.terminate();
          setOutcome({
            request,
            status: 'error',
            error: 'The comparison could not run. Try again or compare a smaller section.',
          });
        };
        watchdog = setTimeout(() => {
          worker?.terminate();
          setOutcome({
            request,
            status: 'error',
            error: 'Comparison stopped after three seconds. Try a smaller section.',
          });
        }, 3_000);
        worker.postMessage(request);
      } catch {
        setOutcome({
          request,
          status: 'error',
          error: 'Your browser could not start the comparison worker.',
        });
      }
    }, 180);
    stop.current = () => {
      clearTimeout(timer);
      clearTimeout(watchdog);
      worker?.terminate();
    };
    return () => {
      clearTimeout(timer);
      clearTimeout(watchdog);
      worker?.terminate();
    };
  }, [request]);
  return {
    outcome: outcome?.request === request ? outcome : null,
    cancel: () => {
      stop.current();
      setOutcome({
        request,
        status: 'error',
        error: 'Comparison cancelled. Edit either text to compare again.',
      });
    },
  };
}

const TextLine = memo(function TextLine({ line, kind }: { line: Line | null; kind: 'equal' | 'removed' | 'added' }) {
  return (
    <div className={`${styles['line']} ${styles[kind]}`} data-empty={!line}>
      <span className={styles['lineNumber']} aria-hidden="true">
        {line?.number ?? ''}
      </span>
      <span className={styles['sign']} aria-hidden="true">
        {line ? (kind === 'removed' ? '−' : kind === 'added' ? '+' : ' ') : ''}
      </span>
      {line && kind !== 'equal' && <span className={styles['srOnly']}>{kind} </span>}
      <code>
        {line?.segments.map((part, index) =>
          part.changed ? <mark key={index}>{part.text}</mark> : part.text,
        )}
        {line && !line.newline && (
          <span className={styles['newline']} title="No newline at end of file">
            {' '}
            ∅
          </span>
        )}
      </code>
    </div>
  );
});

function ReportActions({ result }: { result: Comparison }) {
  const [report, setReport] = useState('');

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(exportComparison(result));
      setReport('Comparison copied.');
    } catch {
      setReport('Could not copy the comparison. Use Export to save the report.');
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([exportComparison(result)], { type: 'text/plain;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'comparison.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setReport('Comparison exported.');
  }

  return (
    <>
      <div className={styles['reportActions']}>
        <button onClick={() => { void copyReport(); }}>Copy report</button>
        <button onClick={download}>Export</button>
      </div>
      <div role="status" className={styles['reportStatus']}>
        {report}
      </div>
    </>
  );
}

type Side = 'original' | 'revised';
type Source = { text: string; file?: string; error?: string };
const blank: Source = { text: '' };

export function App() {
  const settings = readSettings(useQueryString());
  const [fileInputs] = useState(() => ({
    original: createFileInput(),
    revised: createFileInput(),
  }));
  useEffect(
    () => () => {
      fileInputs.original.invalidate();
      fileInputs.revised.invalidate();
    },
    [fileInputs],
  );
  const [sources, setSources] = useState({ original: blank, revised: blank });
  const original = sources.original.text;
  const revised = sources.revised.text;
  const empty = !original && !revised;
  const [notice, setNotice] = useState('');
  const [selectedChange, setSelectedChange] = useState(-1);
  const request = useMemo(
    () => ({ original, revised, words: settings.words, ignoreSpace: settings.ignoreSpace }),
    [original, revised, settings.words, settings.ignoreSpace],
  );
  const { outcome, cancel } = useComparison(request);
  const result = outcome?.result;
  const originalRef = useRef<HTMLTextAreaElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const busy = outcome === null || outcome.status === 'working';
  const currentChange =
    selectedChange >= 0 && result && selectedChange < result.groups ? selectedChange : -1;

  function replaceText(side: Side, source: Source) {
    fileInputs[side].invalidate();
    setSources((previous) => ({ ...previous, [side]: source }));
    setSelectedChange(-1);
    setNotice('');
  }

  function loadExample() {
    replaceText('original', { text: example[0] });
    replaceText('revised', { text: example[1] });
    originalRef.current?.focus({ preventScroll: true });
  }

  function swapTexts() {
    replaceText('original', sources.revised);
    replaceText('revised', sources.original);
    setNotice('Sides swapped.');
  }

  function clearTexts() {
    replaceText('original', blank);
    replaceText('revised', blank);
    setNotice('Both texts cleared.');
    originalRef.current?.focus({ preventScroll: true });
  }

  function navigate(direction: number) {
    if (!result?.groups) return;
    const next =
      currentChange === -1
        ? direction > 0
          ? 0
          : result.groups - 1
        : (currentChange + direction + result.groups) % result.groups;
    setSelectedChange(next);
    const panel = resultsRef.current;
    const row = panel?.querySelector<HTMLElement>(`[data-change="${next}"]`);
    if (!panel || !row) return;
    // Keep the controls on screen and focused for repeated keyboard activation.
    panel.closest('section')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    panel.scrollTop = row.offsetTop - Math.min(panel.clientHeight / 3, 80);
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>, side: Side) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const text = await fileInputs[side].read(file);
      if (text === null) return;
      replaceText(side, { text, file: file.name });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not read this file.';
      setSources((previous) => ({
        ...previous,
        [side]: { ...previous[side], error: message },
      }));
    }
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Settings link copied. Neither text is included.');
    } catch {
      setNotice('Could not copy. Copy the address bar instead; it contains settings only.');
    }
  }

  return (
    <div className={styles['root']}>
      <div className={styles['actions']}>
        {empty && !sources.original.file && !sources.revised.file ? (
          <button className={styles['primary']} onClick={loadExample}>Try an example</button>
        ) : (
          <>
            <button onClick={swapTexts}>Swap sides</button>
            <button onClick={clearTexts}>Clear both</button>
          </>
        )}
        <button
          className={styles['share']}
          onClick={() => {
            void share();
          }}
        >
          Share settings
        </button>
      </div>
      <p className={styles['privacy']} role="status">
        {notice || 'Compared locally · cleared on refresh'}
      </p>
      <div className={styles['editors']}>
        {(['original', 'revised'] as const).map((side) => {
          const source = sources[side];
          const error = inputError(source.text);
          return (
            <section className={styles['editor']} key={side}>
              <div className={styles['editorHeading']}>
                <label htmlFor={side}>{side === 'original' ? '01 / Original' : '02 / Revised'}</label>
                <span className={styles['count']}>{source.text.length.toLocaleString()} chars</span>
                <label className={styles['fileButton']}>
                  Open file
                  <input
                    type="file"
                    aria-label={`Open ${side} file`}
                    onChange={(event) => {
                      void importFile(event, side);
                    }}
                  />
                </label>
              </div>
              <textarea
                id={side}
                ref={side === 'original' ? originalRef : undefined}
                spellCheck={false}
                value={source.text}
                aria-invalid={!!error}
                aria-describedby={`${side}-status`}
                onChange={(event) => replaceText(side, { text: event.target.value })}
                placeholder={
                  side === 'original'
                    ? 'Paste the original text here…'
                    : 'Paste the new version here…'
                }
              />
              <div id={`${side}-status`} className={styles['sourceStatus']} role="status">
                {source.error || error ? (
                  <strong>{source.error ? 'File not opened. ' + source.error : error}</strong>
                ) : source.file}
              </div>
            </section>
          );
        })}
      </div>
      <div className={styles['options']}>
        <label>
          <input
            type="checkbox"
            checked={settings.words}
            onChange={(event) =>
              updateQuery({ detail: event.target.checked ? null : 'lines' }, 'push')
            }
          />
          Word highlights
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.ignoreSpace}
            onChange={(event) =>
              updateQuery({ space: event.target.checked ? 'ignore' : null }, 'push')
            }
          />
          Ignore spacing
        </label>
        <label className={styles['viewChoice']}>
          View{' '}
          <select
            value={settings.view}
            onChange={(event) =>
              updateQuery({ view: event.target.value === 'inline' ? 'inline' : null }, 'push')
            }
          >
            <option value="split">Side by side</option>
            <option value="inline">Inline</option>
          </select>
        </label>
      </div>
      {!empty && (
        <section className={styles['results']} aria-labelledby="comparison-title" aria-busy={busy}>
          <div className={styles['resultHeader']}>
            <div>
              <h2 id="comparison-title">Comparison</h2>
              <span role="status">
                {busy
                  ? 'Comparing…'
                  : result
                    ? result.groups
                      ? `${result.groups} changed ${result.groups === 1 ? 'section' : 'sections'} · ${result.removed} removed / ${result.added} added lines`
                      : 'No differences with these settings.'
                    : outcome.error}
              </span>
            </div>
            <div className={styles['navigation']}>
              {busy ? (
                <button onClick={cancel}>Cancel</button>
              ) : result?.groups ? (
                <>
                  <button aria-label="Previous change" title="Previous change" onClick={() => navigate(-1)}>
                    ↑
                  </button>
                  <span role="status">
                    <span className={styles['srOnly']}>Change </span>
                    {currentChange < 0 ? '—' : currentChange + 1} / {result.groups}
                  </span>
                  <button aria-label="Next change" title="Next change" onClick={() => navigate(1)}>
                    ↓
                  </button>
                </>
              ) : null}
              {result && <ReportActions result={result} />}
            </div>
          </div>
          {result ? (
            <div
              ref={resultsRef}
              role="region"
              aria-label="Compared lines"
              tabIndex={0}
              className={`${styles['diff']} ${settings.view === 'inline' ? styles['inline'] : ''}`}
            >
              {result.rows.map((row, index) => (
                <div
                  key={index}
                  className={`${styles['row']} ${row.change !== null && row.change === currentChange ? styles['selected'] : ''}`}
                  data-change={row.change ?? undefined}
                >
                  {row.change === null ? (
                    <>
                      <div className={styles['equalLeft']}>
                        <TextLine line={row.left} kind="equal" />
                      </div>
                      <TextLine line={row.right} kind="equal" />
                    </>
                  ) : (
                    <>
                      <TextLine line={row.left} kind="removed" />
                      <TextLine line={row.right} kind="added" />
                    </>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      )}
      <p className={styles['notice']}>
        UTF-8 files · 200,000 characters / 2,000 lines per side · ∅ means no final newline
      </p>
    </div>
  );
}
