import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { BreakdownList } from '../components/BreakdownList';
import { ArTrendChart } from '../components/ArTrendChart';
import { HeroStrip, StatusLine } from '../components/DashboardChrome';
import { brNum, fmt, fmtMa, pyFixed, scoreColor } from '../lib/format';
import sep from '../test/fixtures/dashboard_sep.json';
import type { DashboardData, Snapshot } from '../types';
import { Delta, GeneralTab } from './GeneralTab';
import { MonthlyTab } from './MonthlyTab';
import { Ra1000Tab } from './Ra1000Tab';
import { VolumeTab } from './VolumeTab';

const data = sep as unknown as DashboardData;

const snap = (date: string, ar: number | null, label: string | null): Snapshot => ({
  date,
  at: `${date}T10:00:00`,
  ar,
  ma: null,
  ir: null,
  is_pct: null,
  in_pct: null,
  label,
  label_color: null,
  window_start: null,
  window_end: null,
  n_evaluated: null,
  total: null,
});

const SNAPS: Snapshot[] = [
  snap('2026-09-17', 7.1, 'Boa'),
  snap('2026-09-18', null, null),
  snap('2026-09-19', 6.955, 'Regular'),
  snap('2026-09-20', 7.08, 'Boa'),
];

const text = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** Texto de uma linha de tabela com as células separadas por espaço. */
const row = (tr: Element | null): string => (tr ? [...tr.children].map(text).join(' ') : '');

describe('format', () => {
  it('fmt imita f"{v}{suffix}" do Python', () => {
    expect(fmt(100, '%')).toBe('100.0%');
    expect(fmt(77.78, '%')).toBe('77.78%');
    expect(fmt(null, '%')).toBe('—');
    expect(fmt(9, '', true)).toBe('9');
  });
  it('MA int x float vem do critério do RA1000', () => {
    const mar = data.monthly[0]!;
    expect(fmtMa(mar)).toBe('9');
    expect(fmtMa(data.ar)).toBe('6.88');
  });
  it('pyFixed e brNum arredondam como o Python', () => {
    expect(pyFixed(6.955, 2)).toBe('6.96');
    expect(pyFixed(2.675, 2)).toBe('2.67');
    expect(brNum(3.125, 2)).toBe('3,12');
    expect(brNum(null)).toBe('—');
  });
  it('scoreColor bate com o golden do Python', () => {
    expect(scoreColor(null)).toBe('#8B7FA3');
    expect(scoreColor(0)).toBe('#FF6B6D');
    expect(scoreColor(2.5)).toBe('#CE8675');
    expect(scoreColor(7.25)).toBe('#72B983');
    expect(scoreColor(10)).toBe('#3DD68C');
  });
});

describe('linha de status e faixa do AR', () => {
  const now = (day: number, hour = 12) => ({ year: 2026, month: 9, day, hour, minute: 0, second: 0 });

  it('mostra atualização, ativas e desativadas', () => {
    const { container } = render(<StatusLine data={data} now={now(20)} />);
    expect(text(container.querySelector('.status-line'))).toBe(
      'Atualizado às 20/09/2026 às 12:00 · 21 ativas · 1 desativadas (histórico)',
    );
  });
  it('avisa quando o dado tem 1 dia ou mais', () => {
    const { container } = render(<StatusLine data={data} now={now(21, 13)} />);
    expect(text(container.querySelector('.pill'))).toBe('atualize os dados — 1d sem atualizar');
  });
  it('marca desatualizado a partir de 72h', () => {
    const { container } = render(<StatusLine data={data} now={now(25, 9)} />);
    expect(text(container.querySelector('.pill'))).toBe('dado desatualizado há 4d');
  });

  it('hero com AR, faixa, janela e KPIs', () => {
    const { container } = render(<HeroStrip data={data} />);
    const hero = container.querySelector('.hero-ar')!;
    expect(text(hero.querySelector('.value'))).toBe('7.08');
    expect(text(hero.querySelector('.label'))).toContain('AR · janela oficial (Mar/26–Ago/26)');
    expect(text(hero.querySelector('.window'))).toBe(
      'Boa · defasagem de 1 mês(es) (não conta o mês corrente)',
    );
    const kpis = container.querySelectorAll('.kpi');
    expect(text(kpis[0]!.querySelector('.value'))).toBe('6.88');
    expect(text(kpis[0]!.querySelector('.sub'))).toBe('13 de 18 avaliadas na janela');
    expect(text(kpis[1]!.querySelector('.value'))).toBe('77.78%');
    expect(text(kpis[2]!.querySelector('.value'))).toBe('84.62% · 46.15%');
    expect(screen.getByText(/Média das notas de 0 a 10/)).toHaveClass('bubble');
  });
});

