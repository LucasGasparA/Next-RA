import { prisma } from '../db.js';
import { wallClockAsUtc } from './time.js';

/** Subset of compute_ar_window's result that gets persisted (ar_history.SNAPSHOT_FIELDS). */
export interface ArWindowInput {
  ar?: number | null;
  ma?: number | null;
  ir?: number | null;
  is_pct?: number | null;
  in_pct?: number | null;
  label?: string | null;
  label_color?: string | null;
  window_start?: string | null;
  window_end?: string | null;
  n_evaluated?: number | null;
  total?: number | null;
}

export interface Snapshot {
  date: string;
  at: string;
  ar: number | null;
  ma: number | null;
  ir: number | null;
  is_pct: number | null;
  in_pct: number | null;
  label: string | null;
  label_color: string | null;
  window_start: string | null;
  window_end: string | null;
  n_evaluated: number | null;
  total: number | null;
}

/** One snapshot per day (upsert by date). `now`'s local fields are the wall clock to store. */
export async function appendSnapshot(ar: ArWindowInput, now: Date): Promise<void> {
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const values = {
    at: wallClockAsUtc(now),
    ar: ar.ar ?? null,
    ma: ar.ma ?? null,
    ir: ar.ir ?? null,
    isPct: ar.is_pct ?? null,
    inPct: ar.in_pct ?? null,
    label: ar.label ?? null,
    labelColor: ar.label_color ?? null,
    windowStart: ar.window_start ?? null,
    windowEnd: ar.window_end ?? null,
    nEvaluated: ar.n_evaluated ?? null,
    total: ar.total ?? null,
  };
  await prisma.arSnapshot.upsert({ where: { date }, create: { date, ...values }, update: values });
}

const num = (d: { toNumber(): number } | null): number | null => (d === null ? null : d.toNumber());

export async function loadSnapshots(): Promise<Snapshot[]> {
  const rows = await prisma.arSnapshot.findMany({ orderBy: { date: 'asc' } });
  return rows.map((r) => ({
    date: r.date.toISOString().slice(0, 10),
    at: r.at.toISOString().slice(0, 19),
    ar: num(r.ar),
    ma: num(r.ma),
    ir: num(r.ir),
    is_pct: num(r.isPct),
    in_pct: num(r.inPct),
    label: r.label,
    label_color: r.labelColor,
    window_start: r.windowStart,
    window_end: r.windowEnd,
    n_evaluated: r.nEvaluated,
    total: r.total,
  }));
}
