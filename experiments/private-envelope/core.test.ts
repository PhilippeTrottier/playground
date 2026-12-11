import { describe, expect, it } from 'vitest';
import { base64url, CompactEncrypt } from 'jose';
import { byteLength, ITERATIONS, MAX_ENVELOPE_BYTES, MAX_MESSAGE_BYTES, openEnvelope, parseEnvelope, readEnvelopeFile, sealMessage } from './core.ts';

const passphrase = 'cobalt meadow lantern apricot';
const message = 'A note for you.\n\nÉté, 日本語, 🦊\n  Keep these spaces.  \n';

function modifyEnvelope(envelope: string, transform: (segments: string[]) => string[]) {
  const value = JSON.parse(envelope) as { format: string; version: number; jwe: string };
  value.jwe = transform(value.jwe.split('.')).join('.');
  return JSON.stringify(value);
}

function alterHeader(envelope: string, changes: Record<string, unknown>) {
  return modifyEnvelope(envelope, (segments) => {
    const header = JSON.parse(new TextDecoder().decode(base64url.decode(segments[0] ?? ''))) as Record<string, unknown>;
    segments[0] = base64url.encode(JSON.stringify({ ...header, ...changes }));
    return segments;
  });
}

describe('private message envelope', () => {
  it('round trips exact multiline Unicode, while using fresh salt, IV, and wrapped key', async () => {
    const first = await sealMessage(message, passphrase);
    const second = await sealMessage(message, passphrase);
    expect(await openEnvelope(first, passphrase)).toBe(message);
    expect(await openEnvelope(second, passphrase)).toBe(message);
    const a = parseEnvelope(first).split('.');
    const b = parseEnvelope(second).split('.');
    for (const index of [0, 1, 2, 3, 4]) expect(a[index]).not.toBe(b[index]);
    expect(first).not.toContain(message);
    expect(first).not.toContain(passphrase);
  });

  it('can be independently opened using the RFC 7518 PBES2 composition and native Web Crypto', async () => {
    const envelope = await sealMessage(message, passphrase);
    const [protectedHeader, wrappedKey, iv, ciphertext, tag] = parseEnvelope(envelope).split('.') as [string, string, string, string, string];
    const header = JSON.parse(new TextDecoder().decode(base64url.decode(protectedHeader))) as { p2s: string; p2c: number };
    const encoder = new TextEncoder();
    const prefix = encoder.encode('PBES2-HS256+A128KW\0');
    const salt = new Uint8Array([...prefix, ...base64url.decode(header.p2s)]);
    const passwordKey = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const wrappingKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: header.p2c }, passwordKey,
      { name: 'AES-KW', length: 128 }, false, ['unwrapKey'],
    );
    const contentKey = await crypto.subtle.unwrapKey(
      'raw', Uint8Array.from(base64url.decode(wrappedKey)), wrappingKey, 'AES-KW',
      { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
    );
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: Uint8Array.from(base64url.decode(iv)), additionalData: encoder.encode(protectedHeader), tagLength: 128 },
      contentKey, new Uint8Array([...base64url.decode(ciphertext), ...base64url.decode(tag)]),
    );
    expect(new TextDecoder().decode(plaintext)).toBe(message);
  });

  it('does not trim or normalize a passphrase', async () => {
    const exact = '  café meadow lantern  ';
    const envelope = await sealMessage(message, exact);
    expect(await openEnvelope(envelope, exact)).toBe(message);
    await expect(openEnvelope(envelope, exact.trim())).rejects.toThrow('Could not open');
    await expect(openEnvelope(envelope, exact.normalize('NFD'))).rejects.toThrow('Could not open');
  });

  it('rejects the wrong passphrase and every altered cryptographic segment', async () => {
    const envelope = await sealMessage(message, passphrase);
    await expect(openEnvelope(envelope, 'a different passphrase')).rejects.toThrow('Could not open');
    for (const index of [1, 2, 3, 4]) {
      const changed = modifyEnvelope(envelope, (segments) => {
        const segment = segments[index] ?? '';
        segments[index] = (segment[0] === 'A' ? 'B' : 'A') + segment.slice(1);
        return segments;
      });
      await expect(openEnvelope(changed, passphrase)).rejects.toThrow('Could not open');
    }
    await expect(openEnvelope(alterHeader(envelope, { p2s: base64url.encode(new Uint8Array(16)) }), passphrase)).rejects.toThrow('Could not open');
  });

  it('rejects dangerous, foreign, and malformed headers before expensive decryption', async () => {
    const envelope = await sealMessage('hello', passphrase);
    for (const header of [
      { p2c: 2 ** 32 }, { p2c: 1 }, { p2c: '600000' }, { zip: 'DEF' },
      { alg: 'dir' }, { enc: 'A128GCM' }, { p2s: 'a' }, { crit: ['custom'] }, { typ: 'other' },
    ]) expect(() => parseEnvelope(alterHeader(envelope, header))).toThrow('unsupported encryption');
    for (const input of ['', 'not JSON', 'null', '[]', '{}', '{"format":"other","version":1}', '{"format":"private-message-envelope","version":2}']) {
      expect(() => parseEnvelope(input)).toThrow();
    }
    expect(() => parseEnvelope(envelope.replace('"version": 1', '"version": 99'))).toThrow('version is not supported');
    expect(() => parseEnvelope(envelope.replace('"version": 1', '"version": 1, "extra": true'))).toThrow('unexpected fields');
    expect(() => parseEnvelope(' '.repeat(MAX_ENVELOPE_BYTES + 1))).toThrow('too large');
  });

  it('enforces UTF-8 message and passphrase bounds without losing valid boundary text', async () => {
    expect(byteLength('🦊')).toBe(4);
    await expect(sealMessage('', passphrase)).rejects.toThrow('Write a message');
    await expect(sealMessage('a', 'short')).rejects.toThrow('12 characters');
    await expect(sealMessage('a', ' '.repeat(16))).rejects.toThrow('Enter the passphrase');
    await expect(sealMessage('a', '🦊'.repeat(257))).rejects.toThrow('1,024');
    await expect(sealMessage('🦊'.repeat(MAX_MESSAGE_BYTES / 4 + 1), passphrase)).rejects.toThrow('64 KiB');
    const boundary = '🦊'.repeat(MAX_MESSAGE_BYTES / 4);
    const envelope = await sealMessage(boundary, passphrase);
    expect(byteLength(envelope)).toBeLessThan(MAX_ENVELOPE_BYTES);
    expect(await openEnvelope(envelope, passphrase)).toBe(boundary);
  });

  it('rejects authenticated but non-UTF-8 content', async () => {
    const jwe = await new CompactEncrypt(new Uint8Array([255, 254]))
      .setProtectedHeader({ alg: 'PBES2-HS256+A128KW', enc: 'A256GCM', typ: 'pme+jwe', cty: 'text/plain;charset=utf-8' })
      .setKeyManagementParameters({ p2c: ITERATIONS, p2s: new Uint8Array(16) })
      .encrypt(new TextEncoder().encode(passphrase));
    await expect(openEnvelope(JSON.stringify({ format: 'private-message-envelope', version: 1, jwe }), passphrase)).rejects.toThrow('Could not open');
  });

  it('bounds file reads, rejects invalid files, and accepts exported JSON with surrounding whitespace', async () => {
    let read = false;
    await expect(readEnvelopeFile({ size: MAX_ENVELOPE_BYTES + 1, text: () => { read = true; return Promise.resolve(''); } })).rejects.toThrow('smaller');
    expect(read).toBe(false);
    await expect(readEnvelopeFile({ size: 1, text: () => Promise.reject(new Error('disk')) })).rejects.toThrow('could not be read');
    await expect(readEnvelopeFile({ size: 2, text: () => Promise.resolve('{}') })).rejects.toThrow('not a Private');
    const exported = `\n${await sealMessage(message, passphrase)}\n`;
    expect(await readEnvelopeFile({ size: byteLength(exported), text: () => Promise.resolve(exported) })).toBe(exported);
  });
});
