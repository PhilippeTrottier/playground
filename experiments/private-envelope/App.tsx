import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  byteLength, EnvelopeError, MAX_ENVELOPE_BYTES, MAX_MESSAGE_BYTES,
  openEnvelope, readEnvelopeFile, sealMessage,
} from './core.ts';
import styles from './styles.module.css';

type Mode = 'seal' | 'open';
type Result = { mode: Mode; text: string };
type FocusTarget = 'input' | 'passphrase' | 'result';

function EnvelopeDrawing({ opened }: { opened: boolean }) {
  return (
    <svg viewBox="0 0 240 155" fill="none" className={styles['envelope']} aria-hidden="true">
      <ellipse cx="120" cy="141" rx="92" ry="8" fill="#201732" opacity=".3" />
      {opened && <path d="M24 70 120 7 216 70" fill="#bda7dd" stroke="#ded0ef" strokeWidth="2" />}
      {opened && (
        <g>
          <rect x="48" y="25" width="144" height="95" rx="5" fill="#fff6e7" />
          <path d="M69 49h74M69 62h101M69 75h88" stroke="#baabcc" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      <rect x="24" y="62" width="192" height="76" rx="6" fill="#d6c4ed" stroke="#efdfef" strokeWidth="2" />
      <path d="m25 135 75-55a32 32 0 0 1 40 0l75 55" fill="#bca4da" />
      {!opened && <path d="m25 65 80 53a27 27 0 0 0 30 0l80-53" fill="#eadbf4" stroke="#f6e9f7" strokeWidth="2" />}
      {!opened && (
        <g>
          <circle cx="120" cy="112" r="20" fill="#f5b77a" />
          <circle cx="120" cy="112" r="15" stroke="#975b36" />
          <rect x="113" y="110" width="14" height="11" rx="2" stroke="#74472e" strokeWidth="2" />
          <path d="M116 110v-4a4 4 0 0 1 8 0v4" stroke="#74472e" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}

export function App() {
  const [mode, setMode] = useState<Mode>('seal');
  const [input, setInput] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [repeat, setRepeat] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [focusRequest, setFocusRequest] = useState<{ target: FocusTarget } | null>(null);
  const generation = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const passphraseRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const available = typeof crypto !== 'undefined' && !!crypto.subtle;
  const sealing = mode === 'seal';
  const bytes = byteLength(input);
  const limit = sealing ? MAX_MESSAGE_BYTES : MAX_ENVELOPE_BYTES;
  const sizeError = bytes > limit
    ? (sealing
      ? 'The message exceeds 64 KiB of UTF-8 text. Shorten it before sealing.'
      : 'The envelope exceeds 100 KB. Paste or import a smaller envelope.')
    : '';
  const visibleError = error || sizeError;

  useEffect(() => () => { generation.current += 1; }, []);

  // Wait for the new view to mount before moving focus out of a replaced form or result.
  useEffect(() => {
    if (!focusRequest) return;
    const targets = { input: inputRef, passphrase: passphraseRef, result: resultRef };
    targets[focusRequest.target].current?.focus();
  }, [focusRequest]);

  function requestFocus(target: FocusTarget) {
    setFocusRequest({ target });
  }

  function invalidate() {
    generation.current += 1;
    setBusy(false);
    setResult(null);
    setError('');
    setNotice('');
  }

  function reset(nextMode: Mode = mode, nextInput = '') {
    invalidate();
    setMode(nextMode);
    setInput(nextInput);
    setPassphrase('');
    setRepeat('');
    setShowPassphrase(false);
    requestFocus('input');
  }

  function clearDesk() {
    reset();
    setNotice('Desk cleared. Copied text and downloaded files are kept separately.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    invalidate();
    const request = generation.current;
    if (sealing && passphrase !== repeat) {
      setError('The passphrases do not match. Type the same one in both fields.');
      return;
    }
    setBusy(true);
    try {
      const text = sealing ? await sealMessage(input, passphrase) : await openEnvelope(input, passphrase);
      if (request !== generation.current) return;
      setResult({ mode, text });
      requestFocus('result');
      setPassphrase('');
      setRepeat('');
      setShowPassphrase(false);
      if (sealing) setInput('');
      setNotice(sealing ? 'Sealed. Copy or download your envelope.' : 'Opened. The message is ready below.');
    } catch (caught) {
      if (request === generation.current) {
        setError(caught instanceof EnvelopeError
          ? caught.message
          : `Your browser could not ${sealing ? 'seal' : 'open'} this message. Try again in an up-to-date browser.`);
      }
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    invalidate();
    const request = generation.current;
    setBusy(true);
    try {
      const text = await readEnvelopeFile(file);
      if (request !== generation.current) return;
      setInput(text);
      setPassphrase('');
      setNotice('Envelope imported. Enter its passphrase to open it.');
      requestFocus('passphrase');
    } catch (caught) {
      if (request === generation.current) setError(caught instanceof Error ? caught.message : 'The file could not be read.');
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }

  async function copyResult() {
    if (!result) return;
    const request = generation.current;
    try {
      await navigator.clipboard.writeText(result.text);
      if (request === generation.current) {
        setNotice(result.mode === 'seal'
          ? 'Envelope copied. Send the passphrase separately.'
          : 'Message copied to your clipboard.');
      }
    } catch {
      if (request === generation.current) setError('Clipboard access was blocked. Select the result and copy it manually.');
    }
  }

  function downloadResult() {
    if (!result) return;
    const type = result.mode === 'seal' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
    const url = URL.createObjectURL(new Blob([result.text], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = result.mode === 'seal' ? 'private-message.pme.json' : 'opened-message.txt';
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice(result.mode === 'seal'
      ? 'Envelope downloaded. Keep the passphrase separately.'
      : 'Message downloaded as unencrypted text.');
  }

  return (
    <div className={styles['root']}>
      <div className={styles['desk']}>
        <div className={styles['toolbar']}>
          <div className={styles['modes']} role="group" aria-label="Envelope action">
            <button type="button" aria-pressed={sealing} onClick={() => { if (!sealing) reset('seal'); }}>
              Seal a message
            </button>
            <button type="button" aria-pressed={!sealing} onClick={() => { if (sealing) reset('open'); }}>
              Open an envelope
            </button>
          </div>
          <button type="button" className={styles['clear']} onClick={clearDesk}>
            Clear desk <span aria-hidden="true">↺</span>
          </button>
        </div>

        <div className={`${styles['workspace']} ${result ? styles['hasResult'] : ''}`}>
          <form
            className={styles['composer']}
            onSubmit={(event) => { void submit(event); }}
            aria-label={sealing ? 'Seal a message' : 'Open an envelope'}
          >
            <div className={styles['paper']}>
              <div className={styles['sectionHeading']}>
                <label htmlFor="envelope-input">
                  <span className={styles['number']}>01</span>
                  {sealing ? 'Your message' : 'Encrypted envelope'}
                </label>
                {!sealing && (
                  <button type="button" className={styles['import']} onClick={() => fileRef.current?.click()} disabled={busy}>
                    Import file ↗
                  </button>
                )}
              </div>
              <textarea
                ref={inputRef}
                id="envelope-input"
                className={sealing ? styles['messageInput'] : styles['codeInput']}
                value={input}
                onChange={(event) => {
                  invalidate();
                  setInput(event.target.value);
                }}
                placeholder={sealing
                  ? 'Write your message…'
                  : 'Paste the complete envelope JSON here,\nor import a .pme.json file.'}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                maxLength={limit}
                aria-describedby="input-count"
                aria-invalid={bytes > limit}
              />
              <div className={styles['paperFooter']} id="input-count">
                <span>{sealing ? 'TEXT ONLY · STAYS ON THIS DEVICE' : 'VERSION 1 · JSON ENVELOPE'}</span>
                <span className={bytes > limit ? styles['overLimit'] : ''}>
                  {(bytes / 1024).toFixed(1)} / {sealing ? '64 KiB' : '97.7 KiB'}
                </span>
              </div>
            </div>

            <div className={styles['keyArea']}>
              <div className={styles['sectionHeading']}>
                <span>
                  <span className={styles['number']}>02</span>
                  {sealing ? 'Choose a passphrase' : 'Enter the passphrase'}
                </span>
                <button
                  type="button"
                  className={styles['show']}
                  aria-pressed={showPassphrase}
                  onClick={() => setShowPassphrase(!showPassphrase)}
                >
                  {showPassphrase ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className={styles['passwords']}>
                <label htmlFor="envelope-passphrase">
                  <span>Passphrase</span>
                  <input
                    ref={passphraseRef}
                    id="envelope-passphrase"
                    type={showPassphrase ? 'text' : 'password'}
                    value={passphrase}
                    onChange={(event) => {
                      invalidate();
                      setPassphrase(event.target.value);
                    }}
                    autoComplete={sealing ? 'new-password' : 'off'}
                    spellCheck={false}
                    autoCapitalize="off"
                    maxLength={1024}
                    placeholder={sealing ? 'Four unrelated words…' : 'Exactly as shared…'}
                    aria-describedby="passphrase-help"
                  />
                </label>
                {sealing && (
                  <label htmlFor="envelope-repeat">
                    <span>Repeat passphrase</span>
                    <input
                      id="envelope-repeat"
                      type={showPassphrase ? 'text' : 'password'}
                      value={repeat}
                      onChange={(event) => {
                        invalidate();
                        setRepeat(event.target.value);
                      }}
                      autoComplete="new-password"
                      spellCheck={false}
                      autoCapitalize="off"
                      maxLength={1024}
                      placeholder="Once more to confirm"
                    />
                  </label>
                )}
              </div>
              <p className={styles['help']} id="passphrase-help">
                {sealing
                  ? 'At least 12 characters. Share it another way; there is no recovery.'
                  : 'Spaces and capitals matter. The passphrase is never stored.'}
              </p>
              <button
                className={styles['primary']}
                type="submit"
                disabled={busy || !available || !input.length || !passphrase.length || bytes > limit}
              >
                <span>{busy
                  ? (sealing ? 'Sealing your message…' : 'Opening your envelope…')
                  : (sealing ? 'Seal message' : 'Open envelope')}</span>
                <span aria-hidden="true">{busy ? '◌' : '→'}</span>
              </button>
            </div>
          </form>

          <section className={styles['delivery']} aria-label="Result" aria-busy={busy}>
            <div className={styles['deliveryHeading']}>
              <span className={styles['number']}>03</span>
              <h2 ref={resultRef} id="envelope-result-heading" tabIndex={-1}>{result
                ? (result.mode === 'seal' ? 'Ready to send' : 'Opened message')
                : (sealing ? 'Your sealed envelope' : 'The message inside')}</h2>
              <span className={styles['stamp']} aria-hidden="true">LOCAL<br />POST</span>
            </div>
            {result ? (
              <div className={styles['resultBody']}>
                <label className={styles['resultLabel']} htmlFor="envelope-result">
                  {result.mode === 'seal'
                    ? 'Encrypted envelope · copy the whole result'
                    : 'Opened message · unencrypted text'}
                </label>
                <textarea
                  id="envelope-result"
                  value={result.text}
                  readOnly
                  spellCheck={false}
                  className={result.mode === 'seal' ? styles['sealedText'] : styles['openedText']}
                />
                <div className={styles['resultActions']}>
                  <button type="button" onClick={() => { void copyResult(); }}>
                    Copy {result.mode === 'seal' ? 'envelope' : 'message'}
                  </button>
                  <button type="button" onClick={downloadResult}>Download ↓</button>
                </div>
                <div className={styles['nextActions']}>
                  {result.mode === 'seal' && (
                    <button type="button" className={styles['tryOpen']} onClick={() => reset('open', result.text)}>
                      Open to check ↗
                    </button>
                  )}
                  <button type="button" className={styles['tryOpen']} onClick={() => reset(result.mode)}>
                    {result.mode === 'seal' ? 'Seal another message' : 'Open another envelope'} ↺
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles['empty']}>
                <EnvelopeDrawing opened={!sealing} />
                <div>
                  <h3>{sealing ? 'Send an encrypted note' : 'Open your message'}</h3>
                  <p>{sealing
                    ? 'Seal, then copy or download.\nShare the passphrase separately.'
                    : 'Paste or import an envelope.\nEnter its passphrase to read it.'}</p>
                </div>
              </div>
            )}
            <div className={styles['postmark']}>
              <span aria-hidden="true">✳</span>
              <span>{result?.mode === 'open'
                ? 'PLAIN TEXT · CLEAR WHEN FINISHED'
                : 'AUTHENTICATED ENCRYPTION · JWE V1'}</span>
            </div>
          </section>
        </div>
        <div className={styles['status']} aria-live="polite" aria-atomic="true">
          {!available ? (
            <p role="alert" className={styles['error']}>
              This browser needs Web Crypto. Open this page over HTTPS in an up-to-date browser.
            </p>
          ) : visibleError ? (
            <p role="alert" className={styles['error']}>{visibleError}</p>
          ) : (
            <p>{notice || 'No accounts. No saved drafts. Text and passphrases stay out of links.'}</p>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => { void importFile(event); }}
          aria-label="Import envelope file"
        />
      </div>
    </div>
  );
}
