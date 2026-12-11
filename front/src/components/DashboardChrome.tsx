/** Partes fixas do painel (fora das abas): linha de status, faixa do AR e rodapé — main.py render_dashboard. */
import { fmt, fmtMa, nowSaoPaulo, pyFixed, scoreColor, staleHours, updatedStr, type WallClock } from '../lib/format';
import type { DashboardData, GroupStats } from '../types';
import { InfoIcon } from './InfoIcon';

export const AR_WINDOW_MONTHS = 6;
export const AR_WINDOW_LAG_MONTHS = 1;

/** Python `f'{ar:.2f}' if ar is not None else "—"` */
export function arText(ar: number | null): string {
  return ar !== null ? pyFixed(ar, 2) : '—';
}

/** O `<span class="pill">` com a faixa de reputação. */
export function LabelPill({ stats }: { stats: Pick<GroupStats, 'label' | 'label_color'> }) {
  return (
    <span className="pill" style={{ background: `${stats.label_color}22`, color: stats.label_color }}>
      {stats.label}
    </span>
  );
}

function StalePill({ updatedAt, now }: { updatedAt: string; now: WallClock }) {
  const hours = staleHours(updatedAt, now);
  const days = Math.floor(hours / 24);
  if (hours >= 72) {
    return (
      <span className="pill" style={{ background: '#FF6B6D22', color: 'var(--coral)' }}>
        dado desatualizado há {days}d
      </span>
    );
  }
  if (hours >= 24) {
    return (
      <span className="pill" style={{ background: '#FFC93D22', color: 'var(--amber)' }}>
        atualize os dados — {days}d sem atualizar
      </span>
    );
  }
  return null;
}

export function StatusLine({ data, now }: { data: DashboardData; now?: WallClock }) {
  const wall = now ?? nowSaoPaulo();
  const stale = staleHours(data.updated_at, wall) >= 24;
  return (
    <div className="status-line">
      Atualizado às <b>{updatedStr(data.updated_at)}</b>
      {stale && (
        <>
          {' '}
          <StalePill updatedAt={data.updated_at} now={wall} />
        </>
      )}{' '}
      · <b>{data.total_active}</b> ativas · <b>{data.total_deactivated}</b> desativadas (histórico)
    </div>
  );
}

export function HeroStrip({ data }: { data: DashboardData }) {
  const ar = data.ar;
  return (
    <div className="hero-strip">
      <div className="hero-ar">
        <div className="label">
          AR · janela oficial ({ar.window_start}–{ar.window_end})
          <InfoIcon text="Nota oficial de reputação do Reclame Aqui, de 0 a 10. Combina Índice de Resposta, Nota do Consumidor, Índice de Solução e Voltaria a Fazer Negócio numa única fórmula." />
        </div>
        <div className="value num">{arText(ar.ar)}</div>
        <div className="window">
          <LabelPill stats={ar} /> · defasagem de {AR_WINDOW_LAG_MONTHS} mês(es) (não conta o mês corrente)
        </div>
      </div>
      <div className="kpi">
        <div className="label">
          Nota média (MA)
          <InfoIcon text="Média das notas de 0 a 10 dadas pelos consumidores nas avaliações da janela." />
        </div>
        <div className="value num" style={{ color: scoreColor(ar.ma) }}>
          {fmtMa(ar)}
        </div>
        <div className="sub">
          {ar.n_evaluated} de {ar.total} avaliadas na janela
        </div>
      </div>
      <div className="kpi">
        <div className="label">
          Índice de resposta (IR)
          <InfoIcon text="Percentual de reclamações da janela que receberam alguma resposta da empresa." />
        </div>
        <div className="value num">{fmt(ar.ir, '%')}</div>
        <div className="sub">{ar.answered} respondidas na janela</div>
      </div>
      <div className="kpi">
        <div className="label">
          Solução (IS) · Voltaria (IN)
          <InfoIcon text="IS = % de reclamações que o consumidor marcou como resolvida. IN = % que disse que voltaria a fazer negócio com a empresa." />
        </div>
        <div className="value num" style={{ fontSize: 21 }}>
          {fmt(ar.is_pct, '%')} · {fmt(ar.in_pct, '%')}
        </div>
        <div className="sub">componentes do AR na janela</div>
      </div>
    </div>
  );
}

export function DashboardFooter() {
  return (
    <footer>
      <strong>AR</strong> = ((IR×2) + (MA×10×3) + (IS×3) + (IN×2)) ÷ 100 — fórmula oficial do Reclame Aqui
      (blog.reclameaqui.com.br/conheca-os-indicadores-de-reputacao-do-reclame-aqui), calculada sobre uma janela móvel
      de {AR_WINDOW_MONTHS} meses que termina {AR_WINDOW_LAG_MONTHS} mês(es) atrás de hoje — confirmado comparando com
      o painel oficial em 01/09/2026 (janela mostrada lá: 01/03–31/08/2026, sem setembro). Faixas: Ótima 8–10 · Boa
      7–7,9 · Regular 6–6,9 · Ruim 5–5,9 · Não Recomendada (nota &lt;5 ou resposta &lt;50%, independente da nota) ·
      Sem Reputação Definida com menos de 10 avaliações na janela. Isso é uma reprodução da regra pública, não o
      painel oficial — o RA pode considerar detalhes internos de auditoria e moderação que não aparecem na API. SLA
      médio de resposta ainda é manual: o payload não traz o horário da resposta, só se ela existe. Tags de origem
      também são manuais — a API não classifica isso.
    </footer>
  );
}
