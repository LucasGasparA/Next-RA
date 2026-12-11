/** Metrics / dashboard data (main.py 576-911). */
import { pyRound } from '../lib/pyRound.js';
import { daysInMonth, formatIso, isoDefault, parseIso, pyFloatRepr, pyMean } from '../lib/pyFormat.js';
import {
  ANSWERED_INTERACTION_TYPES,
  AR_WINDOW_LAG_MONTHS,
  AR_WINDOW_MONTHS,
  DEFAULT_CATEGORIES,
  DEFAULT_TAGS,
  REPUTATION_BANDS,
  defaultCustomStatuses,
} from './constants.js';
import type {
  ComplaintRecord,
  DailyVolume,
  DashboardData,
  Db,
  GroupStats,
  MonthlyRow,
  ProjectionStats,
  Ra1000Status,
  WindowStats,
} from './types.js';

type YM = [number, number];

export function isAnswered(c: ComplaintRecord): boolean {
  if (c.status === 'ANSWERED') return true;
  for (const i of c.interactions ?? []) {
    if (i && typeof i.type === 'string' && ANSWERED_INTERACTION_TYPES.has(i.type)) return true;
  }
  return false;
}

export function monthKey(created: string | null | undefined): string | null {
  if (!created || created.length < 7) return null;
  return created.slice(0, 7);
}

