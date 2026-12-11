import { randomUUID } from 'node:crypto';
import express from 'express';
import { STATUS_LABELS } from '../domain/colors.js';
import { buildManualComplaint, ManualComplaintError } from '../domain/manual.js';
import { nowSaoPaulo } from '../lib/time.js';
import { insertManualComplaint, setCategoria, setOrigins, setResponsavel } from '../repos/complaints.js';
import { listStatuses } from '../repos/statuses.js';
import { bodyOf, cut, locked, strip } from './util.js';

const NOT_FOUND = { ok: false, error: 'reclamação não encontrada' };
const truthy = (v: unknown): boolean => !(v === undefined || v === null || v === false || v === 0 || v === '');

export function complaintsRouter(): express.Router {
  const r = express.Router();

  r.post('/api/tag', locked(async (req, res) => {
    const b = bodyOf(req);
    const tags = Array.isArray(b.tags) ? b.tags.filter(truthy).map((t) => cut(strip(t), 60)) : [];
    if (await setOrigins(String(b.id ?? ''), tags)) res.json({ ok: true });
    else res.status(404).json(NOT_FOUND);
  }));

  r.post('/api/categoria', locked(async (req, res) => {
    const b = bodyOf(req);
    const v = truthy(b.categoria) ? String(b.categoria) : null;
    if (await setCategoria(String(b.id ?? ''), v)) res.json({ ok: true });
    else res.status(404).json(NOT_FOUND);
  }));

  r.post('/api/responsavel', locked(async (req, res) => {
    const b = bodyOf(req);
    const v = truthy(b.responsavel) ? String(b.responsavel) : null;
    if (await setResponsavel(String(b.id ?? ''), v)) res.json({ ok: true });
    else res.status(404).json(NOT_FOUND);
  }));

  r.post('/api/complaints/manual', locked(async (req, res) => {
    const known = new Set([...Object.keys(STATUS_LABELS), ...(await listStatuses()).map((s) => s.name)]);
    try {
      const record = buildManualComplaint(bodyOf(req), known, nowSaoPaulo(), () => randomUUID().replace(/-/g, ''));
      await insertManualComplaint(record);
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof ManualComplaintError) {
        res.status(400).json({ ok: false, error: err.message });
        return;
      }
      throw err;
    }
  }));

  return r;
}
