import type express from 'express';
import { resolveRole, type Role } from './roles.js';
import { clearSession, getSession } from './session.js';

export interface AuthUser {
  email: string;
  name: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function isApi(req: express.Request): boolean {
  return /^\/api(\/|$|\?)/.test(req.originalUrl);
}

export const requireAuth: express.RequestHandler = async (req, res, next) => {
  try {
    const s = getSession(req);
    if (!s.email) {
      if (isApi(req)) res.status(401).json({ ok: false, error: 'Não autenticado.' });
      else res.redirect('/login');
      return;
    }
    const role = await resolveRole(s.email);
    if (!role) {
      clearSession(req);
      if (isApi(req)) res.status(401).json({ ok: false, error: 'Acesso removido.' });
      else res.redirect('/login?error=revoked');
      return;
    }
    req.user = { email: s.email, name: s.name ?? s.email, role };
    next();
  } catch (err) {
    next(err);
  }
};

export const requireAdmin: express.RequestHandler = (req, res, next) => {
  if (req.user?.role === 'super' || req.user?.role === 'admin') {
    next();
    return;
  }
  res.status(403).json({ ok: false, error: 'Você não tem permissão para isso.' });
};
