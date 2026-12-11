/** Coordinator report in Markdown (main.py 918-1069). */
import { pyFixed } from '../lib/pyFormat.js';
import {
  AR_WINDOW_MONTHS,
  REPORT_TARGET_EVAL_RATE,
  REPORT_TARGET_IN_PCT,
  REPORT_TARGET_MA,
  REPUTATION_BANDS,
} from './constants.js';
import { computeArProjection, computeMonthlyEvolution, mk, monthKey, trailingMonths } from './metrics.js';
import type { ComplaintRecord, Db } from './types.js';

export function complaintsInMonth(db: Db, targetMonthKey: string): ComplaintRecord[] {
  return Object.values(db.complaints).filter(
    (c) => monthKey(c.created) === targetMonthKey && !c.deactivated_at,
  );
}

function brNum(v: number | null | undefined, decimals = 2): string {
  if (v === null || v === undefined) return '—';
  return pyFixed(v, decimals).replaceAll('.', ',');
}

function fmtScoreCell(score: number): string {
  const s = pyFixed(score, 1).replace(/0+$/, '').replace(/\.+$/, '');
  return (s || '0').replaceAll('.', ',');
}

function reputationRangeStr(label: string): string {
  for (const [lo, hi, name] of REPUTATION_BANDS) {
    if (name === label) return `${label} (${String(lo).replaceAll('.', ',')} a ${String(hi).replaceAll('.', ',')})`;
  }
  return label; // "Não Recomendada" / "Sem Reputação Definida" have no numeric band
}

function reportComplaintRows(complaints: ComplaintRecord[]): string {
  if (!complaints.length) return '| _(nenhuma reclamação no mês)_ | | |';
  const key = (c: ComplaintRecord) => c.created ?? '';
  const sorted = [...complaints].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return sorted
    .map((c) => {
      let nota: string;
      let resolvida = '—';
      let voltaria = '—';
      if (c.evaluated && c.score !== null && c.score !== undefined) {
        nota = fmtScoreCell(c.score);
        resolvida = c.solved ? 'Sim' : 'Não';
        voltaria = c.dealAgain ? 'Sim' : 'Não';
      } else if (['FINISHED', 'FINISHED_NOT_EVALUATED'].includes(c.status || '')) {
        nota = 'Não avaliada';
      } else {
        nota = 'Em andamento';
      }
      return `| ${nota} | ${resolvida} | ${voltaria} |`;
    })
    .join('\n');
}

