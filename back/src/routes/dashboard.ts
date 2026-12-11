import express from 'express';
import { buildDashboardData } from '../domain/metrics.js';
import { dbMutex } from '../lib/mutex.js';
import { nowSaoPaulo } from '../lib/time.js';
import { loadDb } from '../repos/complaints.js';
import { getSetting } from '../repos/settings.js';
import { loadSnapshots } from '../repos/snapshots.js';
import { runRefreshCycle } from '../services/refreshCycle.js';

export function dashboardRouter(): express.Router {
  const r = express.Router();

  r.get('/api/dashboard', async (req, res) => {
    const now = nowSaoPaulo();
    const data = await dbMutex.run(async () => buildDashboardData(await loadDb(), now));
    const [snapshots, token] = await Promise.all([loadSnapshots(), getSetting('refresh_token_enc')]);
    const { email, name, role } = req.user!;
    res.json({ data, snapshots, hasToken: token !== null, demo: process.env.RADAR_DEMO === '1', user: { email, name, role } });
  });

  r.post('/api/refresh', async (_req, res) => {
    try {
      const data = await runRefreshCycle(nowSaoPaulo());
      res.json({ ok: true, total_ativas: data.total_active });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  return r;
}
