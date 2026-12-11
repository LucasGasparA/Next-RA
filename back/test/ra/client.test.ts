import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAllComplaints, RaError, refreshAccessToken } from '../../src/ra/client.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const mk = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: String(from + i) }));

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchAllComplaints', () => {
  it('paginates count=25 over 3 pages -> complete', async () => {
    const pages = [mk(0, 10), mk(10, 10), mk(20, 5)];
    const fetchMock = vi.fn(async () => json({ count: 25, data: pages.shift() }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await fetchAllComplaints('tok');
    expect(r.items).toHaveLength(25);
    expect(r.complete).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toContain('index=10&deleted=bool:false&offset=10&company=p1Btc0t8z6-PpaR3&order=created&orderType=desc');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(init.body).toBe('{"filtroModeracao":null,"filtroStatusDeAvaliacao":null}');
  });

  it('no count -> complete=false', async () => {
    const pages = [mk(0, 10), []];
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: pages.shift() })));
    const r = await fetchAllComplaints('tok');
    expect(r.items).toHaveLength(10);
    expect(r.complete).toBe(false);
  });

  it('repeated page stops and is partial', async () => {
    const fetchMock = vi.fn(async () => json({ count: 50, data: mk(0, 10) }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await fetchAllComplaints('tok');
    expect(r.items).toHaveLength(10);
    expect(r.complete).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('refreshAccessToken', () => {
  it('401 -> RaError with Python message prefix', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
    const err = await refreshAccessToken('r').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RaError);
    expect((err as Error).message).toContain('Falha ao renovar o token (401)');
    expect((err as Error).message).not.toContain('refresh_token.txt');
  });

  it('returns new tokens, falling back to the old refresh token', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ access_token: 'a' })));
    expect(await refreshAccessToken('old')).toEqual({ accessToken: 'a', refreshToken: 'old' });
  });
});
