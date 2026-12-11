import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { setUnauthorizedHandler } from '../api';
import dashboardSep from '../test/fixtures/dashboard_sep.json';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type ExtHandler = (id: string, msg: { type: string }) => unknown;

interface Opts {
  demo?: boolean;
  extensionId?: string | null;
  /** null = sem extensão; `undefined` como resposta = nunca responde. */
  ext?: ExtHandler | null;
  ingestTotal?: number;
}

function setup({ demo = false, extensionId = 'ext-id', ext = null, ingestTotal = 184 }: Opts = {}) {
  const user = { email: 'a@b.com', name: 'A', role: 'usuario' };
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  let dashboardLoads = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url === '/api/me') return json(user);
      if (url === '/api/dashboard') {
        dashboardLoads++;
        return json({ data: dashboardSep, snapshots: [], hasData: true, demo, user });
      }
      if (url === '/api/config') return json({ raExtensionId: extensionId });
      if (url === '/api/ingest') return json({ ok: true, total_ativas: ingestTotal });
      if (url === '/api/refresh') return json({ ok: true, total_ativas: 20 });
      return json({ ok: true });
    }),
  );
  const sent: Array<{ id: string; msg: { type: string } }> = [];
  if (ext) {
    (window as unknown as { chrome: unknown }).chrome = {
      runtime: {
        sendMessage: (id: string, msg: { type: string }, cb: (r: unknown) => void) => {
          sent.push({ id, msg });
          const res = ext(id, msg);
          if (res !== undefined) setTimeout(() => cb(res), 0);
        },
      },
    };
  }
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
  return { calls, sent, dashboardLoads: () => dashboardLoads };
}

async function clickUpdate() {
  await userEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
  await userEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }));
}

const V12 = { ok: true, version: '1.2' };

const toastText = async (text: string) => expect(await screen.findByText(text)).toBeInTheDocument();

beforeEach(() => setUnauthorizedHandler(() => undefined));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as unknown as { chrome?: unknown }).chrome;
});

