/** Aba "Visão geral": Projeção (virada de mês) + Histórico da nota AR — main.py render_dashboard / app.py. */
import { ArTrendChart } from '../components/ArTrendChart';
import { AR_WINDOW_MONTHS, LabelPill, arText } from '../components/DashboardChrome';
import { fmt, fmtMa, maIsInt, pyStr, scoreColor } from '../lib/format';
import { pyRound } from '../lib/pyRound';
import type { DashboardData, MonthlyRow, Snapshot } from '../types';

const DIM = { color: 'var(--ink-dim)' } as const;

/** Python `delta_html(cur, new, suffix)` (higher_is_better=True). `isInt`: os dois valores eram int no Python. */
export function Delta({
  cur,
  next,
  suffix = '',
  isInt = false,
}: {
  cur: number | null;
  next: number | null;
  suffix?: string;
  isInt?: boolean;
}) {
  if (cur === null || next === null) {
    return (
      <span className="mono" style={DIM}>
        —
      </span>
    );
  }
  const d = pyRound(next - cur, 2);
  if (Math.abs(d) < 0.005) {
    return (
      <span className="mono" style={DIM}>
        sem variação
      </span>
    );
  }
  const up = d > 0;
  const color = up ? 'var(--mint)' : 'var(--coral)';
  return (
    <span className="mono" style={{ color }}>
      {up ? '▲' : '▼'} {up ? '+' : ''}
      {pyStr(d, isInt)}
      {suffix}
    </span>
  );
}

function monthRef(row: MonthlyRow): number | null {
  return row.ar !== null ? row.ar : row.ma;
}

function monthColor(row: MonthlyRow): string {
  const ref = monthRef(row);
  return ref !== null ? scoreColor(ref) : '#8B7FA3';
}

/** `fmt(row['ar']) if row['ar'] is not None else fmt(row['ma'])` */
function monthRefText(row: MonthlyRow): string {
  return row.ar !== null ? fmt(row.ar) : fmtMa(row);
}

function turnoverInsight(data: DashboardData, outgoing: MonthlyRow): string {
  const ar = data.ar;
  const outRef = monthRef(outgoing);
  const winRef = ar.ar !== null ? ar.ar : ar.ma;
  if (outRef === null || winRef === null) {
    return 'Ainda não há avaliações suficientes no mês que sai pra estimar o efeito na nota.';
  }
  if (outRef < winRef - 0.05) {
    return `${outgoing.month_label} está abaixo da média da janela atual — ao sair, tende a puxar o AR pra cima.`;
  }
  if (outRef > winRef + 0.05) {
    return `${outgoing.month_label} está acima da média da janela atual — ao sair, tende a puxar o AR pra baixo.`;
  }
  return `${outgoing.month_label} está próximo da média da janela atual — a saída dele tende a ter pouco efeito.`;
}

function Turnover({ data }: { data: DashboardData }) {
  const monthly = data.monthly;
  const outgoing = monthly[0];
  const incoming = monthly[monthly.length - 1];
  if (!outgoing || !incoming) return null;
  return (
    <>
      <div className="turnover-grid">
        <div className="proj-card">
          <div className="label">Sai da janela — {outgoing.month_label}</div>
          <div className="value" style={{ fontSize: 22, color: monthColor(outgoing) }}>
            {monthRefText(outgoing)}
          </div>
          <div className="sub">
            {outgoing.active} reclamações · nota {fmtMa(outgoing)} · {fmt(outgoing.eval_rate, '%')} avaliadas
          </div>
        </div>
        <div className="proj-arrow">→</div>
        <div className="proj-card proj-card--future">
          <div className="label">Entra (parcial) — {incoming.month_label}</div>
          <div className="value" style={{ fontSize: 22, color: monthColor(incoming) }}>
            {monthRefText(incoming)}
          </div>
          <div className="sub">
            {incoming.active} reclamações até agora · nota {fmtMa(incoming)}
          </div>
        </div>
      </div>
      <p className="panel-note" style={{ margin: '0 0 16px' }}>
        {'\u{1F4A1}'} {turnoverInsight(data, outgoing)}
      </p>
    </>
  );
}

