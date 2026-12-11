import { useEffect, useMemo, useRef, useState } from 'react';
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

function TextLine({ line, kind }: { line: Line | null; kind: 'equal' | 'removed' | 'added' }) {
  return (
    <div className={`${styles['line']} ${styles[kind]}`} data-empty={!line}>
      <span className={styles['lineNumber']} aria-hidden="true">
        {line?.number ?? ''}
      </span>
      <span className={styles['sign']} aria-label={kind === 'equal' ? undefined : kind}>
        {line ? (kind === 'removed' ? '−' : kind === 'added' ? '+' : ' ') : ''}
      </span>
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
}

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
  const [original, setOriginal] = useState('');
  const [revised, setRevised] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedChange, setSelectedChange] = useState(-1);
  const request = useMemo(
    () => ({ original, revised, words: settings.words, ignoreSpace: settings.ignoreSpace }),
    [original, revised, settings.words, settings.ignoreSpace],
  );
  const { outcome, cancel } = useComparison(request);
  const result = outcome?.result;
  const resultsRef = useRef<HTMLDivElement>(null);
  const busy = outcome === null || outcome.status === 'working';
  const currentChange =
    selectedChange >= 0 && result && selectedChange < result.groups ? selectedChange : -1;

  function replaceText(side: 'original' | 'revised', text: string) {
    fileInputs[side].invalidate();
    (side === 'original' ? setOriginal : setRevised)(text);
    setSelectedChange(-1);
  }

  function loadExample() {
    replaceText('original', example[0]);
    replaceText('revised', example[1]);
    setNotice('Example loaded. Replace it with your own text.');
  }

  function swapTexts() {
    replaceText('original', revised);
    replaceText('revised', original);
  }

  function clearTexts() {
    replaceText('original', '');
    replaceText('revised', '');
    setNotice('Both texts cleared.');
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
    const element = resultsRef.current?.querySelector<HTMLElement>(`[data-change="${next}"]`);
    element?.scrollIntoView({ block: 'center', behavior: 'instant' });
    element?.focus({ preventScroll: true });
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>, side: 'original' | 'revised') {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const text = await fileInputs[side].read(file);
      if (text === null) return;
      replaceText(side, text);
      setNotice(`Opened ${file.name} locally.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not read this file.');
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

  async function copyReport() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(exportComparison(result));
      setNotice('Comparison copied.');
    } catch {
      setNotice('Could not copy the comparison. Use Export to save the report.');
    }
  }

  function download() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([exportComparison(result)], { type: 'text/plain;charset=utf-8' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'comparison.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setNotice('Comparison exported.');
  }

  return (
    <div className={styles['root']}>
      <p className={styles['privacy']}>Compared locally · cleared on refresh</p>
      <div className={styles['actions']}>
        <button onClick={loadExample}>Try an example</button>
        <button disabled={!original && !revised} onClick={swapTexts}>
          Swap sides
        </button>
        <button disabled={!original && !revised} onClick={clearTexts}>
          Clear both
        </button>
        <button
          className={styles['share']}
          onClick={() => {
            void share();
          }}
        >
          Share settings
        </button>
      </div>
      <div className={styles['editors']}>
        {(['original', 'revised'] as const).map((side) => (
          <section className={styles['editor']} key={side}>
            <div className={styles['editorHeading']}>
              <label htmlFor={side}>{side === 'original' ? '01 / Original' : '02 / Revised'}</label>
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
              spellCheck={false}
              value={side === 'original' ? original : revised}
              onChange={(event) => replaceText(side, event.target.value)}
              placeholder={
                side === 'original'
                  ? 'Paste the original text here…'
                  : 'Paste the new version here…'
              }
            />
            <div className={styles['editorFooter']}>
              {(side === 'original' ? original : revised).length.toLocaleString()} characters{' '}
              <span>Not saved on refresh</span>
            </div>
          </section>
        ))}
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
        <span className={styles['mobileNote']}>Inline view on small screens</span>
      </div>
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
                    : original || revised
                      ? 'No differences with these settings.'
                      : 'Ready when you are.'
                  : outcome.error}
            </span>
          </div>
          <div className={styles['navigation']}>
            {busy ? (
              <button onClick={cancel}>Cancel</button>
            ) : (
              <>
                <button disabled={!result?.groups} onClick={() => navigate(-1)}>
                  Previous
                </button>
                <span>
                  {currentChange < 0 ? '—' : currentChange + 1} / {result?.groups ?? 0}
                </span>
                <button disabled={!result?.groups} onClick={() => navigate(1)}>
                  Next
                </button>
              </>
            )}
            <div className={styles['reportActions']}>
              <button
                disabled={!result?.rows.length || busy}
                onClick={() => {
                  void copyReport();
                }}
              >
                Copy report
              </button>
              <button disabled={!result?.rows.length || busy} onClick={download}>
                Export
              </button>
            </div>
          </div>
        </div>
        {!original && !revised ? (
          <div className={styles['empty']}>
            <p>Paste two versions above, open files, or try the example.</p>
          </div>
        ) : result ? (
          <div
            ref={resultsRef}
            className={`${styles['diff']} ${settings.view === 'inline' ? styles['inline'] : ''}`}
          >
            {result.rows.map((row, index) => (
              <div
                key={index}
                className={`${styles['row']} ${row.change !== null && row.change === currentChange ? styles['selected'] : ''}`}
                data-change={row.change ?? undefined}
                tabIndex={row.change === null ? undefined : -1}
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
      <p className={styles['notice']} role="status">
        {notice ||
          'UTF-8 files · 200,000 characters / 2,000 lines per side · ∅ means no final newline'}
      </p>
    </div>
  );
}
