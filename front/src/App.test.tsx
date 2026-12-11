import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { setUnauthorizedHandler } from './api';
import dashboardSep from './test/fixtures/dashboard_sep.json';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockApi(role: 'super' | 'admin' | 'usuario', extra: Record<string, unknown> = {}) {
  const user = { email: 'a@b.com', name: 'A', role };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/me') return json(user);
      if (url === '/api/dashboard') return json({ data: dashboardSep, snapshots: [], hasData: true, demo: false, user, ...extra });
      return json({ ok: true });
    }),
  );
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => setUnauthorizedHandler(() => undefined));
afterEach(() => vi.unstubAllGlobals());

describe('LoginPage', () => {
  const cases: Array<[string, string]> = [
    ['not_allowed', 'Esse e-mail não tem acesso ao Next RA. Peça pra um admin liberar.'],
    ['revoked', 'Seu acesso foi removido.'],
    ['state', 'A sessão de login expirou. Tente de novo.'],
    ['google', 'Não consegui confirmar o login com o Google. Tente de novo.'],
    ['unverified', 'O e-mail dessa conta Google não está verificado.'],
    ['config', 'Login com Google não está configurado no servidor.'],
  ];
  it.each(cases)('mostra a mensagem de ?error=%s', (code, text) => {
    renderAt(`/login?error=${code}`);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Entrar com Google/ })).toHaveAttribute('href', '/auth/google');
  });

  it('sem erro não mostra mensagem', () => {
    renderAt('/login');
    expect(document.querySelector('.auth-error')).toBeNull();
  });
});

describe('guarda de rota', () => {
  it('401 em /api/me leva para /login', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: false, error: 'Não autenticado.' }, 401)));
    const { container } = renderAt('/');
    // Em produção o handler de 401 navega; aqui o App instala o seu próprio.
    await waitFor(() => expect(screen.getByRole('link', { name: /Entrar com Google/ })).toBeInTheDocument());
    expect(container.querySelector('.dock')).toBeNull();
  });
});

describe('erro de carregamento', () => {
  it.each(['/api/me', '/api/dashboard'])('500 em %s mostra o erro e "Tentar novamente" recarrega', async (failing) => {
    const user = { email: 'a@b.com', name: 'A', role: 'usuario' };
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === failing && fail) return json({ ok: false, error: 'Erro interno.' }, 500);
        if (url === '/api/me') return json(user);
        if (url === '/api/dashboard') return json({ data: dashboardSep, snapshots: [], hasData: true, demo: false, user });
        return json({ ok: true });
      }),
    );
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os dados.');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('button', { name: 'Mais opções' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('erro de rede em /api/me também mostra o erro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    renderAt('/');
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('menu kebab', () => {
  it('usuário comum não vê Acessos e permissões nem Trocar token', async () => {
    mockApi('usuario');
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
    expect(await screen.findByText('a@b.com · Usuário')).toBeInTheDocument();
    expect(screen.queryByText('Acessos e permissões')).toBeNull();
    expect(screen.queryByText('Trocar token')).toBeNull();
    expect(screen.getByText('Sair')).toBeInTheDocument();
    expect(screen.getByText('Atualizar agora')).toBeInTheDocument();
  });

  it('admin vê Acessos e permissões; ninguém vê Trocar token', async () => {
    mockApi('admin');
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
    expect(await screen.findByText('a@b.com · Admin')).toBeInTheDocument();
    expect(screen.getByText('Acessos e permissões')).toBeInTheDocument();
    expect(screen.queryByText('Trocar token')).toBeNull();
    expect(screen.getByText('Atualizar agora')).toBeInTheDocument();
  });

  it('ordem do Python e Configurações abre o modal', async () => {
    mockApi('usuario');
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Mais opções' }));
    const menu = document.querySelector('.kebab-menu')!;
    const items = [...menu.querySelectorAll(':scope > button')].map((b) => b.textContent);
    expect(items).toEqual(['Mudar para tema claro', 'Atualizar agora', 'Gerar relatório', 'Configurações']);
    await userEvent.click(screen.getByText('Configurações'));
    expect(document.querySelector('.kebab-menu')).toBeNull();
    expect(document.querySelector('dialog[open] .panel-title')?.textContent).toBe('Configurações');
  });
});

describe('dock', () => {
  it('persiste a aba em localStorage nextRaTab', async () => {
    mockApi('admin');
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: 'RA1000' }));
    expect(localStorage.getItem('nextRaTab')).toBe('ra1000');
  });

  it.each(['usuario', 'admin'] as const)('sem dados (%s) mostra o estado vazio com o menu disponível', async (role) => {
    mockApi(role, { hasData: false });
    renderAt('/');
    expect(
      await screen.findByText(
        'Ainda não há dados. Clique em ⋮ → Atualizar agora (precisa da extensão do Next RA e do Reclame Aqui logado neste navegador).',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mais opções' })).toBeInTheDocument();
    expect(document.querySelector('.tab-panel')).toBeNull();
  });

  it('/setup não existe mais: volta para o painel', async () => {
    mockApi('admin');
    renderAt('/setup');
    expect(await screen.findByRole('button', { name: 'Mais opções' })).toBeInTheDocument();
  });
});
