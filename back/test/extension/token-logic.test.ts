import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// O arquivo é um script clássico (importScripts no service worker): avalia o texto com `module` falso.
const src = readFileSync(fileURLToPath(new URL('../../../extensao/token-logic.js', import.meta.url)), 'utf8');
const mod: { exports: { pickToken?: (r: unknown, at: unknown) => string | null; isAllowedOrigin?: (o: unknown) => boolean; senderOrigin?: (s: unknown) => string | null } } = { exports: {} };
new Function('module', src)(mod);
const pickToken = mod.exports.pickToken!;
const isAllowedOrigin = mod.exports.isAllowedOrigin!;
const senderOrigin = mod.exports.senderOrigin!;

const rec = (t: string | null, at: string) => ({ refresh_token: t, captured_at: at });
describe('pickToken', () => {
  it('entrega quando capturado depois do pedido', () => {
    expect(pickToken(rec('rt', '2026-01-01T00:00:10.000Z'), Date.parse('2026-01-01T00:00:05.000Z'))).toBe('rt');
  });
  it('aceita igual', () => {
    expect(pickToken(rec('rt', '2026-01-01T00:00:05.000Z'), Date.parse('2026-01-01T00:00:05.000Z'))).toBe('rt');
  });
  it('recusa token anterior ao pedido', () => {
    expect(pickToken(rec('rt', '2026-01-01T00:00:00.000Z'), Date.parse('2026-01-01T00:00:05.000Z'))).toBeNull();
  });
  it('sem registro, sem refresh_token ou datas inválidas', () => {
    expect(pickToken(undefined, 1)).toBeNull();
    expect(pickToken(rec(null, '2026-01-01T00:00:10.000Z'), 1)).toBeNull();
    expect(pickToken(rec('rt', 'x'), 1)).toBeNull();
    expect(pickToken(rec('rt', '2026-01-01T00:00:10.000Z'), 'abc')).toBeNull();
  });
});

describe('origem', () => {
  it('aceita produção e localhost com qualquer porta', () => {
    for (const o of ['https://nextra.up.railway.app', 'http://localhost', 'http://localhost:8080', 'http://localhost:5173'])
      expect(isAllowedOrigin(o)).toBe(true);
  });
  it('recusa o resto', () => {
    for (const o of ['https://evil.com', 'http://nextra.up.railway.app', 'https://nextra.up.railway.app.evil.com', 'http://localhost.evil.com', 'http://localhost:80a', null, undefined])
      expect(isAllowedOrigin(o)).toBe(false);
  });
  it('senderOrigin usa origin e cai para url', () => {
    expect(senderOrigin({ origin: 'http://localhost:1' })).toBe('http://localhost:1');
    expect(senderOrigin({ url: 'https://nextra.up.railway.app/x?y' })).toBe('https://nextra.up.railway.app');
    expect(senderOrigin({})).toBeNull();
    expect(senderOrigin(undefined)).toBeNull();
  });
});
