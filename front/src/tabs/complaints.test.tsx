import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setUnauthorizedHandler } from '../api';
import { ReportModal } from '../components/ReportModal';
import { SettingsModal } from '../components/SettingsModal';
import { ToastProvider } from '../components/Toast';
import {
  buildExportUrl,
  createdFmt,
  originSummary,
  paginationItems,
  shortTitle,
} from '../lib/complaints';
import sep from '../test/fixtures/dashboard_sep.json';
import type { DashboardData } from '../types';
import { ComplaintsTab } from './ComplaintsTab';

const data = sep as unknown as DashboardData;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type Handler = (url: string, body: unknown) => Response | Promise<Response>;

function mockFetch(handler: Handler = () => json({ ok: true })) {
  const calls: Array<{ url: string; body: unknown }> = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body });
    return handler(url, body);
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

function setup(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, 'invalidateQueries');
  const utils = render(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
  return { ...utils, qc, invalidate };
}

const text = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const bodyRows = (c: HTMLElement) => [...c.querySelectorAll('#rcTableBody tr')];
const titles = (c: HTMLElement) => bodyRows(c).map((tr) => text(tr.querySelector('.title-cell')));
const toasts = () => [...document.querySelectorAll('.toast')].map((t) => `${t.className}|${t.textContent}`);

setUnauthorizedHandler(() => undefined);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('regras da tabela', () => {
  it('resumo das origens', () => {
    expect(originSummary([])).toBe('Sem tag');
    expect(originSummary(['CSM'])).toBe('CSM');
    expect(originSummary(['CSM', 'Aluno'])).toBe('2 origens');
  });
  it('data e título como o Python', () => {
    expect(createdFmt('2026-09-18T10:15:00')).toBe('18/09/2026 10:15');
    expect(createdFmt('2026-08-20')).toBe('20/08/2026 00:00');
    expect(createdFmt('')).toBe('');
    expect(createdFmt('ontem')).toBe('ontem');
    const long = 'x'.repeat(61);
    expect(shortTitle(long)).toBe('x'.repeat(57) + '…');
    expect(shortTitle('x'.repeat(60))).toBe('x'.repeat(60));
  });
  it('paginação com reticências', () => {
    const labels = (p: number, n: number) =>
      paginationItems(p, n).map((i) => (i.kind === 'ellipsis' ? '…' : (i.active ? '[' : '') + i.label + (i.active ? ']' : '')));
    expect(paginationItems(1, 1)).toEqual([]);
    expect(labels(1, 2)).toEqual(['‹', '[1]', '2', '›']);
    expect(labels(10, 20)).toEqual(['‹', '1', '…', '7', '8', '9', '[10]', '11', '12', '13', '…', '20', '›']);
    expect(labels(1, 9)).toEqual(['‹', '[1]', '2', '3', '4', '5', '6', '7', '…', '9', '›']);
  });
});

