/** Export filters / CSV / PDF-safe text (main.py 467-524). PDF rendering lives elsewhere. */
import { parseIso, pyFixed } from '../lib/pyFormat.js';
import { originsOf, sortByCreatedDesc } from './metrics.js';
import type { ComplaintRecord, Db, ExportFilters } from './types.js';

/** ACTIVE complaints matching the screen filters plus an inclusive created-date period. */
export function filterComplaintsForExport(db: Db, f: ExportFilters): ComplaintRecord[] {
  let rows = Object.values(db.complaints).filter((c) => !c.deactivated_at);
  const { start, end, status, origem, categoria, responsavel } = f;
  if (start) rows = rows.filter((c) => (c.created || '').slice(0, 10) >= start);
  if (end) rows = rows.filter((c) => (c.created || '').slice(0, 10) <= end);
  if (status) rows = rows.filter((c) => (c.status || 'DESCONHECIDO') === status);
  if (origem) rows = rows.filter((c) => originsOf(c).includes(origem));
  if (categoria) rows = rows.filter((c) => (c.categoria || '') === categoria);
  if (responsavel) rows = rows.filter((c) => (c.responsavel || '') === responsavel);
  return sortByCreatedDesc(rows);
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Title, Responsável, Criada em, Status, Nota, Origem, Motivo */
export function exportRowFields(c: ComplaintRecord, statusLabels: Record<string, string>): string[] {
  const created = c.created ?? '';
  const d = parseIso(created);
  const createdFmt = d ? `${p2(d.day)}/${p2(d.month)}/${String(d.year).padStart(4, '0')} ${p2(d.hour)}:${p2(d.minute)}` : created;
  const status = c.status || 'DESCONHECIDO';
  const statusLabel = statusLabels[status] ?? status;
  const nota = c.score !== null && c.score !== undefined ? pyFixed(c.score, 1) : '—';
  const origem = originsOf(c).join(', ') || '—';
  return [c.title || '', c.responsavel || '—', createdFmt, statusLabel, nota, origem, c.categoria || '—'];
}

/** Python csv.writer(delimiter=";") field quoting (QUOTE_MINIMAL). */
function csvField(v: string): string {
  return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function generateComplaintsCsv(rows: ComplaintRecord[], statusLabels: Record<string, string>): string {
  const lines = [['Título', 'Responsável', 'Criada em', 'Status', 'Nota', 'Origem', 'Motivo']];
  for (const c of rows) lines.push(exportRowFields(c, statusLabels));
  // BOM so Excel detects UTF-8
  return '﻿' + lines.map((r) => r.map(csvField).join(';') + '\r\n').join('');
}

/** Latin-1-only text for the PDF core fonts; anything else becomes "?". */
export function pdfSafe(s: string): string {
  const t = (s || '')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/…/g, '...')
    .replace(/’/g, "'")
    .replace(/‘/g, "'")
    .replace(/“/g, '"')
    .replace(/”/g, '"');
  return Array.from(t, (ch) => (ch.codePointAt(0)! > 0xff ? '?' : ch)).join('');
}
