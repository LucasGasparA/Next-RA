/** Merge of freshly fetched API complaints into the DB (main.py 336-404). */
import { isoSeconds } from '../lib/pyFormat.js';
import type { ComplaintRecord, Db, RawComplaint } from './types.js';

/** Python: c.get("id") or c.get("legacyId"); null when the complaint has no usable id. */
export function rawComplaintId(c: RawComplaint): string | null {
  const rawId = c.id || c.legacyId;
  return rawId === null || rawId === undefined ? null : String(rawId);
}

/**
 * - new complaints enter with tag_origem/categoria/responsavel = null;
 * - existing ones get API fields refreshed, keeping tag_origem/categoria/responsavel/first_seen;
 * - missing ones get deactivated_at (only when `complete`; never source="manual");
 * - reappearing ones are reactivated (deactivated_at = null).
 *
 * A partial fetch (`complete=false`) never deactivates anything. Returns a new Db;
 * the input is not mutated.
 */
export function mergeComplaints(db: Db, fetched: RawComplaint[], complete: boolean, now: Date): Db {
  const out: Db = structuredClone(db);
  const ts = isoSeconds(now);
  const fetchedIds = new Set<string>();

  for (const c of fetched) {
    const cid = rawComplaintId(c);
    if (cid === null) continue;
    fetchedIds.add(cid);

    const existing: Partial<ComplaintRecord> = out.complaints[cid] ?? {};
    const record = { ...structuredClone(c) } as ComplaintRecord;
    record.id = cid;
    record.tag_origem = existing.tag_origem ?? null;
    record.categoria = existing.categoria ?? null;
    record.responsavel = existing.responsavel ?? null;
    record.first_seen = 'first_seen' in existing ? (existing.first_seen ?? null) : ts;
    record.last_seen = ts;
    record.deactivated_at = null;
    out.complaints[cid] = record;
  }

  if (complete) {
    for (const [cid, rec] of Object.entries(out.complaints)) {
      // manual complaints never come from the API listing
      if (rec.source === 'manual') continue;
      if (!fetchedIds.has(cid) && (rec.deactivated_at === null || rec.deactivated_at === undefined)) {
        rec.deactivated_at = ts;
      }
    }
  }

  out.last_sync = { at: ts, complete, fetched: fetchedIds.size };
  return out;
}