describe('aba Reclamações', () => {
  it('pagina de 15 em 15 e mostra a contagem', async () => {
    mockFetch();
    const { container } = setup(<ComplaintsTab data={data} />);
    expect(text(container.querySelector('#rcFilterCount'))).toBe('21 reclamação(ões) · página 1 de 2');
    expect(bodyRows(container)).toHaveLength(15);
    const pag = container.querySelector('#rcPagination')!;
    expect([...pag.children].map(text)).toEqual(['‹', '1', '2', '›']);
    await userEvent.click(within(pag as HTMLElement).getByRole('button', { name: '2' }));
    expect(text(container.querySelector('#rcFilterCount'))).toBe('21 reclamação(ões) · página 2 de 2');
    expect(bodyRows(container)).toHaveLength(6);
    expect(titles(container)[5]).toBe('Resolvido rápido, equipe muito atenciosa');
  });

  it('filtros reduzem as linhas e voltam para a página 1', async () => {
    mockFetch();
    const { container } = setup(<ComplaintsTab data={data} />);
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.change(container.querySelector('#rcFilterOrigem')!, { target: { value: 'Aluno' } });
    expect(text(container.querySelector('#rcFilterCount'))).toBe('3 reclamação(ões) · página 1 de 1');
    expect(container.querySelector('#rcPagination')!.children).toHaveLength(0);
    expect(titles(container)).toEqual([
      'Demora no suporte técnico para liberar acesso',
      'Problema resolvido rapidamente pelo CSM',
      'Reclamação manual com nota',
    ]);

    fireEvent.change(container.querySelector('#rcFilterResponsavel')!, { target: { value: 'Carla' } });
    expect(titles(container)).toEqual(['Problema resolvido rapidamente pelo CSM']);

    fireEvent.change(container.querySelector('#rcFilterOrigem')!, { target: { value: '' } });
    fireEvent.change(container.querySelector('#rcFilterResponsavel')!, { target: { value: '' } });
    fireEvent.change(container.querySelector('#rcFilterStatus')!, { target: { value: 'PENDING' } });
    expect(text(container.querySelector('#rcFilterCount'))).toBe('3 reclamação(ões) · página 1 de 1');

    fireEvent.change(container.querySelector('#rcFilterStatus')!, { target: { value: '' } });
    fireEvent.change(container.querySelector('#rcFilterTitle')!, { target: { value: '  COBRANÇA ' } });
    expect(text(container.querySelector('#rcFilterCount'))).toBe('2 reclamação(ões) · página 1 de 1');

    fireEvent.change(container.querySelector('#rcFilterTitle')!, { target: { value: 'nada disso' } });
    expect(text(container.querySelector('#rcFilterCount'))).toBe('Nenhuma reclamação encontrada com esses filtros.');
    expect(bodyRows(container)).toHaveLength(0);
  });

  it('opções de status do filtro em ordem de código, com rótulos', () => {
    mockFetch();
    const { container } = setup(<ComplaintsTab data={data} />);
    const opts = [...container.querySelectorAll('#rcFilterStatus option')].map((o) => `${o.getAttribute('value')}=${o.textContent}`);
    expect(opts).toEqual([
      '=Todos os status',
      'ANSWERED=Respondida',
      'FINISHED=Finalizada',
      'FINISHED_NOT_EVALUATED=Finalizada (sem avaliação)',
      'Moderada=Moderada',
      'PENDING=Pendente',
    ]);
  });

  it('seletor de origem envia a lista marcada e invalida o painel', async () => {
    const calls = mockFetch();
    const { container, invalidate } = setup(<ComplaintsTab data={data} />);
    const btn = container.querySelector('[data-picker-id="op-9000002"]') as HTMLButtonElement;
    expect(text(btn)).toBe('2 origens');
    await userEvent.click(btn);
    const menu = document.querySelector('.origin-picker-menu[data-for="op-9000002"]') as HTMLElement;
    expect(menu.parentElement).toBe(document.body);
    expect([...menu.querySelectorAll('input:checked')].map((i) => (i as HTMLInputElement).value)).toEqual(['CSM', 'Aluno']);
    await userEvent.click(within(menu).getByLabelText('Suporte Técnico'));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ url: '/api/tag', body: { id: '9000002', tags: ['Suporte Técnico', 'CSM', 'Aluno'] } });
    expect(text(btn)).toBe('3 origens');
    await waitFor(() => expect(toasts()).toContain('toast toast--ok|Origem salva'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    // clique fora fecha
    await userEvent.click(document.body);
    expect(document.querySelector('.origin-picker-menu')).toBeNull();
  });

  it('erro ao salvar origem mostra o texto do servidor', async () => {
    mockFetch(() => json({ ok: false, error: 'reclamação não encontrada' }, 404));
    const { container } = setup(<ComplaintsTab data={data} />);
    await userEvent.click(container.querySelector('[data-picker-id="op-9000001"]')!);
    await userEvent.click(within(document.querySelector('.origin-picker-menu') as HTMLElement).getByLabelText('CSM'));
    await waitFor(() => expect(toasts()).toContain('toast toast--error|Erro ao salvar origem: reclamação não encontrada'));
  });

  it('motivo e responsável salvam com os toasts do Python', async () => {
    const calls = mockFetch();
    const { container, invalidate } = setup(<ComplaintsTab data={data} />);
    const first = bodyRows(container)[0]!;
    const [resp, motivo] = [...first.querySelectorAll('select.tag-select')] as HTMLSelectElement[];
    expect(resp!.value).toBe('Ana');
    expect(motivo!.value).toBe('Cobrança');
    fireEvent.change(motivo!, { target: { value: 'Acesso' } });
    await waitFor(() => expect(toasts()).toContain('toast toast--ok|Motivo salvo: Acesso'));
    fireEvent.change(resp!, { target: { value: '' } });
    await waitFor(() => expect(toasts()).toContain('toast toast--ok|Responsável removido'));
    expect(calls).toEqual([
      { url: '/api/categoria', body: { id: '9000001', categoria: 'Acesso' } },
      { url: '/api/responsavel', body: { id: '9000001', responsavel: null } },
    ]);
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('adicionar reclamação: erro de validação do servidor aparece no modal', async () => {
    const calls = mockFetch(() => json({ ok: false, error: 'Nota precisa estar entre 0 e 10.' }, 400));
    const { container } = setup(<ComplaintsTab data={data} />);
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar reclamação' }));
    const dlg = document.querySelector('dialog[open]') as HTMLElement;
    expect(text(dlg.querySelector('.panel-title'))).toBe('Adicionar reclamação manual');
    const err = dlg.querySelector('#addComplaintError') as HTMLElement;
    expect(err.hidden).toBe(true);
    await userEvent.type(dlg.querySelector('#addCTitle')!, 'Nova');
    fireEvent.change(dlg.querySelector('#addCStatus')!, { target: { value: 'Moderada' } });
    fireEvent.change(dlg.querySelector('#addCCreated')!, { target: { value: '2026-09-01' } });
    fireEvent.change(dlg.querySelector('#addCScore')!, { target: { value: '11' } });
    await userEvent.click(within(dlg).getByLabelText('CSM'));
    await userEvent.click(within(dlg).getByLabelText('Produto'));
    await userEvent.click(within(dlg).getByLabelText('Resolvida'));
    fireEvent.submit(dlg.querySelector('form')!);
    await waitFor(() => expect(err.hidden).toBe(false));
    expect(text(err)).toBe('Nota precisa estar entre 0 e 10.');
    expect(calls[0]).toEqual({
      url: '/api/complaints/manual',
      body: {
        title: 'Nova',
        status: 'Moderada',
        created: '2026-09-01',
        origins: ['CSM', 'Produto'],
        categoria: '',
        responsavel: '',
        score: '11',
        solved: true,
        deal_again: false,
      },
    });
    expect(container.querySelector('dialog[open]')).not.toBeNull();
  });

  it('adicionar reclamação com sucesso fecha, avisa e invalida', async () => {
    mockFetch();
    const { invalidate } = setup(<ComplaintsTab data={data} />);
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar reclamação' }));
    const dlg = document.querySelector('dialog[open]') as HTMLElement;
    expect((dlg.querySelector('#addCCreated') as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await userEvent.type(dlg.querySelector('#addCTitle')!, 'Nova');
    fireEvent.submit(dlg.querySelector('form')!);
    await waitFor(() => expect(toasts()).toContain('toast toast--ok|Reclamação adicionada com sucesso.'));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  it('exportar monta a URL a partir do formulário', async () => {
    mockFetch();
    const hrefs: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      hrefs.push(this.getAttribute('href') ?? '');
    });
    setup(<ComplaintsTab data={data} />);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar' }));
    const dlg = document.querySelector('dialog[open]') as HTMLElement;
    fireEvent.change(dlg.querySelector('#expStart')!, { target: { value: '2026-08-01' } });
    fireEvent.change(dlg.querySelector('#expEnd')!, { target: { value: '2026-08-31' } });
    fireEvent.change(dlg.querySelector('#expStatus')!, { target: { value: 'FINISHED' } });
    fireEvent.change(dlg.querySelector('#expOrigem')!, { target: { value: 'Suporte Técnico' } });
    await userEvent.click(within(dlg).getByLabelText('CSV (Excel)'));
    fireEvent.submit(dlg.querySelector('form')!);
    expect(hrefs).toEqual(['/api/export/complaints?start=2026-08-01&end=2026-08-31&status=FINISHED&origem=Suporte+T%C3%A9cnico&format=csv']);
    expect(document.querySelector('dialog[open]')).toBeNull();
    // padrão: PDF sem filtros
    expect(buildExportUrl({ start: '', end: '', status: '', origem: '', categoria: '', responsavel: '', format: 'pdf' })).toBe(
      '/api/export/complaints?format=pdf',
    );
  });

  it('painel Origem interna fica na aba', () => {
    mockFetch();
    const { container } = setup(<ComplaintsTab data={data} />);
    const panel = container.querySelector('.panel')!;
    expect(text(panel.querySelector('.panel-title'))).toBe('Origem interna');
    expect([...panel.querySelectorAll('.origin-label')].map(text)).toEqual([
      'Sem tag',
      'Aluno',
      'CSM',
      'Produto',
      'Suporte Técnico',
      'Comercial',
    ]);
  });
});

describe('modal Configurações', () => {
  it('excluir item em uso mostra o erro do servidor (toast e no modal)', async () => {
    const calls = mockFetch(() => json({ ok: false, error: '2 reclamação(ões) usam isso — reatribua antes de excluir.' }, 400));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    setup(<SettingsModal data={data} open onClose={() => undefined} />);
    const row = (document.querySelector('#settingsTags .settings-row:nth-child(2)') as HTMLElement)!;
    expect((row.querySelector('input') as HTMLInputElement).value).toBe('CSM');
    await userEvent.click(within(row).getByRole('button', { name: 'Excluir' }));
    expect(window.confirm).toHaveBeenCalledWith('Excluir "CSM"? Essa ação não pode ser desfeita.');
    const msg = '2 reclamação(ões) usam isso — reatribua antes de excluir.';
    await waitFor(() => expect(toasts()).toContain('toast toast--error|' + msg));
    expect(text(document.querySelector('#settingsError'))).toBe(msg);
    expect(calls).toEqual([{ url: '/api/tags/delete', body: { name: 'CSM' } }]);
  });

  it('renomear envia old/new e invalida; nome igual não chama', async () => {
    const calls = mockFetch();
    const { invalidate } = setup(<SettingsModal data={data} open onClose={() => undefined} />);
    const row = document.querySelector('#settingsCategorias .settings-row') as HTMLElement;
    const input = row.querySelector('input') as HTMLInputElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Salvar' }));
    expect(calls).toHaveLength(0);
    await userEvent.clear(input);
    await userEvent.type(input, ' Financeiro ');
    await userEvent.click(within(row).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['dashboard'] }));
    expect(calls).toEqual([{ url: '/api/categorias/rename', body: { old: 'Cobrança', new: 'Financeiro' } }]);
  });

  it('erro ao renomear mostra o texto do servidor', async () => {
    mockFetch(() => json({ ok: false, error: 'Já existe um item com esse nome.' }, 400));
    setup(<SettingsModal data={data} open onClose={() => undefined} />);
    const row = document.querySelector('#settingsResponsaveis .settings-row') as HTMLElement;
    const input = row.querySelector('input') as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, 'Bruno');
    await userEvent.click(within(row).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(toasts()).toContain('toast toast--error|Já existe um item com esse nome.'));
  });

  it('status nativos ficam travados e o novo status vai para /api/statuses', async () => {
    const calls = mockFetch();
    setup(<SettingsModal data={data} open onClose={() => undefined} />);
    const locked = [...document.querySelectorAll('#settingsStatuses .settings-row--locked')].map((r) =>
      [...r.children].map(text).join(' | '),
    );
    expect(locked).toEqual([
      'Pendente | da API do RA',
      'Respondida | da API do RA',
      'Finalizada | da API do RA',
      'Finalizada (sem avaliação) | da API do RA',
      'Em tratamento | da API do RA',
    ]);
    const input = document.querySelector('#newStatusesInput') as HTMLInputElement;
    await userEvent.type(input, 'Em recurso{Enter}');
    await waitFor(() => expect(calls).toEqual([{ url: '/api/statuses', body: { name: 'Em recurso' } }]));
    await waitFor(() => expect(input.value).toBe(''));
  });
});

describe('modal Relatório', () => {
  it('busca o markdown e copia com navigator.clipboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('# Relatório\n- item', { status: 200, headers: { 'Content-Type': 'text/markdown' } })),
    );
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    setup(<ReportModal open onClose={() => undefined} />);
    const out = document.querySelector('#reportModalOutput') as HTMLTextAreaElement;
    expect(out.placeholder).toBe('Carregando...');
    await waitFor(() => expect(out.value).toBe('# Relatório\n- item'));
    expect(fetch).toHaveBeenCalledWith('/api/report/markdown', expect.anything());
    const btn = document.querySelector('#reportModalCopy') as HTMLButtonElement;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await act(async () => {
        btn.click();
      });
      expect(writeText).toHaveBeenCalledWith('# Relatório\n- item');
      expect(btn.textContent).toBe('Copiado!');
      await act(async () => {
        vi.advanceTimersByTime(1800);
      });
      expect(btn.textContent).toBe('Copiar');
    } finally {
      vi.useRealTimers();
    }
  });

  it('erro HTTP aparece no modal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    setup(<ReportModal open onClose={() => undefined} />);
    await waitFor(() => expect(text(document.querySelector('#reportModalError'))).toBe('Erro ao gerar relatório: Error: HTTP 500'));
  });
});
