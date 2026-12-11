/** Listas de barras horizontais (Origem interna / Canal de abertura) e de Status — main.py render_dashboard. */
import { combinedStatusColors, combinedStatusLabels, pyStr, sortedByCountDesc } from '../lib/format';
import { pyRound } from '../lib/pyRound';
import type { CustomStatus } from '../types';

/**
 * `variant="origin"`: "Origem interna" (linha "Sem tag" esmaecida).
 * `variant="channel"`: "Canal de abertura" (barra violeta escura).
 */
export function BreakdownList({ counts, variant }: { counts: Record<string, number>; variant: 'origin' | 'channel' }) {
  const rows = sortedByCountDesc(counts);
  if (rows.length === 0) {
    return <p className="empty">{variant === 'origin' ? 'Nenhuma tag atribuída ainda.' : 'Sem dados.'}</p>;
  }
  const max = Math.max(...rows.map(([, c]) => c));
  return (
    <>
      {rows.map(([name, count]) => {
        const pct = max ? pyRound((100 * count) / max) : 0;
        const dim = variant === 'origin' && name === 'Sem tag';
        return (
          <div key={name} className="origin-row" style={dim ? { opacity: 0.55 } : undefined}>
            <span className="origin-label" title={name}>
              {name}
            </span>
            <div className="origin-track">
              <div
                className="origin-fill"
                style={variant === 'channel' ? { width: `${pct}%`, background: 'var(--violet-deep)' } : { width: `${pct}%` }}
              ></div>
            </div>
            <span className="origin-count">{count}</span>
          </div>
        );
      })}
    </>
  );
}

export function StatusList({ status, customStatuses }: { status: Record<string, number>; customStatuses: CustomStatus[] }) {
  const rows = sortedByCountDesc(status);
  if (rows.length === 0) return <p className="empty">Sem dados.</p>;
  const labels = combinedStatusLabels(customStatuses);
  const colors = combinedStatusColors(customStatuses);
  const total = rows.reduce((s, [, c]) => s + c, 0) || 1;
  return (
    <>
      {rows.map(([code, count]) => {
        const pct = pyRound((100 * count) / total, 1);
        const color = colors[code] ?? '#605E5C';
        return (
          <div key={code} className="status-row">
            <div className="status-row-top">
              <span className="dot" style={{ background: color }}></span>
              <span>{labels[code] ?? code}</span>
              <span className="status-count">{count}</span>
            </div>
            <div className="status-track">
              <div className="status-fill" style={{ width: `${pyStr(pct)}%`, background: color }}></div>
            </div>
          </div>
        );
      })}
    </>
  );
}