export function generateCoordinatorReportMarkdown(db: Db, now: Date): string {
  const monthly = computeMonthlyEvolution(db, now);
  const proj = computeArProjection(db, now);

  const current = monthly[monthly.length - 1]!; // month in progress
  const closed = monthly.length >= 2 ? monthly[monthly.length - 2]! : current; // last closed month
  const outgoing = monthly[0]!;
  const incoming = current;

  const removedNote = closed.removed ? ` (${closed.removed} desativadas)` : '';
  const lines: string[] = [];
  lines.push('## ➡️ Takeaways da reunião anterior\n');
  lines.push('_(preencher)_\n');

  lines.push('## ➡️ Indicadores do Reclame Aqui\n');
  lines.push(`### Resultados de ${closed.month_label}\n`);
  lines.push('| Indicador | Meta | Resultado atual | Considerações |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(
    `| Reclamações no período | N/A | ${closed.active}${removedNote} | ` +
      '**Volume de atendimentos mês anterior:** _(preencher)_  ' +
      '**Volume de atendimentos mês atual:** _(preencher)_ |',
  );
  lines.push(`| Nota do consumidor | ${brNum(REPORT_TARGET_MA, 1)} | ${brNum(closed.ma, 2)} | _(preencher)_ |`);
  lines.push(`| Avaliações recebidas | ${brNum(REPORT_TARGET_EVAL_RATE, 0)}% | ${brNum(closed.eval_rate, 2)}% | _(preencher)_ |`);
  lines.push(`| Voltaria a fazer negócio? | ${brNum(REPORT_TARGET_IN_PCT, 0)}% | ${brNum(closed.in_pct, 2)}% | |`);
  lines.push(`| SLA médio de resposta | N/A | ${closed.sla_manual || '_(preencher)_'} | |`);
  lines.push('');

  lines.push(`**Origem da reclamação (${closed.month_label} → ${current.month_label}):**\n`);
  const co = closed.origin_counts;
  const cu = current.origin_counts;
  const originKeys = [...new Set([...Object.keys(co), ...Object.keys(cu)])].filter((k) => k !== 'Sem tag');
  const total = (k: string) => (co[k] ?? 0) + (cu[k] ?? 0);
  // descending count, ties by name ascending (codepoint)
  const ordered = originKeys.sort((a, b) => total(b) - total(a) || (a < b ? -1 : a > b ? 1 : 0));
  if (ordered.length) {
    for (const name of ordered) lines.push(`- ${name}: ${co[name] ?? 0} → ${cu[name] ?? 0}`);
  } else {
    lines.push('_(nenhuma origem marcada)_');
  }
  lines.push('');

  lines.push('### Evolução mensal\n');
  lines.push('| Indicador | ' + monthly.map((m) => m.month_label).join(' | ') + ' |');
  lines.push('| --- '.repeat(monthly.length + 1) + '|');
  const row = (label: string, values: string[]) => `| ${label} | ` + values.join(' | ') + ' |';
  const pctCell = (v: number | null) => (v !== null ? brNum(v, 2) + '%' : '—');
  lines.push(row('Reclamações no período', monthly.map((m) => `${m.active}` + (m.removed ? ` (${m.removed} desativadas)` : ''))));
  lines.push(row('Nota do consumidor', monthly.map((m) => brNum(m.ma, 2))));
  lines.push(row('Avaliações recebidas', monthly.map((m) => pctCell(m.eval_rate))));
  lines.push(row('Índice de solução', monthly.map((m) => pctCell(m.is_pct))));
  lines.push(row('Voltaria a fazer negócio?', monthly.map((m) => pctCell(m.in_pct))));
  lines.push(row('SLA médio de resposta', monthly.map((m) => m.sla_manual || '_(preencher)_')));
  lines.push('');

  lines.push('### Projeção de nota após a virada\n');
  lines.push(`**Nota AR (virada de janela: ${outgoing.month_label} sai, ${incoming.month_label} entra):**\n`);

  lines.push(`**${outgoing.month_label} (sai da contagem):**\n`);
  lines.push('| Nota | Resolvida? | Voltaria a fazer negócio? |');
  lines.push('| --- | --- | --- |');
  lines.push(reportComplaintRows(complaintsInMonth(db, outgoing.month_key)));
  lines.push('');

  lines.push(`**${incoming.month_label} (entra na contagem)** — ${incoming.active} reclamações\n`);
  lines.push('| Nota | Resolvida? | Voltaria a fazer negócio? |');
  lines.push('| --- | --- | --- |');
  lines.push(reportComplaintRows(complaintsInMonth(db, incoming.month_key)));
  lines.push('');

  // score sum over the projection window (same months as computeArProjection)
  const projKeys = new Set(
    trailingMonths(now.getFullYear(), now.getMonth() + 1, AR_WINDOW_MONTHS).map(([y, m]) => mk(y, m)),
  );
  let scoreSum = 0;
  for (const c of Object.values(db.complaints)) {
    const k = monthKey(c.created);
    if (k !== null && projKeys.has(k) && !c.deactivated_at && c.evaluated && c.score !== null && c.score !== undefined) {
      scoreSum += c.score;
    }
  }

  lines.push(
    `**Cálculo da nota AR (base: ${proj.total} reclamações ${proj.window_start}-${proj.window_end}, ` +
      `já com ${incoming.month_label} dentro e ${outgoing.month_label} fora):**\n`,
  );
  lines.push('| Indicador | Resultado | Como foi calculado |');
  lines.push('| --- | --- | --- |');
  lines.push(`| IR (Índice de Resposta) | ${brNum(proj.ir, 2)}% | ${proj.answered} de ${proj.total} respondidas |`);
  lines.push(`| MA (Nota Média do Consumidor) | ${brNum(proj.ma, 2)} | soma de ${brNum(scoreSum, 0)} pontos ÷ ${proj.n_evaluated} avaliações |`);
  lines.push(`| IS (Índice de Solução) | ${brNum(proj.is_pct, 2)}% | ${proj.solved} resolvidas ÷ ${proj.n_evaluated} finalizadas |`);
  lines.push(`| IN (Voltaria a fazer negócio) | ${brNum(proj.in_pct, 2)}% | ${proj.deal_yes} ÷ ${proj.n_evaluated} |`);
  lines.push(
    `| **AR final** | ${brNum(proj.ar, 2)} | ` +
      `((${brNum(proj.ir, 2)}×2) + (${brNum(proj.ma, 2)}×10×3) + ` +
      `(${brNum(proj.is_pct, 2)}×3) + (${brNum(proj.in_pct, 2)}×2)) ÷ 100 |`,
  );
  lines.push('');
  lines.push(`### ***Faixa de reputação: ${reputationRangeStr(proj.label)}***\n`);

  lines.push('## ➡️ Pontos para discussão\n');
  lines.push('_(preencher)_\n');
  lines.push('| Data | Link | De: | Responsável | Origem? | Reclamação | Situação |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  lines.push('| | | | | | | |');
  lines.push('');

  lines.push('## ➡️ Takeaways do dia\n');
  lines.push('- [ ] ');

  return lines.join('\n');
}
