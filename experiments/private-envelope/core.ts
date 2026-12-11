import { CompactEncrypt, compactDecrypt, decodeProtectedHeader, base64url } from 'jose';

export const MAX_MESSAGE_BYTES = 65_536;
export const MAX_ENVELOPE_BYTES = 100_000;
export const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const algorithm = 'PBES2-HS256+A128KW';
const contentEncryption = 'A256GCM';

export class EnvelopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvelopeError';
  }
}

export function byteLength(text: string): number {
  return encoder.encode(text).length;
}

export function validatePassphrase(passphrase: string, sealing: boolean): void {
  if (!passphrase.trim()) throw new EnvelopeError('Enter the passphrase. Spaces are significant.');
  if (sealing && [...passphrase].length < 12) {
    throw new EnvelopeError('Use at least 12 characters. Try four or more unrelated words.');
  }
  if (byteLength(passphrase) > 1024) throw new EnvelopeError('Keep the passphrase within 1,024 UTF-8 bytes.');
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function segmentLength(segment: string | undefined, expected: number): boolean {
  return segment !== undefined && base64url.decode(segment).length === expected;
}

/** Parse before expensive key derivation; accept only this version's bounded JWE profile. */
export function parseEnvelope(text: string): string {
  if (byteLength(text) > MAX_ENVELOPE_BYTES) {
    throw new EnvelopeError('This envelope is too large. The limit is 100 KB.');
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new EnvelopeError('Paste the complete envelope JSON, or import its .json file.');
  }
  if (!record(value) || value['format'] !== 'private-message-envelope') {
    throw new EnvelopeError('This is not a Private message envelope file.');
  }
  if (value['version'] !== 1) throw new EnvelopeError('This envelope version is not supported. Nothing was opened.');
  if (Object.keys(value).sort().join(',') !== 'format,jwe,version' || typeof value['jwe'] !== 'string') {
    throw new EnvelopeError('The envelope is incomplete or has unexpected fields.');
  }
  const jwe = value['jwe'];
  const segments = jwe.split('.');
  try {
    if (segments.length !== 5 || segments.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error();
    const header = decodeProtectedHeader(jwe);
    if (
      Object.keys(header).sort().join(',') !== 'alg,cty,enc,p2c,p2s,typ' ||
      header.alg !== algorithm || header.enc !== contentEncryption ||
      header.typ !== 'pme+jwe' || header.cty !== 'text/plain;charset=utf-8' ||
      header['p2c'] !== ITERATIONS || typeof header['p2s'] !== 'string' ||
      !/^[A-Za-z0-9_-]+$/.test(header['p2s']) || base64url.decode(header['p2s']).length !== 16 ||
      !segmentLength(segments[1], 40) || !segmentLength(segments[2], 12) ||
      !segmentLength(segments[4], 16) || base64url.decode(segments[3] ?? '').length > MAX_MESSAGE_BYTES
    ) throw new Error();
  } catch {
    throw new EnvelopeError('The envelope is damaged or uses unsupported encryption settings.');
  }
  return jwe;
}

export async function sealMessage(message: string, passphrase: string): Promise<string> {
  if (!message.length) throw new EnvelopeError('Write a message before sealing it.');
  if (byteLength(message) > MAX_MESSAGE_BYTES) throw new EnvelopeError('Keep the message within 64 KiB of UTF-8 text.');
  validatePassphrase(passphrase, true);
  const jwe = await new CompactEncrypt(encoder.encode(message))
    .setProtectedHeader({ alg: algorithm, enc: contentEncryption, typ: 'pme+jwe', cty: 'text/plain;charset=utf-8' })
    .setKeyManagementParameters({ p2c: ITERATIONS, p2s: crypto.getRandomValues(new Uint8Array(16)) })
    .encrypt(encoder.encode(passphrase));
  return JSON.stringify({ format: 'private-message-envelope', version: 1, jwe }, null, 2);
}

export async function openEnvelope(text: string, passphrase: string): Promise<string> {
  const jwe = parseEnvelope(text);
  validatePassphrase(passphrase, false);
  try {
    const { plaintext } = await compactDecrypt(jwe, encoder.encode(passphrase), {
      keyManagementAlgorithms: [algorithm],
      contentEncryptionAlgorithms: [contentEncryption],
      maxPBES2Count: ITERATIONS,
    });
    return new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
  } catch {
    throw new EnvelopeError('Could not open it. Check the passphrase and the complete envelope; it may have been changed.');
  }
}

export async function readEnvelopeFile(file: Pick<File, 'size' | 'text'>): Promise<string> {
  if (file.size > MAX_ENVELOPE_BYTES) throw new EnvelopeError('Choose an envelope file smaller than 100 KB.');
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new EnvelopeError('The file could not be read. Try selecting it again.');
  }
  parseEnvelope(text);
  return text;
}
