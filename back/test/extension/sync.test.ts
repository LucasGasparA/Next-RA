import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const dir = (f: string) => readFileSync(fileURLToPath(new URL(`../../../extensao/${f}`, import.meta.url)), 'utf8');

type Result = { ok?: true; items?: Array<Record<string, unknown>>; complete?: boolean; error?: string; status?: number };
interface Deps {
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<Response>;
  pageTimeoutMs?: number;
  deadlineAt?: number;
  storage: { getItem: (k: string) => string | null };
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  waitMs?: number;
}
const mod: { exports: { fetchAllInPage?: (deps?: Deps) => Promise<Result> } } = { exports: {} };
new Function('module', dir('sync-logic.js'))(mod);
const fetchAllInPage = mod.exports.fetchAllInPage!;

const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (expSec: number) => `${b64url({ alg: 'RS256' })}.${b64url({ exp: expSec, azp: 'sitepublico' })}.sig`;
const validTk = jwt(NOW / 1000 + 3600);
const storageWith = (tk: string | null) => ({ getItem: (k: string) => (k === 'tk' ? tk : null) });
const json = (body: unknown, status = 201) => new Response(JSON.stringify(body), { status });

/** Fake RA API: `pages[n]` answers index=n*10. */
function fakeApi(pages: Array<{ count?: number | null; data: Array<Record<string, unknown>> }>, status = 201) {
  return vi.fn(async (url: string, _init: { method: string; headers: Record<string, string>; body: string }) => {
    const index = Number(new URL(url).searchParams.get('index'));
    return json(pages[index / 10] ?? { count: pages[0]?.count, data: [] }, status);
  });
}
const run = (fetch: Deps['fetch'], tk: string | null = validTk, extra: Partial<Deps> = {}) =>
  fetchAllInPage({ fetch, storage: storageWith(tk), now: () => NOW, sleep: async () => undefined, waitMs: 0, ...extra });

const ids = (r: Result) => (r.items ?? []).map((i) => i.id ?? i.legacyId);
const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: String(from + i) }));

