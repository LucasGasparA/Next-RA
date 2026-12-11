/** Manual complaint ("Adicionar reclamação") — main.py 407-461. */
import { isoSeconds, pySlice, pyStrip, pyTruthy } from '../lib/pyFormat.js';
import type { ComplaintRecord } from './types.js';

export class ManualComplaintError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManualComplaintError';
  }
}

/** Python `(fields.get(k) or "").strip()` */
function strField(fields: Record<string, unknown>, k: string): string {
  const v = fields[k];
  return pyTruthy(v) ? pyStrip(String(v)) : '';
}

const DATE_RE = /^(\d{4})-(1[0-2]|0[1-9]|[1-9])-(3[01]|[12]\d|0[1-9]|[1-9]| [1-9])$/;

/** `datetime.strptime(s, "%Y-%m-%d").isoformat()`, or null on ValueError. */
function parseCreated(s: string): string | null {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]!.trim());
  const dim = mo === 2 ? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28) : [4, 6, 9, 11].includes(mo) ? 30 : 31;
  if (y < 1 || d > dim) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${m[1]}-${p(mo)}-${p(d)}T00:00:00`;
}

const FLOAT_RE = /^[+-]?(?:(?:\d(?:_?\d)*)?\.?\d(?:_?\d)*(?:[eE][+-]?\d(?:_?\d)*)?|\d(?:_?\d)*\.(?:[eE][+-]?\d(?:_?\d)*)?|inf(?:inity)?|nan)$/i;

/** Python `float(v)`; null where Python raises TypeError/ValueError. */
function pyFloat(v: unknown): number | null {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return null;
  const s = pyStrip(v);
  if (!FLOAT_RE.test(s)) return null;
  const lower = s.toLowerCase().replace(/_/g, '');
  if (/inf/.test(lower)) return lower.startsWith('-') ? -Infinity : Infinity;
  if (/nan/.test(lower)) return NaN;
  return Number(lower);
}

/**
 * Builds a record in the same shape as API complaints, marked source="manual".
 * `knownStatuses` = the 5 native codes + custom status names.
 * `newId()` returns a hex string (like `uuid4().hex`); the id is `"manual-" + first 12 chars`.
 */
export function buildManualComplaint(
  fieldsIn: unknown,
  knownStatuses: Set<string>,
  now: Date,
  newId: () => string,
): ComplaintRecord {
  const fields: Record<string, unknown> =
    fieldsIn !== null && typeof fieldsIn === 'object' && !Array.isArray(fieldsIn)
      ? (fieldsIn as Record<string, unknown>)
      : {};

  const title = pySlice(strField(fields, 'title'), 300);
  if (!title) throw new ManualComplaintError('Título é obrigatório.');

  const status = strField(fields, 'status');
  if (!knownStatuses.has(status)) throw new ManualComplaintError('Status inválido.');

  const created = parseCreated(strField(fields, 'created'));
  if (created === null) throw new ManualComplaintError('Data de criação inválida.');

  const scoreRaw = fields.score;
  let score: number | null = null;
  let evaluated = false;
  let solved = false;
  let dealAgain = false;
  if (scoreRaw !== null && scoreRaw !== undefined && scoreRaw !== '') {
    score = pyFloat(scoreRaw);
    if (score === null) throw new ManualComplaintError('Nota inválida.');
    if (!(score >= 0 && score <= 10)) throw new ManualComplaintError('Nota precisa estar entre 0 e 10.');
    evaluated = true;
    solved = pyTruthy(fields.solved);
    dealAgain = pyTruthy(fields.deal_again);
  }

  const originsRaw = fields.origins;
  const origins = Array.isArray(originsRaw)
    ? originsRaw.filter(pyTruthy).map((o) => pySlice(pyStrip(String(o)), 60)).slice(0, 20)
    : [];

  const ts = isoSeconds(now);
  return {
    id: 'manual-' + newId().slice(0, 12),
    source: 'manual',
    title,
    userCity: null,
    userState: null,
    status,
    created,
    score,
    evaluated,
    solved,
    dealAgain,
    complainOrigin: 'MANUAL',
    interactions: [],
    tag_origem: origins,
    categoria: pySlice(strField(fields, 'categoria'), 60) || null,
    responsavel: pySlice(strField(fields, 'responsavel'), 60) || null,
    first_seen: ts,
    last_seen: ts,
    deactivated_at: null,
  };
}
