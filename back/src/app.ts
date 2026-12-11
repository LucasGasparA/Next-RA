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
import { tokenRouter } from './routes/token.js';

export function createApp(): express.Express {
  const app = express();
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(express.json());
  app.use(sessionMiddleware());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use(authRouter());

  // Everything else under /api needs a logged-in user (/api/health and /api/me handled above).
  app.use('/api', requireAuth);
  app.use(dashboardRouter(), tokenRouter(), complaintsRouter(), listsRouter(), exportsRouter(), accessRouter(), configRouter());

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
