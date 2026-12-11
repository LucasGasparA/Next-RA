import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mutex } from '../../src/lib/mutex.js';
import { decryptToken } from '../../src/ra/tokenCrypto.js';
import { loadDb } from '../../src/repos/complaints.js';
import { getSetting, setSetting } from '../../src/repos/settings.js';
import { loadSnapshots } from '../../src/repos/snapshots.js';
import { applyNewToken, runRefreshCycle } from '../../src/services/refreshCycle.js';
import { encryptToken } from '../../src/ra/tokenCrypto.js';
import { truncateAll } from '../repos/helpers.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const now = new Date(2026, 8, 20, 10, 0, 0);

beforeEach(async () => {
  await truncateAll();
  process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64');
  delete process.env.RADAR_DEMO;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.RADAR_DEMO;
});

describe('runRefreshCycle', () => {
  it('rotated token is saved encrypted; complaints and snapshot are stored', async () => {
    await setSetting('refresh_token_enc', encryptToken('old'));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/auth/token')
          ? json({ access_token: 'acc', refresh_token: 'new' })
          : json({ count: 2, data: [{ id: '1', created: '2026-09-01T10:00:00' }, { id: '2', created: '2026-09-02T10:00:00' }] }),
      ),
    );
    const data = await runRefreshCycle(now);
    const enc = (await getSetting('refresh_token_enc'))!;
    expect(enc).not.toContain('new');
    expect(decryptToken(enc)).toBe('new');
    expect(data.total_active).toBe(2);
    expect(Object.keys((await loadDb()).complaints)).toEqual(['1', '2']);
    expect(await loadSnapshots()).toHaveLength(1);
  });

  it('missing token -> clear message', async () => {
    await expect(runRefreshCycle(now)).rejects.toThrow('Nenhum refresh_token configurado. Conecte ao Reclame Aqui.');
  });

  it('demo mode uses the fixture without token or network', async () => {
    process.env.RADAR_DEMO = '1';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const data = await runRefreshCycle(now);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(data.total_active).toBe(20);
    expect(await getSetting('refresh_token_enc')).toBeNull();
  });
});

describe('applyNewToken', () => {
  it('RA 400 -> returns message and the token is not left saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'bad' }, 400)));
    const msg = await applyNewToken('invalido', now);
    expect(msg).toContain('Falha ao renovar o token (400)');
    expect(await getSetting('refresh_token_enc')).toBeNull();
  });

  it('empty token is rejected; success returns null and keeps token', async () => {
    expect(await applyNewToken('', now)).toBe('Cole o refresh_token antes de continuar.');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/auth/token') ? json({ access_token: 'a' }) : json({ count: 0, data: [] }),
      ),
    );
    expect(await applyNewToken('good', now)).toBeNull();
    expect(decryptToken((await getSetting('refresh_token_enc'))!)).toBe('good');
  });

  it('demo mode does not save a token', async () => {
    process.env.RADAR_DEMO = '1';
    expect(await applyNewToken('x', now)).toBeNull();
    expect(await getSetting('refresh_token_enc')).toBeNull();
  });
});

describe('Mutex', () => {
  it('serializes and survives a rejected task', async () => {
    const m = new Mutex();
    const order: string[] = [];
    const a = m.run(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push('a');
      throw new Error('boom');
    });
    const b = m.run(async () => {
      order.push('b');
      return 1;
    });
    await expect(a).rejects.toThrow('boom');
    expect(await b).toBe(1);
    expect(order).toEqual(['a', 'b']);
  });
});