describe('Visão geral', () => {
  it('projeção: AR hoje x virada, variação e componentes', () => {
    const { container } = render(<GeneralTab data={data} snapshots={SNAPS} />);
    const cards = container.querySelectorAll('.proj-grid .proj-card');
    expect(text(cards[0]!.querySelector('.value'))).toBe('7.08');
    expect(text(cards[1]!.querySelector('.label'))).toBe('Projeção na virada (Abr/26–Set/26)');
    expect(text(cards[1]!.querySelector('.value'))).toBe('7.03');
    expect(text(container.querySelector('.proj-delta .value'))).toBe('▼ -0.05');
    expect(text(container.querySelector('.proj-progress-top .mono'))).toBe('dia 20/30 · 66.7% decorrido');
    const rows = [...container.querySelectorAll('table tbody tr')].map(row);
    expect(rows).toEqual([
      'Nota do Consumidor (MA) 6.88 6.88 sem variação',
      'Índice de Resposta (IR) 77.78% 75.0% ▼ -2.78%',
      'Solução (IS) 84.62% 84.62% sem variação',
      'Voltaria a fazer negócio (IN) 46.15% 46.15% sem variação',
    ]);
  });

  it('linha do tempo e cards de entra/sai', () => {
    const { container } = render(<GeneralTab data={data} snapshots={SNAPS} />);
    const chips = container.querySelectorAll('.timeline .chip');
    expect(chips).toHaveLength(7);
    expect(chips[0]).toHaveClass('chip--fade');
    expect(text(chips[0]!)).toBe('Mar/26sai');
    expect(text(chips[6]!)).toBe('Set/26parcial');
    const turnover = container.querySelectorAll('.turnover-grid .proj-card');
    expect(text(turnover[0]!.querySelector('.label'))).toBe('Sai da janela — Mar/26');
    expect(text(turnover[0]!.querySelector('.value'))).toBe('9.7');
    expect(text(turnover[0]!.querySelector('.sub'))).toBe('1 reclamações · nota 9 · 100.0% avaliadas');
    expect(text(turnover[1]!.querySelector('.sub'))).toBe('3 reclamações até agora · nota 9');
    expect(text(container.querySelector('.turnover-grid + .panel-note'))).toContain(
      'Mar/26 está acima da média da janela atual — ao sair, tende a puxar o AR pra baixo.',
    );
  });

  it('histórico do AR: SVG 640×160 com pontos e tooltip data-tip', () => {
    const { container } = render(<ArTrendChart snapshots={SNAPS} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 640 160');
    expect(container.querySelector('polyline')!.getAttribute('points')).toBe('24.0,56.5 320.0,58.1 616.0,56.7');
    const hits = container.querySelectorAll('circle.chart-point');
    expect(hits).toHaveLength(3);
    expect(hits[1]!.getAttribute('data-tip')).toBe('2026-09-19 · AR 6.96 · Regular');
    expect(hits[1]!.getAttribute('r')).toBe('9');
    expect(container.querySelector('circle[r="3.5"]')!.getAttribute('fill')).toBe('#75B783');
    expect(text(container.querySelector('.proj-progress-top'))).toBe('2026-09-172026-09-20');

    fireEvent.mouseMove(hits[2]!, { clientX: 10, clientY: 10 });
    const tip = document.body.querySelector('.chart-tooltip') as HTMLElement;
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toBe('2026-09-20 · AR 7.08 · Boa');
    fireEvent.mouseLeave(svg);
    expect(tip.hidden).toBe(true);
  });

  it('variação imita delta_html (int x float, sem variação, sinal)', () => {
    const t = (el: React.ReactElement) => text(render(el).container);
    expect(t(<Delta cur={9} next={8} isInt />)).toBe('▼ -1');
    expect(t(<Delta cur={9} next={8} />)).toBe('▼ -1.0');
    expect(t(<Delta cur={75} next={77.78} suffix="%" />)).toBe('▲ +2.78%');
    expect(t(<Delta cur={7.08} next={7.084} />)).toBe('sem variação');
    expect(t(<Delta cur={null} next={7} />)).toBe('—');
  });

  it('histórico do AR com menos de 2 snapshots mostra o aviso', () => {
    render(<ArTrendChart snapshots={SNAPS.slice(0, 1)} />);
    expect(screen.getByText(/Ainda não há histórico suficiente/)).toHaveClass('empty');
  });
});

describe('Evolução mensal', () => {
  it('tabela mensal', () => {
    const { container } = render(<MonthlyTab data={data} />);
    const rows = [...container.querySelectorAll('.panel')[0]!.querySelectorAll('tbody tr')].map(row);
    expect(rows).toHaveLength(7);
    expect(rows[0]).toBe('Mar/26 1 (1 desativadas) 9.00 100.0% 100.0% 100.0% — (manual)');
    expect(rows[5]).toContain('8 dias e 5 horas');
    expect(rows[6]).toMatch(/^Set\/26 em andamento /);
    expect(text(container.querySelector('.panel-note'))).toBe(
      'Últimos 7 meses · reclamações desativadas não entram nos índices, mas são contadas à parte',
    );
  });

  it('comparar dois meses: padrão penúltimo x último e troca de mês', async () => {
    const { container } = render(<MonthlyTab data={data} />);
    const a = screen.getByLabelText('Mês A') as HTMLSelectElement;
    const b = screen.getByLabelText('Mês B') as HTMLSelectElement;
    expect(a.value).toBe('2026-08');
    expect(b.value).toBe('2026-09');
    const result = container.querySelector('#cmpResult')!;
    const kpi = within(result.querySelectorAll('table')[0] as HTMLElement);
    expect(row(kpi.getByText('AR').closest('tr'))).toBe('AR 4.85 9.03 ▲ +4.18');
    expect(row(kpi.getByText('Reclamações').closest('tr'))).toMatch(/^Reclamações \d+ \d+ /);

    await userEvent.selectOptions(a, '2026-03');
    expect(row(kpi.getByText('Nota média (MA)').closest('tr'))).toBe('Nota média (MA) 9.00 9.00 sem variação');
    expect(row(result.querySelector('thead tr'))).toBe(' Mar/26 Set/26 Variação');
  });
});

describe('Volume & canais', () => {
  it('barras diárias (até 14), status e canal', () => {
    const { container } = render(<VolumeTab data={data} />);
    const bars = container.querySelectorAll('.bars .bar');
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.length).toBeLessThanOrEqual(14);
    expect(text(bars[0]!.querySelector('.bar-label'))).toBe('09/06');
    expect(bars[1]!.getAttribute('title')).toBe('18/06 · 1 reclamação(ões) · nota média 9');
    expect((bars[9] as HTMLElement).style.getPropertyValue('--h')).toBe('90%');

    const status = [...container.querySelectorAll('.status-row')].map(text);
    expect(status[0]).toBe('Finalizada14');
    expect(status).toContain('Moderada1');
    expect(status).toContain('Finalizada (sem avaliação)1');
    const fill = container.querySelector('.status-row .status-fill') as HTMLElement;
    expect(fill.style.width).toBe('66.7%');

    const channels = [...container.querySelectorAll('.origin-row')].map(text);
    expect(channels).toEqual(['SITE11', 'APP4', 'MOBILE4', 'MANUAL2']);
  });

  it('lista de origem esmaece "Sem tag"', () => {
    const { container } = render(<BreakdownList counts={data.origin} variant="origin" />);
    const rows = container.querySelectorAll('.origin-row');
    expect(text(rows[0]!)).toBe('Sem tag15');
    expect((rows[0] as HTMLElement).style.opacity).toBe('0.55');
    expect((rows[0]!.querySelector('.origin-fill') as HTMLElement).style.width).toBe('100%');
  });

  it('listas vazias', () => {
    render(<BreakdownList counts={{}} variant="origin" />);
    expect(screen.getByText('Nenhuma tag atribuída ainda.')).toBeInTheDocument();
  });
});

