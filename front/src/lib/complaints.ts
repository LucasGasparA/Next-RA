/**
 * Regras da aba Reclamações — main.py render_dashboard (tabela) e SCRIPT_JS/TABS_JS
 * (applyComplaintFilters, renderComplaintPage, renderPagination, exportForm).
 */
import type { ComplaintRecord } from '../types';

export const RC_PAGE_SIZE = 15;

/** Python `origins_of`: lista de origens, tolerante a dado legado (string única). */
export function originsOf(c: { tag_origem?: unknown }): string[] {
  const v = c.tag_origem;
  if (Array.isArray(v)) return v.filter((o): o is string => typeof o === 'string' && o !== '');
  return typeof v === 'string' && v ? [v] : [];
}

/** `origin_summary` / `originPickerSummary`. */
export function originSummary(list: string[]): string {
  if (!list.length) return 'Sem tag';
  if (list.length === 1) return list[0]!;
  return `${list.length} origens`;
}

const p2 = (n: string | number): string => String(n).padStart(2, '0');

/** `datetime.fromisoformat(created).strftime("%d/%m/%Y %H:%M")`, ou o texto cru se não for ISO. */
export function createdFmt(created: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::?(\d{2})(?::?(\d{2})(?:[.,]\d+)?)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/.exec(
    created,
  );
  if (!m) return created;
  return `${m[3]}/${m[2]}/${m[1]} ${p2(m[4] ?? 0)}:${p2(m[5] ?? 0)}`;
}

/** Título com corte em 60 caracteres (57 + "…"), contado em code points como no Python. */
export function shortTitle(title: string): string {
  const cps = Array.from(title);
  return cps.length > 60 ? cps.slice(0, 57).join('') + '…' : title;
}

/** Os dados de uma linha da tabela (o que o Python grava nos `data-*` do `<tr>`). */
export interface ComplaintRow {
  c: ComplaintRecord;
  id: string;
  status: string;
  origins: string[];
  categoria: string;
  responsavel: string;
  titleFull: string;
  titleLower: string;
}

export function toRow(c: ComplaintRecord): ComplaintRow {
  const titleFull = (c.title ?? '').trim();
  return {
    c,
    id: String(c.id),
    status: c.status || 'DESCONHECIDO',
    origins: originsOf(c),
    categoria: c.categoria || '',
    responsavel: c.responsavel || '',
    titleFull,
    titleLower: titleFull.toLowerCase(),
  };
}

export interface ComplaintFilters {
  title: string;
  status: string;
  origem: string;
  categoria: string;
  responsavel: string;
}

export const EMPTY_FILTERS: ComplaintFilters = { title: '', status: '', origem: '', categoria: '', responsavel: '' };

/** `applyComplaintFilters` */
export function filterRows(rows: ComplaintRow[], f: ComplaintFilters): ComplaintRow[] {
  const titleQ = f.title.toLowerCase().trim();
  return rows.filter((r) => {
    if (titleQ && !r.titleLower.includes(titleQ)) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.origem && !r.origins.includes(f.origem)) return false;
    if (f.categoria && r.categoria !== f.categoria) return false;
    if (f.responsavel && r.responsavel !== f.responsavel) return false;
    return true;
  });
}

export function totalPages(visible: number): number {
  return Math.max(1, Math.ceil(visible / RC_PAGE_SIZE));
}

/** Texto do `#rcFilterCount`. */
export function filterCountText(visible: number, page: number, pages: number): string {
  return visible === 0
    ? 'Nenhuma reclamação encontrada com esses filtros.'
    : `${visible} reclamação(ões) · página ${page} de ${pages}`;
}

export type PageItem =
  | { kind: 'btn'; label: string; page: number; active?: boolean; disabled?: boolean }
  | { kind: 'ellipsis' };

/** `renderPagination` (vazio com uma página só). */
export function paginationItems(page: number, pages: number): PageItem[] {
  if (pages <= 1) return [];
  const out: PageItem[] = [];
  out.push({ kind: 'btn', label: '‹', page: Math.max(1, page - 1), disabled: page === 1 });
  const maxButtons = 7;
  let startP = Math.max(1, page - 3);
  const endP = Math.min(pages, startP + maxButtons - 1);
  startP = Math.max(1, endP - maxButtons + 1);
  if (startP > 1) {
    out.push({ kind: 'btn', label: '1', page: 1 });
    if (startP > 2) out.push({ kind: 'ellipsis' });
  }
  for (let p = startP; p <= endP; p++) out.push({ kind: 'btn', label: String(p), page: p, active: p === page });
  if (endP < pages) {
    if (endP < pages - 1) out.push({ kind: 'ellipsis' });
    out.push({ kind: 'btn', label: String(pages), page: pages });
  }
  out.push({ kind: 'btn', label: '›', page: Math.min(pages, page + 1), disabled: page === pages });
  return out;
}

export interface ExportForm {
  start: string;
  end: string;
  status: string;
  origem: string;
  categoria: string;
  responsavel: string;
  format: 'pdf' | 'csv';
}

/** URL do export (mesma ordem de parâmetros do exportForm do Python; rota nova em /api). */
export function buildExportUrl(f: ExportForm): string {
  const params = new URLSearchParams();
  if (f.start) params.set('start', f.start);
  if (f.end) params.set('end', f.end);
  if (f.status) params.set('status', f.status);
  if (f.origem) params.set('origem', f.origem);
  if (f.categoria) params.set('categoria', f.categoria);
  if (f.responsavel) params.set('responsavel', f.responsavel);
  params.set('format', f.format);
  return '/api/export/complaints?' + params.toString();
}

/** `todayStr()` — data local do navegador em YYYY-MM-DD. */
export function todayStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** `sorted(data["status"].keys())` — ordem de code point, sem localeCompare. */
export function sortedKeys(d: Record<string, number>): string[] {
  return Object.keys(d).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
