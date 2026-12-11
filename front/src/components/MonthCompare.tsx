/** "Comparar dois meses" — porta renderMonthComparison() do TABS_JS (main.py), que roda no navegador. */
import { useState } from 'react';
import type { MonthlyRow } from '../types';

/** JS `cmpFmtVal` (usa toFixed do navegador, como o original). */
function cmpFmtVal(v: number | null | undefined, decimals: number, suffix = ''): string {
  return v === null || v === undefined ? '—' : v.toFixed(decimals) + suffix;
}

interface DeltaOpts {
  decimals?: number;
  suffix?: string;
  higherIsBetter?: boolean;
}

/** JS `cmpDeltaHtml` */
function CmpDelta({ a, b, opts = {} }: { a: number | null | undefined; b: number | null | undefined; opts?: DeltaOpts }) {
  const decimals = opts.decimals === undefined ? 2 : opts.decimals;
  const suffix = opts.suffix ?? '';
  if (a === null || a === undefined || b === null || b === undefined) return <span className="delta-flat">—</span>;
  const d = Number((b - a).toFixed(decimals));
  if (Math.abs(d) < Math.pow(10, -decimals) / 2) return <span className="delta-flat">sem variação</span>;
  const up = d > 0;
  const good = opts.higherIsBetter === false ? !up : up;
  return (
    <span className={good ? 'delta-up' : 'delta-down'}>
      {(up ? '▲' : '▼') + ' ' + (up ? '+' : '') + d.toFixed(decimals) + suffix}
    </span>
  );
}

/** JS `cmpBreakdownRows` */
function BreakdownRows({ dictA, dictB }: { dictA: Record<string, number>; dictB: Record<string, number> }) {
  const keys: Record<string, true> = {};
  Object.keys(dictA).forEach((k) => (keys[k] = true));
  Object.keys(dictB).forEach((k) => (keys[k] = true));
  const names = Object.keys(keys).sort(
    (x, y) => (dictB[y] || 0) + (dictA[y] || 0) - ((dictB[x] || 0) + (dictA[x] || 0)),
  );
  if (!names.length) {
    return (
      <tr>
        <td colSpan={4} className="empty">
          Sem dados.
        </td>
      </tr>
    );
  }
  return (
    <>
      {names.map((name) => {
        const va = dictA[name] || 0;
        const vb = dictB[name] || 0;
        return (
          <tr key={name}>
            <td>{name}</td>
            <td className="mono">{va}</td>
            <td className="mono">{vb}</td>
            <td>
              <CmpDelta a={va} b={vb} opts={{ decimals: 0, higherIsBetter: false }} />
            </td>
          </tr>
        );
      })}
    </>
  );
}

function Result({ a, b }: { a: MonthlyRow; b: MonthlyRow }) {
  const kpiRows: Array<{
    label: string;
    a: number | null;
    b: number | null;
    decimals: number;
    suffix?: string;
    higherIsBetter: boolean;
  }> = [
    { label: 'Reclamações', a: a.active, b: b.active, decimals: 0, higherIsBetter: false },
    { label: 'AR', a: a.ar, b: b.ar, decimals: 2, higherIsBetter: true },
    { label: 'Nota média (MA)', a: a.ma, b: b.ma, decimals: 2, higherIsBetter: true },
    { label: 'Índice de resposta (IR)', a: a.ir, b: b.ir, decimals: 1, suffix: '%', higherIsBetter: true },
    { label: 'Solução (IS)', a: a.is_pct, b: b.is_pct, decimals: 1, suffix: '%', higherIsBetter: true },
    { label: 'Voltaria (IN)', a: a.in_pct, b: b.in_pct, decimals: 1, suffix: '%', higherIsBetter: true },
  ];
  const head = (first: string) => (
    <thead>
      <tr>
        <th>{first}</th>
        <th>{a.month_label}</th>
        <th>{b.month_label}</th>
        <th>Variação</th>
      </tr>
    </thead>
  );
  return (
    <>
      <p className="cmp-section-title">KPIs</p>
      <table>
        {head('')}
        <tbody>
          {kpiRows.map((r) => (
            <tr key={r.label}>
              <td>{r.label}</td>
              <td className="mono">{cmpFmtVal(r.a, r.decimals, r.suffix)}</td>
              <td className="mono">{cmpFmtVal(r.b, r.decimals, r.suffix)}</td>
              <td>
                <CmpDelta a={r.a} b={r.b} opts={{ decimals: r.decimals, suffix: r.suffix, higherIsBetter: r.higherIsBetter }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cmp-section-title">Origem</p>
      <table>
        {head('Origem')}
        <tbody>
          <BreakdownRows dictA={a.origin_counts} dictB={b.origin_counts} />
        </tbody>
      </table>
      <p className="cmp-section-title">Motivo</p>
      <table>
        {head('Motivo')}
        <tbody>
          <BreakdownRows dictA={a.categoria_counts} dictB={b.categoria_counts} />
        </tbody>
      </table>
    </>
  );
}

export function MonthCompare({ monthly }: { monthly: MonthlyRow[] }) {
  const defB = monthly.length ? monthly[monthly.length - 1]!.month_key : '';
  const defA = monthly.length >= 2 ? monthly[monthly.length - 2]!.month_key : defB;
  const [keyA, setKeyA] = useState(defA);
  const [keyB, setKeyB] = useState(defB);
  const a = monthly.find((m) => m.month_key === keyA);
  const b = monthly.find((m) => m.month_key === keyB);
  const options = monthly.map((row) => (
    <option key={row.month_key} value={row.month_key}>
      {row.month_label}
    </option>
  ));
  return (
    <div className="panel">
      <p className="panel-title">Comparar dois meses</p>
      <p className="panel-note">KPIs, origem e motivo lado a lado — o que subiu e o que caiu de um mês pro outro.</p>
      <div className="cmp-select-row">
        <select id="cmpMonthA" aria-label="Mês A" value={keyA} onChange={(e) => setKeyA(e.target.value)}>
          {options}
        </select>
        <span className="cmp-vs">vs</span>
        <select id="cmpMonthB" aria-label="Mês B" value={keyB} onChange={(e) => setKeyB(e.target.value)}>
          {options}
        </select>
      </div>
      <div id="cmpResult">{a && b ? <Result a={a} b={b} /> : <p className="empty">Selecione dois meses.</p>}</div>
    </div>
  );
}
