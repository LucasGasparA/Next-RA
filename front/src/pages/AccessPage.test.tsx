import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccessPage } from './AccessPage';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const list = {
  superAdmins: ['boss@x.com'],
  users: [
    { email: 'me@x.com', role: 'admin', addedBy: 'boss@x.com', addedAt: '2026-03-04T15:30:00.000Z', lastLogin: null },
    { email: 'ana@x.com', role: 'usuario', addedBy: 'me@x.com', addedAt: '2026-03-05T15:30:00.000Z', lastLogin: '2026-03-06T13:00:00.000Z' },
  ],
};

function setup(role = 'admin') {
  const calls: Array<{ url: string; body: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/me') return json({ email: 'me@x.com', name: 'Me', role });
      if (url === '/api/access' && init?.method === 'GET') return json(list);
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return json({ ok: true, ...list });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <AccessPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('AccessPage', () => {
  it('mostra super admin fixo, a própria linha como "você" e os detalhes', async () => {
    setup();
    expect(await screen.findByText('boss@x.com')).toBeInTheDocument();
    expect(screen.getByText('definido no servidor')).toBeInTheDocument();
    expect(screen.getByText('fixo')).toBeInTheDocument();
    expect(screen.getByText('você')).toBeInTheDocument();
    expect(screen.queryByLabelText('Permissão de me@x.com')).toBeNull();
    expect(screen.getByText(/por boss@x.com em 04\/03\/2026 12:30/)).toBeInTheDocument();
    expect(screen.getByText(/último login: 06\/03\/2026 10:00/)).toBeInTheDocument();
    expect(screen.getByText(/último login: nunca/)).toBeInTheDocument();
  });

  it('libera acesso e mostra a mensagem', async () => {
    const calls = setup();
    await screen.findByText('boss@x.com');
    await userEvent.type(screen.getByPlaceholderText('nome@empresa.com.br'), 'novo@x.com');
    await userEvent.click(screen.getByRole('button', { name: 'Liberar' }));
    expect(await screen.findByText('Acesso liberado. A pessoa já pode entrar com o Google.')).toBeInTheDocument();
    expect(calls).toEqual([{ url: '/api/access', body: { email: 'novo@x.com', role: 'usuario' } }]);
  });

  it('muda a permissão ao trocar o select', async () => {
    const calls = setup();
    await userEvent.selectOptions(await screen.findByLabelText('Permissão de ana@x.com'), 'admin');
    expect(await screen.findByText('Permissão atualizada.')).toBeInTheDocument();
    expect(calls).toEqual([{ url: '/api/access/role', body: { email: 'ana@x.com', role: 'admin' } }]);
  });

  it('remove só depois de confirmar no modal', async () => {
    const calls = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'Remover' }));
    expect(calls).toEqual([]);
    const dlg = document.querySelector('dialog[open]') as HTMLElement;
    await userEvent.click(within(dlg).getByRole('button', { name: 'Remover' }));
    expect(await screen.findByText('Acesso removido.')).toBeInTheDocument();
    expect(calls).toEqual([{ url: '/api/access/delete', body: { email: 'ana@x.com' } }]);
  });

  it('mostra o erro do servidor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/me') return json({ email: 'me@x.com', name: 'Me', role: 'admin' });
        if (init?.method === 'GET') return json(list);
        return json({ ok: false, error: 'Esse e-mail já tem acesso.' }, 400);
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AccessPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByText('boss@x.com');
    await userEvent.type(screen.getByPlaceholderText('nome@empresa.com.br'), 'ana@x.com');
    await userEvent.click(screen.getByRole('button', { name: 'Liberar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse e-mail já tem acesso.');
  });

  it('usuário comum vê a mensagem de falta de permissão', async () => {
    setup('usuario');
    expect(await screen.findByText('Você não tem permissão para acessar esta página.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('link', { name: /Voltar ao painel/ })).toHaveAttribute('href', '/'));
  });
});
