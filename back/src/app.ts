import express from 'express';
import { sessionMiddleware } from './auth/session.js';
import { authRouter } from './routes/auth.js';

export function createApp(): express.Express {
  const app = express();
  if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(express.json());
  app.use(sessionMiddleware());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use(authRouter());

  return app;
}