/** Last n months ending at (refYear, refMonth), oldest first. */
export function trailingMonths(refYear: number, refMonth: number, n: number): YM[] {
  const months: YM[] = [];
  let y = refYear;
  let m = refMonth;
  for (let i = 0; i < n; i++) {
    months.push([y, m]);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return months.reverse();
}

export function mk(y: number, m: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

const MESES = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function monthLabel(mkStr: string): string {
  const [y = '', m = ''] = mkStr.split('-');
  return `${MESES[Number.parseInt(m, 10)]}/${y.slice(2)}`;
}

/** Shift (year, month) back by delta months (delta may be negative). */
export function shiftMonths(year: number, month: number, delta: number): YM {
  const idx = year * 12 + (month - 1) - delta;
  return [Math.floor(idx / 12), (((idx % 12) + 12) % 12) + 1];
}

/** Python `dict(Counter(iterable))`: counts in first-seen order. */
function counter(items: Iterable<string>): Record<string, number> {
  const m = new Map<string, number>();
  for (const it of items) m.set(it, (m.get(it) ?? 0) + 1);
  return Object.fromEntries(m);
}

export function reputationLabel(
  ar: number | null,
  ma: number | null,
  ir: number | null,
  nEvaluated: number,
): [string, string] {
  if (nEvaluated < 10) return ['Sem Reputação Definida', '#8B7FA3'];
  if (ar === null) return ['Sem Reputação Definida', '#8B7FA3'];
  if ((ma !== null && ma < 5) || (ir !== null && ir < 50)) return ['Não Recomendada', '#FF6B6D'];
  for (const [lo, hi, name, color] of REPUTATION_BANDS) {
    if ((lo <= ar && ar < hi) || (hi === 10 && ar === 10)) return [name, color];
  }
  return ['Não Recomendada', '#FF6B6D'];
}

/**
 * RA1000 seal criteria. `value` strings replicate Python f-strings: percentages
 * are floats (repr "100.0"), `ma` is an int when Python's statistics.mean
 * returned an int (`maIsInt`).
 */
export function ra1000Status(
  nEvaluated: number,
  ir: number | null,
  isPct: number | null,
  ma: number | null,
  inPct: number | null,
  maIsInt = false,
): Ra1000Status {
  const pct = (v: number | null) => (v !== null ? `${pyFloatRepr(v)}%` : '—');
  const criteria: [string, boolean, string][] = [
    ['Avaliações ≥ 50', nEvaluated >= 50, `${nEvaluated}`],
    ['Índice de Resposta ≥ 90%', ir !== null && ir >= 90, pct(ir)],
    ['Índice de Solução ≥ 90%', isPct !== null && isPct >= 90, pct(isPct)],
    ['Nota do Consumidor ≥ 7', ma !== null && ma >= 7, ma !== null ? (maIsInt ? String(ma) : pyFloatRepr(ma)) : '—'],
    ['Voltaria a Negócio ≥ 70%', inPct !== null && inPct >= 70, pct(inPct)],
  ];
  const met = criteria.filter((c) => c[1]).length;
  return {
    criteria: criteria.map(([label, ok, value]) => ({ label, ok, value })),
    met,
    total: criteria.length,
    eligible_numerically: met === criteria.length,
  };
}

/** IR/MA/IS/IN and AR for a set of ACTIVE complaints. */
export function statsForGroup(complaints: ComplaintRecord[]): GroupStats {
  const total = complaints.length;
  const answered = complaints.filter(isAnswered).length;
  const evaluated = complaints.filter((c) => c.evaluated && c.score !== null && c.score !== undefined);
  const solved = evaluated.filter((c) => c.solved).length;
  const dealYes = evaluated.filter((c) => c.dealAgain === true).length;
  const nEval = evaluated.length;

  const ir = total ? pyRound((100 * answered) / total, 2) : null;
  let ma: number | null = null;
  let maIsInt = false;
  if (nEval) {
    const mean = pyMean(evaluated.map((c) => c.score as number));
    ma = mean.isInt ? mean.value : pyRound(mean.value, 2);
    // build_manual_complaint stores float(score): any manual score makes Python's mean a float
    maIsInt = mean.isInt && !evaluated.some((c) => c.source === 'manual');
  }
  const isPct = nEval ? pyRound((100 * solved) / nEval, 2) : null;
  const inPct = nEval ? pyRound((100 * dealYes) / nEval, 2) : null;

  let ar: number | null = null;
  if (ir !== null && ma !== null && isPct !== null && inPct !== null) {
    ar = pyRound((ir * 2 + ma * 10 * 3 + isPct * 3 + inPct * 2) / 100, 2);
  }

  const [label, labelColor] = reputationLabel(ar, ma, ir, nEval);
  return {
    total,
    answered,
    ir,
    n_evaluated: nEval,
    ma,
    solved,
    is_pct: isPct,
    deal_yes: dealYes,
    in_pct: inPct,
    ar,
    label,
    label_color: labelColor,
    ra1000: ra1000Status(nEval, ir, isPct, ma, inPct, maIsInt),
  };
}

/** Python: `tag_origem` list (truthy items) or legacy single string. */
export function originsOf(c: { tag_origem?: unknown }): string[] {
  const v = c.tag_origem;
  if (Array.isArray(v)) return v.filter((o): o is string => Boolean(o));
  return v ? [v as string] : [];
}

/** A complaint with N origins adds 1 to each of the N buckets. */
export function countOrigins(complaints: ComplaintRecord[]): Record<string, number> {
  const items: string[] = [];
  for (const c of complaints) {
    const o = originsOf(c);
    items.push(...(o.length ? o : ['Sem tag']));
  }
  return counter(items);
}

const all = (db: Db): ComplaintRecord[] => Object.values(db.complaints);
const activeOf = (db: Db): ComplaintRecord[] => all(db).filter((c) => !c.deactivated_at);

export function computeMonthlyEvolution(db: Db, now: Date, nMonths = 7): MonthlyRow[] {
  const complaints = all(db);
  const ny = now.getFullYear();
  const nm = now.getMonth() + 1;
  const overrides = db.monthly_overrides ?? {};
  return trailingMonths(ny, nm, nMonths).map(([y, m]) => {
    const key = mk(y, m);
    const inMonth = complaints.filter((c) => monthKey(c.created) === key);
    const active = inMonth.filter((c) => !c.deactivated_at);
    const removed = inMonth.filter((c) => c.deactivated_at);
    const stats = statsForGroup(active);
    return {
      month_key: key,
      is_current: y === ny && m === nm,
      total_raw: inMonth.length,
      removed: removed.length,
      active: active.length,
      ...stats,
      month_label: monthLabel(key),
      eval_rate: active.length ? pyRound((100 * stats.n_evaluated) / active.length, 1) : null,
      sla_manual: overrides[key]?.sla ?? null,
      origin_counts: countOrigins(active),
      categoria_counts: counter(active.map((c) => c.categoria || 'Sem motivo')),
    };
  });
}

function windowStats(db: Db, months: YM[]): WindowStats {
  const keys = new Set(months.map(([y, m]) => mk(y, m)));
  const active = all(db).filter((c) => {
    const k = monthKey(c.created);
    return k !== null && keys.has(k) && !c.deactivated_at;
  });
  const first = months[0]!;
  const last = months[months.length - 1]!;
  return {
    ...statsForGroup(active),
    window_start: monthLabel(mk(...first)),
    window_end: monthLabel(mk(...last)),
  };
}

export function computeArWindow(db: Db, now: Date, nMonths = AR_WINDOW_MONTHS): WindowStats {
  const [ey, em] = shiftMonths(now.getFullYear(), now.getMonth() + 1, AR_WINDOW_LAG_MONTHS);
  return windowStats(db, trailingMonths(ey, em, nMonths));
}

/** Same N-month window but ending at the current (in-progress) month. */
export function computeArProjection(db: Db, now: Date, nMonths = AR_WINDOW_MONTHS): ProjectionStats {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const result = windowStats(db, trailingMonths(y, m, nMonths));
  const dim = daysInMonth(y, m);
  return {
    ...result,
    day_of_month: now.getDate(),
    days_in_month: dim,
    month_progress_pct: pyRound((100 * now.getDate()) / dim, 1),
  };
}

export function computeOriginBreakdown(db: Db): Record<string, number> {
  return countOrigins(activeOf(db));
}

export function computeChannelBreakdown(db: Db): Record<string, number> {
  return counter(activeOf(db).map((c) => c.complainOrigin || 'DESCONHECIDA'));
}

export function computeStatusBreakdown(db: Db): Record<string, number> {
  return counter(activeOf(db).map((c) => c.status || 'DESCONHECIDO'));
}

export function computeDailyVolume(db: Db): DailyVolume[] {
  const byDay = new Map<string, { count: number; scores: number[] }>();
  for (const c of activeOf(db)) {
    if (!c.created) continue;
    const day = c.created.slice(0, 10);
    let info = byDay.get(day);
    if (!info) {
      info = { count: 0, scores: [] };
      byDay.set(day, info);
    }
    info.count += 1;
    if (c.score !== null && c.score !== undefined) info.scores.push(c.score);
  }
  const daily = [...byDay.keys()].sort().map((day) => {
    const info = byDay.get(day)!;
    return {
      date: day,
      count: info.count,
      avg_score: info.scores.length ? pyRound(pyMean(info.scores).value, 2) : null,
    };
  });
  return daily.slice(-14); // últimos 14 dias com movimento
}

/** Python `sorted(rows, key=lambda x: x.get("created", ""), reverse=True)` (stable). */
export function sortByCreatedDesc<T extends { created?: string | null }>(rows: T[]): T[] {
  const key = (c: T) => c.created ?? '';
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka < kb ? 1 : ka > kb ? -1 : 0;
  });
}

export function buildDashboardData(db: Db, now: Date): DashboardData {
  const active = activeOf(db);
  const deactivatedTotal = all(db).filter((c) => c.deactivated_at).length;

  // "now" drives the windows; "updated_at" shows the real last fetch time.
  const lastSyncAt = db.last_sync?.at;
  const parsed = lastSyncAt ? parseIso(lastSyncAt) : null;
  const updatedAt = parsed ? formatIso(parsed) : isoDefault(now);

  return {
    updated_at: updatedAt,
    total_active: active.length,
    total_deactivated: deactivatedTotal,
    ar: computeArWindow(db, now),
    projection: computeArProjection(db, now),
    monthly: computeMonthlyEvolution(db, now),
    origin: computeOriginBreakdown(db),
    channel: computeChannelBreakdown(db),
    status: computeStatusBreakdown(db),
    daily: computeDailyVolume(db),
    tags: db.tags ?? [...DEFAULT_TAGS],
    categorias: db.categorias ?? [...DEFAULT_CATEGORIES],
    responsaveis: db.responsaveis ?? [],
    custom_statuses: db.custom_statuses ?? defaultCustomStatuses(),
    recent: sortByCreatedDesc(active),
  };
}
