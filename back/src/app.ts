import express from 'express';
import { requireAuth } from './auth/middleware.js';
import { sessionMiddleware } from './auth/session.js';
import { accessRouter } from './routes/access.js';
import { authRouter } from './routes/auth.js';
import { complaintsRouter } from './routes/complaints.js';
import { configRouter } from './routes/config.js';
import { dashboardRouter } from './routes/dashboard.js';
import { exportsRouter } from './routes/exports.js';
import { listsRouter } from './routes/lists.js';

const INGEST_PATH = '/api/ingest';

export function createApp(): express.Express {
  const app = express();
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
  const smallJson = express.json();
  // /api/ingest gets its own, bigger parser below, only after the auth check.
  app.use((req, res, next) => (req.path === INGEST_PATH ? next() : smallJson(req, res, next)));
  app.use(sessionMiddleware());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use(authRouter());

  // Everything else under /api needs a logged-in user (/api/health and /api/me handled above).
  app.use('/api', requireAuth);
  // The extension's full listing can be large (thousands of complaints).
  app.use(INGEST_PATH, express.json({ limit: '10mb' }));
  app.use(dashboardRouter(), complaintsRouter(), listsRouter(), exportsRouter(), accessRouter(), configRouter());

  // JSON errors for the API; never leak stack traces.
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status = (err as { status?: number } | null)?.status;
    if (status === 400 || status === 413) {
      res.status(status).json({ ok: false, error: 'Requisição inválida.' });
      return;
    }
    console.error(err);
    res.status(500).json({ ok: false, error: 'Erro interno.' });
  });

  return app;
}
