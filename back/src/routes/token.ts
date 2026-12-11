import express from 'express';
import { nowSaoPaulo } from '../lib/time.js';
import { requireAdmin } from '../auth/middleware.js';
import { applyNewToken } from '../services/refreshCycle.js';
import { bodyOf, strip } from './util.js';

export function tokenRouter(): express.Router {
  const r = express.Router();
  r.post('/api/token', requireAdmin, async (req, res) => {
    const error = await applyNewToken(strip(bodyOf(req).refresh_token), nowSaoPaulo());
    if (error) {
      res.status(400).json({ ok: false, error });
      return;
    }
    res.json({ ok: true });
  });
  return r;
}
