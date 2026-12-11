import crypto from 'node:crypto';
import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import { exchangeCodeForIdentity } from '../auth/google.js';
import { requireAuth } from '../auth/middleware.js';
import { normalizeEmail, resolveRole } from '../auth/roles.js';
import { clearSession, getSession, setLoggedIn } from '../auth/session.js';
import { touchLastLogin } from '../repos/users.js';

const SCOPES = ['openid', 'email', 'profile'];

function redirectUri(): string {
  const base = (process.env.PUBLIC_URL || 'http://localhost:8080').trim().replace(/\/+$/, '');
  return `${base}/auth/google/callback`;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

export function authRouter(): express.Router {
  const r = express.Router();

  r.get('/auth/google', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const secret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !secret) {
      res.redirect('/login?error=config');
      return;
    }
    const state = crypto.randomBytes(24).toString('hex');
    req.session = { ...getSession(req), oauthState: state };
    const client = new OAuth2Client(clientId, secret, redirectUri());
    const url = client.generateAuthUrl({
      redirect_uri: redirectUri(),
      scope: SCOPES,
      state,
      prompt: 'select_account',
      response_type: 'code',
    });
    res.redirect(url);
  });

  r.get('/auth/google/callback', async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      res.redirect('/login?error=config');
      return;
    }
    const expected = getSession(req).oauthState;
    const state = str(req.query.state);
    // The state is single-use: drop it whatever happens next.
    if (req.session) req.session = { ...getSession(req), oauthState: undefined };
    if (!expected || !state || !safeEqual(expected, state)) {
      res.redirect('/login?error=state');
      return;
    }
    const code = str(req.query.code);
    if (req.query.error || !code) {
      res.redirect('/login?error=google');
      return;
    }
    let identity;
    try {
      identity = await exchangeCodeForIdentity(code, redirectUri());
    } catch {
      res.redirect('/login?error=google');
      return;
    }
    if (!identity.emailVerified) {
      res.redirect('/login?error=unverified');
      return;
    }
    const email = normalizeEmail(identity.email);
    const role = await resolveRole(email);
    if (!role) {
      res.redirect('/login?error=not_allowed');
      return;
    }
    if (role !== 'super') await touchLastLogin(email);
    setLoggedIn(req, email, identity.name || email);
    res.redirect('/');
  });

  r.post('/api/logout', (req, res) => {
    clearSession(req);
    res.json({ ok: true });
  });

  r.get('/api/me', requireAuth, (req, res) => {
    const u = req.user!;
    res.json({ email: u.email, name: u.name, role: u.role });
  });

  // Local development only, evaluated when the app is built.
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_LOGIN === '1') {
    r.get('/auth/dev-login', async (req, res) => {
      const raw = str(req.query.email);
      const email = raw ? normalizeEmail(raw) : '';
      const role = email ? await resolveRole(email) : null;
      if (!role) {
        res.redirect('/login?error=not_allowed');
        return;
      }
      if (role !== 'super') await touchLastLogin(email);
      setLoggedIn(req, email, email);
      res.redirect('/');
    });
  }

  return r;
}
