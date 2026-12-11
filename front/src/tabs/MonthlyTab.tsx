/** Aba "Evolução mensal": tabela mensal + Comparar dois meses — main.py render_dashboard. */
import { MonthCompare } from '../components/MonthCompare';
import { fmt, pyFixed, scoreColor } from '../lib/format';
import type { DashboardData } from '../types';

export function MonthlyTab({ data }: { data: DashboardData }) {
  const monthly = data.monthly;
  return (
    <>
      <div className="panel">
        <p className="panel-title">Evolução mensal</p>
        <p className="panel-note">
          Últimos {monthly.length} meses · reclamações desativadas não entram nos índices, mas são contadas à parte
        </p>
        <table>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Reclamações</th>
              <th>Nota</th>
              <th>Avaliações</th>
              <th>Solução</th>
              <th>Voltaria</th>
              <th>SLA médio</th>
            </tr>
          </thead>
          <tbody>
            {monthly.map((row) => (
              <tr key={row.month_key}>
                <td className="mono">
                  {row.month_label}
                  {row.is_current && (
                    <>
                      {' '}
                      <span className="cur-badge">em andamento</span>
                    </>
                  )}
                </td>
                <td className="mono">
                  {row.active}
                  {row.removed ? ` (${row.removed} desativadas)` : ''}
                </td>
                <td className="mono">
                  {row.ma !== null ? <span style={{ color: scoreColor(row.ma) }}>{pyFixed(row.ma, 2)}</span> : '—'}
                </td>
                <td className="mono">{fmt(row.eval_rate, '%')}</td>
                <td className="mono">{fmt(row.is_pct, '%')}</td>
                <td className="mono">{fmt(row.in_pct, '%')}</td>
                <td className="mono">
                  {row.sla_manual || (
                    <span className="mono" style={{ color: 'var(--ink-dim)' }}>
                      — (manual)
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* key: se a janela de meses mudar (refresh), volta pros meses padrão */}
      <MonthCompare key={monthly.map((m) => m.month_key).join()} monthly={monthly} />
    </>
  );
}
