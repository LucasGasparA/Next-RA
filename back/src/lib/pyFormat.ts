/**
 * Helpers that replicate Python formatting/numeric semantics used by the domain
 * (main.py): float repr, `f"{v:.Nf}"`, `statistics.mean`, `datetime.isoformat`.
 */
import { pyRound } from './pyRound.js';

const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

/** Python `repr(float)` (also `str()` / `f"{v}"` of a float). */
export function pyFloatRepr(x: number): string {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const ax = Math.abs(x);
  if (ax >= 1e16 || ax < 1e-4) {
    // Python switches to exponent notation outside [1e-4, 1e16); 2-digit exponent minimum.
    const [mant, exp] = x.toExponential().split('e') as [string, string];
    const sign = exp.startsWith('-') ? '-' : '+';
    const digits = exp.replace(/^[+-]/, '');
    return `${mant}e${sign}${digits.padStart(2, '0')}`;
  }
  const s = String(x);
  return Number.isInteger(x) ? `${s}.0` : s;
}

/** Python `f"{x:.{nd}f}"` (half-even on the exact binary value). */
export function pyFixed(x: number, nd: number): string {
  const r = pyRound(x, nd);
  const s = r.toFixed(nd);
  if ((x < 0 || Object.is(x, -0)) && !s.startsWith('-')) return `-${s}`;
  return s;
}

const dv = new DataView(new ArrayBuffer(8));

function decompose(x: number): { mant: bigint; exp: number } {
  dv.setFloat64(0, x);
  const bits = dv.getBigUint64(0);
  const negative = bits >> 63n === 1n;
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  const mant = expBits === 0 ? frac : frac | (1n << 52n);
  const exp = (expBits === 0 ? 1 : expBits) - 1075;
  return { mant: negative ? -mant : mant, exp };
}

function ldexp(x: number, e: number): number {
  let r = x;
  let k = e;
  while (k > 1000) {
    r *= 2 ** 1000;
    k -= 1000;
  }
  while (k < -1000) {
    r *= 2 ** -1000;
    k += 1000;
  }
  return r * 2 ** k;
}

const bitLength = (n: bigint): number => (n === 0n ? 0 : n.toString(2).length);

/**
 * Python `statistics.mean` for ints/floats: exact rational mean, correctly
 * rounded. `isInt` reports whether Python would return an `int` (all inputs
 * integral and the mean is an exact integer) — that changes how it prints.
 */
export function pyMean(values: number[]): { value: number; isInt: boolean } {
  const n = values.length;
  if (n === 0) throw new Error('mean requires at least one data point');
  const allInt = values.every((v) => Number.isInteger(v));
  const parts = values.map(decompose);
  const minExp = Math.min(...parts.map((p) => p.exp));
  let num = 0n;
  for (const p of parts) num += p.mant << BigInt(p.exp - minExp);
  const den = BigInt(n);
  if (num === 0n) return { value: 0, isInt: allInt };
  const negative = num < 0n;
  const a = negative ? -num : num;
  // Scale so the quotient has ~66 significant bits whatever the exponent spread
  // (a 0 score decomposes with exp -1074, which used to make q overflow to Infinity).
  const k = bitLength(den) - bitLength(a) + 66;
  let q: bigint;
  let rem: bigint;
  if (k >= 0) {
    const scaled = a << BigInt(k);
    q = scaled / den;
    rem = scaled % den;
  } else {
    const d = den << BigInt(-k);
    q = a / d;
    rem = a % d;
  }
  const sticky = rem === 0n ? 0n : 1n;
  const value = ldexp(Number((q << 1n) | sticky), minExp - k - 1);
  const isInt = allInt && exactIntMean(values);
  return { value: negative ? -value : value, isInt };
}

function exactIntMean(values: number[]): boolean {
  let sum = 0n;
  for (const v of values) sum += BigInt(v);
  return sum % BigInt(values.length) === 0n;
}

/** Python `datetime.isoformat(timespec="seconds")` from the Date's LOCAL fields. */
export function isoSeconds(d: Date): string {
  return (
    `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

/** Python `datetime.isoformat()` (microseconds only when non-zero) from LOCAL fields. */
export function isoDefault(d: Date): string {
  const ms = d.getMilliseconds();
  return ms ? `${isoSeconds(d)}.${pad(ms * 1000, 6)}` : isoSeconds(d);
}

export interface IsoParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  micro: number;
  /** offset as printed by Python isoformat ("+HH:MM"), or null when naive */
  tz: string | null;
}

const ISO_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,6})\d*)?)?)?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

/** `calendar.monthrange(year, month)[1]` */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Subset of Python's `datetime.fromisoformat` (extended format). Null = ValueError. */
export function parseIso(s: string): IsoParts | null {
  const m = ISO_RE.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = m[4] ? Number(m[4]) : 0;
  const minute = m[5] ? Number(m[5]) : 0;
  const second = m[6] ? Number(m[6]) : 0;
  const micro = m[7] ? Number(m[7].padEnd(6, '0')) : 0;
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;
  let tz: string | null = null;
  if (m[8]) {
    if (m[8] === 'Z') tz = '+00:00';
    else {
      const raw = m[8].replace(':', '');
      const hh = Number(raw.slice(1, 3));
      const mm = raw.length > 3 ? Number(raw.slice(3, 5)) : 0;
      if (hh > 23 || mm > 59) return null;
      tz = `${raw[0]}${pad(hh)}:${pad(mm)}`;
    }
  }
  return { year, month, day, hour, minute, second, micro, tz };
}

/** Python `datetime.isoformat()` of parsed parts. */
export function formatIso(p: IsoParts): string {
  const base =
    `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}` +
    `T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
  return base + (p.micro ? `.${pad(p.micro, 6)}` : '') + (p.tz ?? '');
}

/** Python truthiness for JSON-ish values. */
export function pyTruthy(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v !== null && typeof v === 'object') return Object.keys(v).length > 0;
  return Boolean(v);
}

/** Python `s[:n]` (slices by code point, not UTF-16 unit). */
export function pySlice(s: string, n: number): string {
  const cps = Array.from(s);
  return cps.length <= n ? s : cps.slice(0, n).join('');
}

/** Python `str.strip()` (Unicode whitespace). */
export function pyStrip(s: string): string {
  return s.replace(/^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/gu, '');
}