function Timeline({ monthly }: { monthly: MonthlyRow[] }) {
  return (
    <div className="timeline">
      {monthly.map((row, i) => {
        const out = i === 0;
        return (
          <div key={row.month_key} className={out ? 'chip chip--fade' : 'chip'}>
            <div className="chip-dot" style={{ background: monthColor(row) }}></div>
            <div className="chip-label">{row.month_label}</div>
            {out ? (
              <span className="chip-tag chip-tag--out">sai</span>
            ) : row.is_current ? (
              <span className="chip-tag chip-tag--in">parcial</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function ProjectionPanel({ data }: { data: DashboardData }) {
  const ar = data.ar;
  const proj = data.projection;
  const maInt = maIsInt(ar) && maIsInt(proj);
  const components: Array<[string, string, string, number | null, number | null, string, boolean]> = [
    ['Nota do Consumidor (MA)', fmtMa(ar), fmtMa(proj), ar.ma, proj.ma, '', maInt],
    ['Índice de Resposta (IR)', fmt(ar.ir, '%'), fmt(proj.ir, '%'), ar.ir, proj.ir, '%', false],
    ['Solução (IS)', fmt(ar.is_pct, '%'), fmt(proj.is_pct, '%'), ar.is_pct, proj.is_pct, '%', false],
    ['Voltaria a fazer negócio (IN)', fmt(ar.in_pct, '%'), fmt(proj.in_pct, '%'), ar.in_pct, proj.in_pct, '%', false],
  ];
  return (
    <div className="panel">
      <p className="panel-title">Projeção — virada de mês</p>
      <p className="panel-note">
        Simula a janela que o RA passa a usar quando o mês fechar: os últimos {AR_WINDOW_MONTHS} meses terminando em{' '}
        {proj.window_end} (em andamento), contra a janela oficial vigente hoje ({ar.window_start}–{ar.window_end}).
      </p>

      <Timeline monthly={data.monthly} />
      <Turnover data={data} />

      <p className="panel-title" style={{ fontSize: '12.5px', color: 'var(--ink-soft)', margin: '4px 0 10px' }}>
        Impacto agregado no AR
      </p>
      <div className="proj-grid">
        <div className="proj-card">
          <div className="label">
            AR oficial hoje ({ar.window_start}–{ar.window_end})
          </div>
          <div className="value" style={{ color: scoreColor(ar.ar) }}>
            {arText(ar.ar)}
          </div>
          <div className="sub">
            <LabelPill stats={ar} />
          </div>
        </div>
        <div className="proj-arrow">→</div>
        <div className="proj-card proj-card--future">
          <div className="label">
            Projeção na virada ({proj.window_start}–{proj.window_end})
          </div>
          <div className="value" style={{ color: scoreColor(proj.ar) }}>
            {arText(proj.ar)}
          </div>
          <div className="sub">
            <LabelPill stats={proj} />
          </div>
        </div>
        <div className="proj-delta">
          <div className="label">Variação estimada</div>
          <div className="value" style={{ fontSize: 22 }}>
            <Delta cur={ar.ar} next={proj.ar} />
          </div>
        </div>
      </div>
      <div className="proj-progress-top">
        <span>Mês corrente ({proj.window_end}) em andamento</span>
        <span className="mono">
          dia {proj.day_of_month}/{proj.days_in_month} · {pyStr(proj.month_progress_pct)}% decorrido
        </span>
      </div>
      <div className="status-track">
        <div
          className="status-fill"
          style={{ width: `${pyStr(proj.month_progress_pct)}%`, background: 'var(--violet-bright)' }}
        ></div>
      </div>
      <p className="panel-note" style={{ margin: '10px 0 0' }}>
        Quanto mais cedo no mês, mais a projeção ainda pode mudar — poucas avaliações do mês corrente pesam bastante na
        média. A janela de projeção só vira a janela oficial de fato quando o mês fechar.
      </p>
      <table style={{ marginTop: 16 }}>
        <thead>
          <tr>
            <th>Componente</th>
            <th>Oficial hoje</th>
            <th>Projeção</th>
            <th>Variação</th>
          </tr>
        </thead>
        <tbody>
          {components.map(([label, curText, newText, cur, next, suffix, isInt]) => (
            <tr key={label}>
              <td>{label}</td>
              <td className="mono">{curText}</td>
              <td className="mono">{newText}</td>
              <td>
                <Delta cur={cur} next={next} suffix={suffix} isInt={isInt} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GeneralTab({ data, snapshots }: { data: DashboardData; snapshots: Snapshot[] }) {
  return (
    <>
      <ProjectionPanel data={data} />
      <ArTrendChart snapshots={snapshots} />
    </>
  );
}