describe('RA1000', () => {
  it('critérios, ok/não ok e resumo', () => {
    const { container } = render(<Ra1000Tab data={data} />);
    expect(text(container.querySelector('.ra1000-hero-value'))).toBe('0/5');
    expect(screen.getByText('Ainda não elegível')).toBeInTheDocument();
    expect(screen.getByText('0/5 critérios numéricos batem')).toBeInTheDocument();
    const cards = [...container.querySelectorAll('.ra1000-card')];
    expect(cards.map((c) => text(c.querySelector('.ra1000-card-label')))).toEqual([
      'Avaliações ≥ 50',
      'Índice de Resposta ≥ 90%',
      'Índice de Solução ≥ 90%',
      'Nota do Consumidor ≥ 7',
      'Voltaria a Negócio ≥ 70%',
    ]);
    expect(text(cards[1]!.querySelector('.ra1000-card-value'))).toBe('77.78%');
    expect(cards.every((c) => !c.classList.contains('ra1000-card--ok'))).toBe(true);
    expect(container.querySelectorAll('.ra1000-icon--pending')).toHaveLength(5);
  });

  it('marca critérios ok com ✓ e mostra elegível', () => {
    const ra1000 = {
      ...data.ar.ra1000,
      criteria: data.ar.ra1000.criteria.map((c) => ({ ...c, ok: true })),
      met: 5,
      eligible_numerically: true,
    };
    const eligible = { ...data, ar: { ...data.ar, ra1000 } };
    const { container } = render(<Ra1000Tab data={eligible} />);
    expect(container.querySelectorAll('.ra1000-card--ok')).toHaveLength(5);
    expect(container.querySelectorAll('.ra1000-icon--ok')).toHaveLength(5);
    expect(container.querySelector('.ra1000-hero-badge')).toHaveClass('ra1000-hero-badge--ok');
    expect(screen.getByText('Elegível numericamente')).toBeInTheDocument();
    expect(
      screen.getByText('5/5 critérios numéricos batem · elegível ao RA1000 (falta auditoria/cadastro do RA)'),
    ).toBeInTheDocument();
  });
});
