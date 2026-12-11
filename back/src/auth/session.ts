import type express from 'express';
import cookieSession from 'cookie-session';

export interface SessionData {
  email?: string;
  name?: string;
  oauthState?: string;
}

const DEV_SECRET = 'dev-only-insecure-session-secret';

export function sessionMiddleware(): express.RequestHandler {
  const production = process.env.NODE_ENV === 'production';
  const secret = process.env.SESSION_SECRET;
  if (production && !secret) throw new Error('SESSION_SECRET is required in production');
  return cookieSession({
    name: 'session',
    keys: [secret || DEV_SECRET],
    httpOnly: true,
    sameSite: 'lax',
    secure: production,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function getSession(req: express.Request): SessionData {
  return (req.session ?? {}) as SessionData;
}

export function setLoggedIn(req: express.Request, email: string, name: string): void {
  // Fresh object: drops oauthState and anything else from the pre-login session.
  req.session = { email, name };
}

export function clearSession(req: express.Request): void {
  req.session = null;
}
