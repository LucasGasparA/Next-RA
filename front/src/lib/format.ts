/**
 * Formatação igual à do template Python (main.py `render_dashboard`).
 *
 * O JSON da API perde a diferença entre int e float do Python (100.0 chega como 100),
 * então quem chama diz se o valor era int no Python. Regras usadas no painel:
 *  - IR, IS, IN, AR, eval_rate, month_progress_pct, pct de status: sempre float no Python.
 *  - MA: int quando `statistics.mean` deu inteiro exato — descoberto pelo valor do critério
 *    "Nota do Consumidor" do RA1000, que o back já formata como o Python (`maIsInt`).
 *  - Contagens: sempre int.
 * Funções copiadas de back/src/lib/pyFormat.ts e back/src/domain/colors.ts — manter em sincronia.
 */
import { pyRound } from './pyRound';
import type { CustomStatus, GroupStats } from '../types';

/** Python `repr(float)` (também `str()` / `f"{v}"` de um float). */
export function pyFloatRepr(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const ax = Math.abs(x);
  if (ax >= 1e16 || ax < 1e-4) {
    const [mant, exp] = x.toExponential().split('e') as [string, string];
    const sign = exp.startsWith('-') ? '-' : '+';
    const digits = exp.replace(/^[+-]/, '');
    return `${mant}e${sign}${digits.padStart(2, '0')}`;
  }
  const s = String(x);
  return Number.isInteger(x) ? `${s}.0` : s;
}

/** Python `f"{x:.{nd}f}"` (half-even sobre o valor binário exato). */
export function pyFixed(x: number, nd: number): string {
  const r = pyRound(x, nd);
  const s = r.toFixed(nd);
  if ((x < 0 || Object.is(x, -0)) && !s.startsWith('-')) return `-${s}`;
  return s;
}

/** Python `f"{v}"` de um número que era `int` (isInt) ou `float` no Python. */
export function pyStr(v: number, isInt = false): string {
  return isInt ? String(v) : pyFloatRepr(v);
}

/** Python `fmt(v, suffix)`: `f"{v}{suffix}"` ou "—". */
export function fmt(v: number | null | undefined, suffix = '', isInt = false): string {
  return v === null || v === undefined ? '—' : `${pyStr(v, isInt)}${suffix}`;
}

/** Python `_br_num(v, decimals)`: `f"{v:.Nf}"` com vírgula decimal. */
export function brNum(v: number | null | undefined, decimals = 2): string {
  if (v === null || v === undefined) return '—';
  return pyFixed(v, decimals).replaceAll('.', ',');
}

/** O MA desse grupo era `int` no Python? (o critério do RA1000 traz o `str(ma)` do Python) */
export function maIsInt(stats: Pick<GroupStats, 'ma' | 'ra1000'>): boolean {
  if (stats.ma === null) return false;
  const crit = stats.ra1000.criteria.find((c) => c.label.startsWith('Nota do Consumidor'));
  if (crit) return !/[.e]/.test(crit.value);
  return Number.isInteger(stats.ma);
}

/** `fmt(stats['ma'])` com o mesmo int/float do Python. */
export function fmtMa(stats: Pick<GroupStats, 'ma' | 'ra1000'>): string {
  return fmt(stats.ma, '', maIsInt(stats));
}

const hex2 = (n: number): string => n.toString(16).toUpperCase().padStart(2, '0');

export function scoreColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return '#8B7FA3';
  const t = Math.max(0, Math.min(10, score)) / 10;
  const [r1, g1, b1] = [0xff, 0x6b, 0x6d]; // coral (ruim)
  const [r2, g2, b2] = [0x3d, 0xd6, 0x8c]; // mint (bom)
  const r = pyRound(r1 + (r2 - r1) * t);
  const g = pyRound(g1 + (g2 - g1) * t);
  const b = pyRound(b1 + (b2 - b1) * t);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

export function pctColor(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return '#8B7FA3';
  return scoreColor(pct / 10);
}

export const STATUS_LABELS: Readonly<Record<string, string>> = {
  PENDING: 'Pendente',
  ANSWERED: 'Respondida',
  FINISHED: 'Finalizada',
  FINISHED_NOT_EVALUATED: 'Finalizada (sem avaliação)',
  IN_TREATMENT: 'Em tratamento',
};

export const STATUS_COLORS: Readonly<Record<string, string>> = {
  PENDING: '#FFC93D',
  ANSWERED: '#B345F7',
  FINISHED: '#3DD68C',
  FINISHED_NOT_EVALUATED: '#C77DF0',
  IN_TREATMENT: '#FF8F5C',
};

export function combinedStatusLabels(customStatuses: CustomStatus[]): Record<string, string> {
  const labels: Record<string, string> = { ...STATUS_LABELS };
  for (const s of customStatuses) labels[s.name] = s.name;
  return labels;
}

export function combinedStatusColors(customStatuses: CustomStatus[]): Record<string, string> {
  const colors: Record<string, string> = { ...STATUS_COLORS };
  for (const s of customStatuses) colors[s.name] = s.color;
  return colors;
}

/** Python `sorted(d.items(), key=lambda x: -x[1])` (estável, na ordem de inserção). */
export function sortedByCountDesc(d: Record<string, number>): Array<[string, number]> {
  return Object.entries(d)
    .map((e, i) => [e, i] as const)
    .sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1])
    .map(([e]) => e);
}

/** Campos de data/hora "de parede" de uma string ISO ingênua (como o Python grava). */
export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function parseWallClock(iso: string): WallClock {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(iso);
  if (!m) return { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0 };
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: m[4] ? Number(m[4]) : 0,
    minute: m[5] ? Number(m[5]) : 0,
    second: m[6] ? Number(m[6]) : 0,
  };
}

const p2 = (n: number): string => String(n).padStart(2, '0');

/** `strftime("%d/%m")` */
export function ddmm(iso: string): string {
  const w = parseWallClock(iso);
  return `${p2(w.day)}/${p2(w.month)}`;
}

/** `strftime("%d/%m/%Y às %H:%M")` */
export function updatedStr(iso: string): string {
  const w = parseWallClock(iso);
  return `${p2(w.day)}/${p2(w.month)}/${String(w.year).padStart(4, '0')} às ${p2(w.hour)}:${p2(w.minute)}`;
}

const wallMs = (w: WallClock): number => Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);

/** Horário de parede de São Paulo agora (o servidor Python usava `datetime.now()` em SP). */
export function nowSaoPaulo(date: Date = new Date()): WallClock {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

/** Horas entre `updated_at` (ISO ingênuo) e `now` (ambos horário de parede). */
export function staleHours(updatedAt: string, now: WallClock): number {
  return (wallMs(now) - wallMs(parseWallClock(updatedAt))) / 3_600_000;
}
