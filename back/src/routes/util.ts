import type express from 'express';
import { dbMutex } from '../lib/mutex.js';

/** Python `(body.get(k) or "").strip()`-style helpers over untrusted JSON. */
export function bodyOf(req: express.Request): Record<string, unknown> {
  const b: unknown = req.body;
  return b !== null && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

export function strip(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v === undefined || v === null || v === false || v === 0 ? '' : String(v).trim();
}

/** First `n` code points. */
export function cut(s: string, n: number): string {
  return Array.from(s).slice(0, n).join('');
}

export function queryStr(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  return s || null;
}

/**
 * Runs the handler inside dbMutex, so a user edit never interleaves with a refresh's
 * re-read + merge + write (and edits that span several statements, like rename +
 * propagate, run as one unit with respect to the refresh).
 */
export function locked(fn: (req: express.Request, res: express.Response) => Promise<void>) {
  return (req: express.Request, res: express.Response): Promise<void> => dbMutex.run(() => fn(req, res));
}