describe('Atualizar agora', () => {
  it('sem extensão: abre o modal com os passos de instalação e não chama /api/ingest', async () => {
    const { calls } = setup({ ext: null });
    await clickUpdate();
    const dialog = await waitFor(() => {
      const d = document.querySelector('dialog[open]');
      expect(d).not.toBeNull();
      return d!;
    });
    expect(dialog.querySelector('.panel-title')?.textContent).toBe('Instale a extensão do Next RA');
    expect(dialog.textContent).toContain('chrome://extensions');
    expect(dialog.textContent).toContain('Modo do desenvolvedor');
    expect(dialog.textContent).toContain('Carregar sem compactação');
    expect(dialog.querySelector('a')).toHaveAttribute('href', 'https://github.com/LucasGasparA/Next-RA/tree/main/extensao');
    expect(calls.some((c) => c.url === '/api/ingest')).toBe(false);
  });

  it('extensão instalada mas sem ID configurado no servidor também mostra a instalação', async () => {
    setup({ extensionId: null, ext: () => V12 });
    await clickUpdate();
    expect(await screen.findByText('Instale a extensão do Next RA')).toBeInTheDocument();
  });

  it('sucesso: manda os itens da extensão para /api/ingest, recarrega o painel e mostra o toast', async () => {
    const items = [{ id: '1', title: 'a' }, { legacyId: 2 }];
    const { calls, sent, dashboardLoads } = setup({
      ext: (_id, msg) => (msg.type === 'ping' ? { ok: true, version: '1.2' } : { ok: true, items, complete: true }),
    });
    await clickUpdate();
    await toastText('Atualizado: 184 reclamações');
    expect(sent.map((s) => [s.id, s.msg.type])).toEqual([
      ['ext-id', 'ping'],
      ['ext-id', 'sync'],
    ]);
    const ingest = calls.filter((c) => c.url === '/api/ingest');
    expect(ingest).toEqual([{ url: '/api/ingest', method: 'POST', body: { items, complete: true } }]);
    expect(dashboardLoads()).toBe(2);
  });

  it('mostra o progresso enquanto a extensão busca', async () => {
    let release: (() => void) | null = null;
    setup({
      ext: (_id, msg) => {
        if (msg.type === 'ping') return V12;
        return undefined; // responde depois
      },
    });
    // Captura o callback do sync para responder quando quisermos.
    const chrome = (window as unknown as { chrome: { runtime: { sendMessage: (...a: unknown[]) => void } } }).chrome;
    const orig = chrome.runtime.sendMessage;
    chrome.runtime.sendMessage = (id: unknown, msg: unknown, cb: unknown) => {
      if ((msg as { type: string }).type === 'sync') release = () => (cb as (r: unknown) => void)({ ok: true, items: [], complete: false });
      else orig(id, msg, cb);
    };
    await clickUpdate();
    expect(await screen.findAllByText('Atualizando a partir do Reclame Aqui…')).not.toHaveLength(0);
    await waitFor(() => expect(release).not.toBeNull());
    release!();
    await toastText('Atualizado: 184 reclamações');
    expect(screen.queryByRole('status', { name: /Atualizando/ })).toBeNull();
  });

  it.each([
    [{ error: 'not_logged_in' }, 'Faça login no Reclame Aqui (área da empresa) neste navegador e tente de novo.'],
    [{ error: 'http', status: 403 }, 'O Reclame Aqui recusou a busca (status 403). Tente de novo em instantes.'],
  ])('erro da extensão %j vira mensagem e não chama /api/ingest', async (res, message) => {
    const { calls } = setup({ ext: (_id, msg) => (msg.type === 'ping' ? V12 : res) });
    await clickUpdate();
    await toastText(message);
    expect(calls.some((c) => c.url === '/api/ingest')).toBe(false);
  });

  it('extensão que não responde em 3 min: mensagem de demora', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = setup({ ext: (_id, msg) => (msg.type === 'ping' ? V12 : undefined) });
    await clickUpdate();
    await waitFor(() => expect(screen.getAllByText('Atualizando a partir do Reclame Aqui…').length).toBeGreaterThan(0));
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000 + 10);
    await toastText('O Reclame Aqui demorou para responder. Tente de novo.');
    expect(calls.some((c) => c.url === '/api/ingest')).toBe(false);
  });

  it.each([
    ['1.1', { ok: true, version: '1.1' }],
    ['sem versão', { ok: true }],
  ])('extensão antiga (%s): modal pedindo para atualizar, sem sync', async (_n, ping) => {
    const { calls, sent } = setup({ ext: (_id, msg) => (msg.type === 'ping' ? ping : undefined) });
    await clickUpdate();
    expect(await screen.findByText('Atualize a extensão do Next RA')).toBeInTheDocument();
    expect(
      screen.getByText('Atualize a extensão: em chrome://extensions remova a antiga e carregue a pasta extensao (versão 1.2).'),
    ).toBeInTheDocument();
    expect(sent.map((s) => s.msg.type)).toEqual(['ping']);
    expect(calls.some((c) => c.url === '/api/ingest')).toBe(false);
  });

  it('versões novas passam (1.10 > 1.2, 2.0)', async () => {
    const { versionAtLeast } = await import('../lib/raExtension');
    expect(versionAtLeast('1.2', '1.2')).toBe(true);
    expect(versionAtLeast('1.10', '1.2')).toBe(true);
    expect(versionAtLeast('2.0', '1.2')).toBe(true);
    expect(versionAtLeast('1.1', '1.2')).toBe(false);
    expect(versionAtLeast('0', '1.2')).toBe(false);
  });

  it('timeout informado pela extensão usa a mesma mensagem de demora', async () => {
    setup({ ext: (_id, msg) => (msg.type === 'ping' ? V12 : { error: 'timeout' }) });
    await clickUpdate();
    await toastText('O Reclame Aqui demorou para responder. Tente de novo.');
  });

  it('dois cliques seguidos disparam um só sync', async () => {
    const { sent } = setup({ ext: (_id, msg) => (msg.type === 'ping' ? V12 : { ok: true, items: [], complete: false }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
    const btn = screen.getByRole('button', { name: 'Atualizar agora' });
    btn.click();
    btn.click();
    await toastText('Atualizado: 184 reclamações');
    expect(sent.filter((s) => s.msg.type === 'sync')).toHaveLength(1);
  });

  it('modo demo: usa /api/refresh, sem extensão', async () => {
    const { calls, sent } = setup({ demo: true, ext: null });
    await clickUpdate();
    await toastText('Atualizado: 20 reclamações');
    expect(calls.some((c) => c.url === '/api/refresh' && c.method === 'POST')).toBe(true);
    expect(calls.some((c) => c.url === '/api/config')).toBe(false);
    expect(sent).toEqual([]);
  });
});
