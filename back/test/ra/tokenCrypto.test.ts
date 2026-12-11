import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decryptToken, encryptToken } from '../../src/ra/tokenCrypto.js';

const saved = process.env.ENCRYPTION_KEY;
beforeEach(() => {
  process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64');
});
afterEach(() => {
  if (saved === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = saved;
});

describe('tokenCrypto', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const a = encryptToken('segredo ç');
    expect(decryptToken(a)).toBe('segredo ç');
    expect(encryptToken('segredo ç')).not.toBe(a);
  });

  it('throws on tampered ciphertext, truncated input and wrong key', () => {
    const buf = Buffer.from(encryptToken('abc'), 'base64');
    buf[buf.length - 1] ^= 1;
    expect(() => decryptToken(buf.toString('base64'))).toThrow();
    expect(() => decryptToken('AAAA')).toThrow();
    const enc = encryptToken('abc');
    process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64');
    expect(() => decryptToken(enc)).toThrow();
  });

  it('fails clearly when the key is missing or the wrong size', () => {
    delete process.env.ENCRYPTION_KEY;
    expect(() => encryptToken('x')).toThrow(/ENCRYPTION_KEY/);
    process.env.ENCRYPTION_KEY = Buffer.alloc(16).toString('base64');
    expect(() => encryptToken('x')).toThrow(/32 bytes/);
  });
});
