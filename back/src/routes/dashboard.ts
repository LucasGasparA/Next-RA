import express from 'express';
import { z } from 'zod';
import { buildDashboardData } from '../domain/metrics.js';
import type { RawComplaint } from '../domain/types.js';
import { dbMutex } from '../lib/mutex.js';
import { nowSaoPaulo } from '../lib/time.js';
import { loadDb } from '../repos/complaints.js';
import { loadSnapshots } from '../repos/snapshots.js';
import { IngestRejected, ingestComplaints, ingestDemoFixture } from '../services/ingest.js';

const isDemo = (): boolean => process.env.RADAR_DEMO === '1';

export const MAX_INGEST_ITEMS = 20_000;

const hasId = (v: unknown): boolean => (typeof v === 'string' && v !== '') || (typeof v === 'number' && v !== 0);

// Every field the domain code (metrics, merge, report, export) reads, with the types it
// assumes; null/missing is tolerated like in the Python. Other fields pass through untouched.
const str = z.string().nullish();
const bool = z.boolean().nullish();
const idField = z.union([z.string(), z.number()]).nullish();
const itemSchema = z
  .looseObject({
    id: idField,
    legacyId: idField,
    title: str,
    created: str,
    status: str,
    complainOrigin: str,
    userCity: str,
    userState: str,
    evaluated: bool,
    solved: bool,
    dealAgain: bool,
    score: z.number().finite().nullish(),
    interactions: z.array(z.unknown()).nullish(),
  })
  .refine((it) => hasId(it.id) || hasId(it.legacyId), { message: 'Cada reclamação precisa de id ou legacyId.' });

const ingestSchema = z.object({
  items: z.array(itemSchema).max(MAX_INGEST_ITEMS, { message: `No máximo ${MAX_INGEST_ITEMS} reclamações por envio.` }),
  complete: z.boolean(),
});

function ingestError(issues: z.core.$ZodIssue[]): string {
  const issue = issues[0];
  if (!issue) return 'Requisição inválida.';
  if (issue.code === 'custom' || (issue.code === 'too_big' && issue.path.length === 1)) return issue.message;
  const [top, index, field] = issue.path;
  if (top === 'items' && typeof index === 'number') {
    return field === undefined
      ? `Reclamação ${index + 1} inválida.`
      : `Reclamação ${index + 1} inválida: campo "${String(field)}" com formato inesperado.`;
  }
  return 'Requisição inválida: envie {items, complete}.';
}

export function dashboardRouter(): express.Router {
  const r = express.Router();

  r.get('/api/dashboard', async (req, res) => {
    const now = nowSaoPaulo();
    const { data, hasData } = await dbMutex.run(async () => {
      const db = await loadDb();
      return { data: buildDashboardData(db, now), hasData: db.last_sync !== undefined || Object.keys(db.complaints).length > 0 };
    });
    const snapshots = await loadSnapshots();
    const { email, name, role } = req.user!;
    res.json({ data, snapshots, hasData, demo: isDemo(), user: { email, name, role } });
  });

  // Complaints fetched by the browser extension from inside a logged-in Reclame Aqui tab.
  r.post('/api/ingest', async (req, res) => {
    const parsed = ingestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: ingestError(parsed.error.issues) });
      return;
    }
    // `source` is ours ("manual" complaints are never deactivated): never take it from outside.
    const items = parsed.data.items.map((it) => {
      const { source: _drop, ...rest } = it;
      return rest as RawComplaint;
    });
    try {
      const data = await ingestComplaints(items, parsed.data.complete, nowSaoPaulo());
      res.json({ ok: true, total_ativas: data.total_active });
    } catch (err) {
      if (!(err instanceof IngestRejected)) throw err;
      res.status(400).json({ ok: false, error: err.message });
    }
  });

  // Only the demo refreshes on the server; the real data comes through /api/ingest.
  r.post('/api/refresh', async (_req, res) => {
    if (!isDemo()) {
      res.status(410).json({ ok: false, error: 'Use Atualizar agora com a extensão.' });
      return;
    }
    const data = await ingestDemoFixture(nowSaoPaulo());
    res.json({ ok: true, total_ativas: data.total_active });
  });

  return r;
}