describe('fetchAllInPage (extensão)', () => {
  it('faz a chamada igual à do site (URL, headers, corpo)', async () => {
    const f = fakeApi([{ count: 1, data: [{ id: 'x' }] }]);
    await run(f);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(
      'https://iosearch.reclameaqui.com.br/raichu-io-site-search-v1/complains/company?index=0&deleted=bool:false&offset=10&company=p1Btc0t8z6-PpaR3&order=created&orderType=desc',
    );
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Accept: 'application/json, text/plain, */*',
      'company-id': 'p1Btc0t8z6-PpaR3',
      realm: 'reclameaqui-company',
      Authorization: 'Bearer ' + validTk,
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body)).toEqual({ filtroModeracao: null, filtroStatusDeAvaliacao: null });
  });

  it('pagina pelo index até atingir count: complete=true', async () => {
    const f = fakeApi([{ count: 25, data: page(0, 10) }, { count: 25, data: page(10, 10) }, { count: 25, data: page(20, 5) }]);
    const r = await run(f);
    expect(r).toMatchObject({ ok: true, complete: true });
    expect(ids(r)).toEqual(page(0, 25).map((p) => p.id));
    expect(f.mock.calls.map((c) => new URL(c[0]).searchParams.get('index'))).toEqual(['0', '10', '20']);
  });

  it('remove duplicadas (id ou legacyId) e para numa página sem nada novo: complete=false', async () => {
    const f = fakeApi([
      { count: 50, data: [{ id: '1' }, { legacyId: 9 }, { id: '1' }] },
      { count: 50, data: [{ id: '1' }, { legacyId: 9 }] },
      { count: 50, data: [{ id: 'nunca' }] },
    ]);
    const r = await run(f);
    expect(ids(r)).toEqual(['1', 9]);
    expect(r.complete).toBe(false);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('página vazia encerra; sem count a coleta é parcial', async () => {
    const f = fakeApi([{ data: page(0, 10) }, { data: [] }]);
    const r = await run(f);
    expect(r).toMatchObject({ ok: true, complete: false });
    expect(ids(r)).toHaveLength(10);
  });

  it('nenhuma reclamação com count 0 é completa', async () => {
    const r = await run(fakeApi([{ count: 0, data: [] }]));
    expect(r).toEqual({ ok: true, items: [], complete: true });
  });

  it.each([
    ['sem tk', null],
    ['tk vazio', ''],
    ['tk vencido', jwt(NOW / 1000 - 10)],
    ['tk vencendo em 10 s', jwt(NOW / 1000 + 10)],
    ['tk que não é JWT', 'abc'],
  ])('%s -> not_logged_in sem chamar a API', async (_name, tk) => {
    const f = fakeApi([{ count: 1, data: [{ id: '1' }] }]);
    expect(await run(f, tk)).toEqual({ error: 'not_logged_in' });
    expect(f).not.toHaveBeenCalled();
  });

  it('aceita tk gravado entre aspas (JSON)', async () => {
    const r = await run(fakeApi([{ count: 1, data: [{ id: '1' }] }]), JSON.stringify(validTk));
    expect(r.ok).toBe(true);
  });

  it('espera o site renovar o token', async () => {
    let tk: string | null = null;
    const sleep = vi.fn(async () => {
      tk = validTk;
    });
    const r = await fetchAllInPage({
      fetch: fakeApi([{ count: 1, data: [{ id: '1' }] }]),
      storage: { getItem: () => tk },
      now: () => NOW,
      sleep,
      waitMs: 5000,
    });
    expect(r.ok).toBe(true);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it('erro HTTP vira {error:"http", status}; 401 vira not_logged_in; falha de rede vira network', async () => {
    expect(await run(fakeApi([{ data: [] }], 403))).toEqual({ error: 'http', status: 403 });
    expect(await run(fakeApi([{ data: [] }], 401))).toEqual({ error: 'not_logged_in' });
    expect(await run(vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))).toEqual({ error: 'network' });
  });

  it('página que não responde é abortada em pageTimeoutMs: timeout', async () => {
    const hung = vi.fn(
      (_url: string, init: { signal?: AbortSignal }) =>
        new Promise<Response>((_res, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))),
    );
    const r = await run(hung as unknown as Deps['fetch'], validTk, { pageTimeoutMs: 20, now: () => Date.now(), storage: storageWith(jwt(Date.now() / 1000 + 3600)) });
    expect(r).toEqual({ error: 'timeout' });
  });

  it('cada página leva um signal; prazo total vencido para a coleta com timeout', async () => {
    let t = NOW;
    const f = vi.fn(async (url: string, init: { signal?: AbortSignal }) => {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      t += 60_000; // cada página "leva" 1 min
      const index = Number(new URL(url).searchParams.get('index'));
      return json({ count: 1000, data: page(index, 10) });
    });
    const r = await run(f as unknown as Deps['fetch'], validTk, { now: () => t, deadlineAt: NOW + 150_000 });
    expect(r).toEqual({ error: 'timeout' });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('prazo já vencido: não chama a API', async () => {
    const f = fakeApi([{ count: 1, data: [{ id: '1' }] }]);
    expect(await run(f, validTk, { deadlineAt: NOW - 1 })).toEqual({ error: 'timeout' });
    expect(f).not.toHaveBeenCalled();
  });

  it('é autocontida (executeScript serializa só o código da função)', async () => {
    // Recria a função a partir do próprio texto, sem nada do escopo do arquivo.
    const rebuilt = new Function(`return (${fetchAllInPage.toString()})`)() as typeof fetchAllInPage;
    const r = await rebuilt({ fetch: fakeApi([{ count: 1, data: [{ id: '1' }] }]), storage: storageWith(validTk), now: () => NOW, waitMs: 0 });
    expect(r).toEqual({ ok: true, items: [{ id: '1' }], complete: true });
  });
});

describe('background: mensagens externas', () => {
  type Listener = (msg: unknown, sender: unknown, sendResponse: (r: unknown) => void) => boolean;
  function load(executeResult: unknown | (() => never), tabs: Array<Record<string, unknown>> = [{ id: 7, url: 'https://www.reclameaqui.com.br/area-da-empresa/x' }]) {
    let listener: Listener | null = null;
    const chrome = {
      runtime: {
        onMessageExternal: { addListener: (fn: Listener) => (listener = fn) },
        getManifest: () => JSON.parse(dir('manifest.json')),
        lastError: undefined,
      },
      tabs: {
        query: vi.fn(async () => tabs),
        create: vi.fn(async () => ({ id: 99, status: 'complete' })),
        get: vi.fn((_id: number, cb: (t: unknown) => void) => cb({ status: 'complete' })),
        remove: vi.fn((_id: number, cb?: () => void) => cb?.()),
        onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      scripting: {
        executeScript: vi.fn(async () => {
          if (typeof executeResult === 'function') (executeResult as () => never)();
          return [{ result: executeResult }];
        }),
      },
    };
    const importScripts = (...files: string[]) => {
      for (const f of files) new Function('module', 'chrome', dir(f).replace(/^(async )?function (\w+)/gm, 'globalThis.$2 = $2; $1function $2'))(undefined, chrome);
    };
    new Function('importScripts', 'chrome', dir('background.js'))(importScripts, chrome);
    const send = (msg: unknown, origin: string) =>
      new Promise<unknown>((resolve) => {
        listener!(msg, { origin }, resolve);
      });
    return { chrome, send };
  }

  it('manifest: só a permissão scripting, mesmo key/ID e as mesmas origens', () => {
    const m = JSON.parse(dir('manifest.json'));
    expect(m.permissions).toEqual(['scripting']);
    expect(m.host_permissions).toEqual(['https://*.reclameaqui.com.br/*']);
    expect(m.key).toMatch(/^MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAyeR4/);
    expect(m.externally_connectable.matches).toEqual(['https://nextra.up.railway.app/*', 'http://localhost/*']);
  });

  it('ping responde a versão 1.2', async () => {
    const { send } = load(null);
    expect(await send({ type: 'ping' }, 'https://nextra.up.railway.app')).toEqual({ ok: true, version: '1.2' });
  });

  it('sync de origem não permitida é recusado sem tocar em abas', async () => {
    const { send, chrome } = load({ ok: true, items: [], complete: true });
    expect(await send({ type: 'sync' }, 'https://evil.com')).toEqual({ ok: false });
    expect(chrome.tabs.query).not.toHaveBeenCalled();
    expect(chrome.scripting.executeScript).not.toHaveBeenCalled();
  });

  it('sync usa a aba do RA aberta (world MAIN) e não a fecha', async () => {
    const res = { ok: true, items: [{ id: '1' }], complete: true };
    const { send, chrome } = load(res);
    expect(await send({ type: 'sync' }, 'http://localhost:5173')).toEqual(res);
    expect(chrome.scripting.executeScript).toHaveBeenCalledWith(
      expect.objectContaining({ target: { tabId: 7 }, world: 'MAIN', args: [{ deadlineAt: expect.any(Number) }] }),
    );
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();
  });

  it('sem aba do RA: abre em segundo plano, busca e fecha a aba que abriu', async () => {
    vi.useFakeTimers();
    try {
      const res = { ok: true, items: [], complete: true };
      const { send, chrome } = load(res, []);
      const p = send({ type: 'sync' }, 'https://nextra.up.railway.app');
      await vi.runAllTimersAsync();
      expect(await p).toEqual(res);
      expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://www.reclameaqui.com.br/area-da-empresa/', active: false });
      expect(chrome.scripting.executeScript).toHaveBeenCalledWith(expect.objectContaining({ target: { tabId: 99 }, world: 'MAIN' }));
      expect(chrome.tabs.remove).toHaveBeenCalledWith(99, expect.any(Function));
    } finally {
      vi.useRealTimers();
    }
  });

  it('falha do script na aba que a extensão abriu (login/desafio/outro domínio) vira not_logged_in e a aba fecha', async () => {
    vi.useFakeTimers();
    try {
      const { send, chrome } = load(() => {
        throw new Error('Cannot access contents of the page');
      }, []);
      const p = send({ type: 'sync' }, 'https://nextra.up.railway.app');
      await vi.runAllTimersAsync();
      expect(await p).toEqual({ error: 'not_logged_in' });
      expect(chrome.tabs.remove).toHaveBeenCalledWith(99, expect.any(Function));
    } finally {
      vi.useRealTimers();
    }
  });
});
