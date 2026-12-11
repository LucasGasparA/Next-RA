import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// O arquivo é um script clássico (importScripts no service worker): avalia o texto com `module` falso.
const src = readFileSync(fileURLToPath(new URL('../../../extensao/token-logic.js', import.meta.url)), 'utf8');
const mod: { exports: { pickToken?: (r: unknown, at: unknown) => string | null } } = { exports: {} };
new Function('module', src)(mod);
const pickToken = mod.exports.pickToken!;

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
