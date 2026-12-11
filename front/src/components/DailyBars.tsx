/** "Volume diário de reclamações" — barras de main.py render_dashboard. */
import type { CSSProperties } from 'react';
import { ddmm, pyStr, scoreColor } from '../lib/format';
import { pyRound } from '../lib/pyRound';
import type { DailyVolume } from '../types';

export function DailyBars({ daily }: { daily: DailyVolume[] }) {
  if (daily.length === 0) return <p className="empty">Sem dados suficientes ainda.</p>;
  const maxCount = Math.max(...daily.map((d) => d.count)) || 1;
  return (
    <>
      {daily.map((d) => {
        const h = pyRound(6 + 84 * (d.count / maxCount));
        const label = ddmm(d.date);
        let tip = `${label} · ${d.count} reclamação(ões)`;
        // avg_score vira int no Python quando a média das notas é inteira exata (statistics.mean)
        if (d.avg_score !== null) tip += ` · nota média ${pyStr(d.avg_score, Number.isInteger(d.avg_score))}`;
        const style = { '--h': `${h}%`, '--c': scoreColor(d.avg_score) } as CSSProperties;
        return (
          <div key={d.date} className="bar" style={style} title={tip}>
            <span className="bar-fill"></span>
            <span className="bar-label">{label}</span>
          </div>
        );
      })}
    </>
  );
}
