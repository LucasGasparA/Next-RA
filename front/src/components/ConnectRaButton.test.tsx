import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectRaButton } from './ConnectRaButton';
import { ToastProvider } from './Toast';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type Handler = (id: string, msg: { type: string }) => unknown;

function setup(handler: Handler | null, tokenStatus = 200) {
  const posts: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/config') return json({ raExtensionId: 'abc' });
      posts.push(JSON.parse(String(init?.body)));
      return tokenStatus === 200 ? json({ ok: true }) : json({ ok: false, error: 'Token inválido.' }, tokenStatus);
    }),
  );
  if (handler) {
    (window as unknown as { chrome: unknown }).chrome = {
      runtime: {
        sendMessage: (id: string, msg: { type: string }, cb: (r: unknown) => void) => {
          const res = handler(id, msg);
          setTimeout(() => cb(res), 0);
        },
      },
    };
  }
  const onConnected = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <ConnectRaButton onConnected={onConnected} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { posts, onConnected };
}

beforeEach(() => {
  vi.stubGlobal('open', vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (window as unknown as { chrome?: unknown }).chrome;
});

describe('ConnectRaButton', () => {
  it('sem extensão mostra os passos de instalação', async () => {
    setup(null);
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    expect(await screen.findByText(/Carregar sem compactação/)).toBeInTheDocument();
    expect(screen.getByText(/chrome:\/\/extensions/)).toBeInTheDocument();
  });

  it('com extensão: espera, recebe o token, salva e avisa', async () => {
    let polls = 0;
    const { posts, onConnected } = setup((_id, msg) => {
      if (msg.type === 'ping') return { ok: true, version: '1.1' };
      polls += 1;
      return { refresh_token: polls >= 2 ? 'rt-123' : null };
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    expect(await screen.findByText('Aguardando login no Reclame Aqui…')).toBeInTheDocument();
    expect(window.open).toHaveBeenCalledWith('https://www.reclameaqui.com.br/', '_blank');
    expect(await screen.findByText('Conectado ao Reclame Aqui', undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(posts).toEqual([{ refresh_token: 'rt-123' }]);
    expect(onConnected).toHaveBeenCalled();
  });

  it('mostra o erro do servidor quando o token é recusado', async () => {
    setup((_id, msg) => (msg.type === 'ping' ? { ok: true } : { refresh_token: 'ruim' }), 400);
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Token inválido.');
  });

  it('esgota o tempo sem token', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup((_id, msg) => (msg.type === 'ping' ? { ok: true } : { refresh_token: null }));
    await user.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    await screen.findByText('Aguardando login no Reclame Aqui…');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 5000);
    });
    expect(await screen.findByText('Não recebi o token a tempo. Tente conectar de novo.')).toBeInTheDocument();
  });

  it('cancelar com a resposta da extensão já a caminho não salva nem avisa', async () => {
    let release: (() => void) | null = null;
    const { posts, onConnected } = setup((_id, msg) => (msg.type === 'ping' ? { ok: true } : { refresh_token: 'rt-late' }));
    const cb = (window as unknown as { chrome: { runtime: { sendMessage: (...a: unknown[]) => void } } }).chrome.runtime;
    const orig = cb.sendMessage;
    cb.sendMessage = (id: unknown, msg: unknown, done: unknown) => {
      if ((msg as { type: string }).type === 'getToken') {
        release = () => (done as (r: unknown) => void)({ refresh_token: 'rt-late' });
        return;
      }
      orig(id, msg, done);
    };
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await vi.waitFor(() => expect(release).not.toBeNull());
    release!();
    await new Promise((r) => setTimeout(r, 50));
    expect(posts).toEqual([]);
    expect(onConnected).not.toHaveBeenCalled();
    expect(screen.queryByText('Conectado ao Reclame Aqui')).toBeNull();
  });

  it('o link de instalação aponta para o README no GitHub', async () => {
    setup(null);
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    const a = await screen.findByRole('link', { name: 'repositório' });
    expect(a).toHaveAttribute('href', 'https://github.com/LucasGasparA/Next-RA/tree/main/extensao');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('cancelar volta ao botão', async () => {
    setup((_id, msg) => (msg.type === 'ping' ? { ok: true } : { refresh_token: null }));
    await userEvent.click(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('button', { name: 'Conectar ao Reclame Aqui' })).toBeInTheDocument();
  });
});
