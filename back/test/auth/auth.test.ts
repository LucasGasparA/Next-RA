import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import { truncateAll } from '../repos/helpers.js';
import { addUser, deleteUser, getUser } from '../../src/repos/users.js';
import { loginAs } from '../helpers/auth.js';

vi.mock('../../src/auth/google.js', () => ({ exchangeCodeForIdentity: vi.fn() }));

import { exchangeCodeForIdentity } from '../../src/auth/google.js';
import { createApp } from '../../src/app.js';
import { requireAdmin, requireAuth } from '../../src/auth/middleware.js';

const mockExchange = vi.mocked(exchangeCodeForIdentity);
const saved = { ...process.env };

function setEnv(extra: Record<string, string | undefined> = {}): void {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DEV_LOGIN: '1',
    SESSION_SECRET: 'a'.repeat(64),
    GOOGLE_CLIENT_ID: 'cid',
    GOOGLE_CLIENT_SECRET: 'csecret',
    SUPER_ADMINS: 'Boss@Nextfit.com.br, other@nextfit.com.br',
    PUBLIC_URL: 'https://nextra.example/',
  });
  for (const [k, v] of Object.entries(extra)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

beforeEach(async () => {
  await truncateAll();
  mockExchange.mockReset();
  setEnv();
});
afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
});

async function startGoogle(agent: ReturnType<typeof request.agent>): Promise<string> {
  const res = await agent.get('/auth/google');
  expect(res.status).toBe(302);
  const loc = new URL(res.headers.location as string);
  expect(loc.origin + loc.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(loc.searchParams.get('redirect_uri')).toBe('https://nextra.example/auth/google/callback');
  expect(loc.searchParams.get('scope')).toBe('openid email profile');
  expect(loc.searchParams.get('prompt')).toBe('select_account');
  expect(loc.searchParams.get('client_id')).toBe('cid');
  return loc.searchParams.get('state') as string;
}

describe('google login', () => {
  it('redirects to config error when credentials are missing', async () => {
    setEnv({ GOOGLE_CLIENT_ID: undefined });
    const res = await request(createApp()).get('/auth/google');
    expect(res.headers.location).toBe('/login?error=config');
  });

  it('rejects wrong state', async () => {
    const agent = request.agent(createApp());
    await startGoogle(agent);
    const res = await agent.get('/auth/google/callback').query({ code: 'x', state: 'wrong' });
    expect(res.headers.location).toBe('/login?error=state');
    expect(mockExchange).not.toHaveBeenCalled();
  });

  it('rejects callback without a prior session state', async () => {
    const res = await request(createApp()).get('/auth/google/callback').query({ code: 'x', state: 'y' });
    expect(res.headers.location).toBe('/login?error=state');
  });

  it('rejects emails not allowed', async () => {
    mockExchange.mockResolvedValue({ email: 'nobody@x.com', emailVerified: true, name: 'N' });
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    const res = await agent.get('/auth/google/callback').query({ code: 'c', state });
    expect(res.headers.location).toBe('/login?error=not_allowed');
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('rejects unverified emails even if allowed', async () => {
    await addUser('a@x.com', 'admin', null);
    mockExchange.mockResolvedValue({ email: 'a@x.com', emailVerified: false, name: 'A' });
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    const res = await agent.get('/auth/google/callback').query({ code: 'c', state });
    expect(res.headers.location).toBe('/login?error=unverified');
  });

  it('maps exchange failure and google error to error=google', async () => {
    mockExchange.mockRejectedValue(new Error('boom'));
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    expect((await agent.get('/auth/google/callback').query({ code: 'c', state })).headers.location).toBe(
      '/login?error=google',
    );
    const a2 = request.agent(createApp());
    const s2 = await startGoogle(a2);
    expect((await a2.get('/auth/google/callback').query({ error: 'access_denied', state: s2 })).headers.location).toBe(
      '/login?error=google',
    );
  });

  it('state cannot be replayed', async () => {
    mockExchange.mockResolvedValue({ email: 'boss@nextfit.com.br', emailVerified: true, name: 'Boss' });
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    expect((await agent.get('/auth/google/callback').query({ code: 'c', state })).headers.location).toBe('/');
    const again = await agent.get('/auth/google/callback').query({ code: 'c', state });
    expect(again.headers.location).toBe('/login?error=state');
  });

  it('super admin logs in (case-insensitive) and /api/me says super; no touchLastLogin row needed', async () => {
    mockExchange.mockResolvedValue({ email: ' BOSS@nextfit.com.br ', emailVerified: true, name: 'Boss' });
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    const res = await agent.get('/auth/google/callback').query({ code: 'c', state });
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');
    const me = await agent.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ email: 'boss@nextfit.com.br', name: 'Boss', role: 'super' });
    expect(mockExchange).toHaveBeenCalledWith('c', 'https://nextra.example/auth/google/callback');
  });

  it('allowed user logs in, lastLogin set; after deleteUser next request is 401', async () => {
    await addUser('u@x.com', 'usuario', 'boss@nextfit.com.br');
    mockExchange.mockResolvedValue({ email: 'U@x.com', emailVerified: true, name: 'U' });
    const agent = request.agent(createApp());
    const state = await startGoogle(agent);
    await agent.get('/auth/google/callback').query({ code: 'c', state });
    expect((await agent.get('/api/me')).body.role).toBe('usuario');
    expect((await getUser('u@x.com'))?.lastLogin).not.toBeNull();
    await deleteUser('u@x.com');
    const res = await agent.get('/api/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: 'Acesso removido.' });
    // session was cleared
    const res2 = await agent.get('/api/me');
    expect(res2.body).toEqual({ ok: false, error: 'Não autenticado.' });
  });
});

describe('middleware', () => {
  it('unauthenticated api → 401 json; non-api → redirect /login', async () => {
    const app = createApp();
    app.get('/page', requireAuth, (_req, res) => res.send('ok'));
    const api = await request(app).get('/api/me');
    expect(api.status).toBe(401);
    expect(api.body).toEqual({ ok: false, error: 'Não autenticado.' });
    const page = await request(app).get('/page');
    expect(page.status).toBe(302);
    expect(page.headers.location).toBe('/login');
  });

  it('revoked access on non-api path clears session and redirects to /login?error=revoked', async () => {
    await addUser('u@x.com', 'usuario', null);
    const app = createApp();
    app.get('/page', requireAuth, (_req, res) => res.send('ok'));
    const agent = request.agent(app);
    await loginAs(agent, 'u@x.com');
    expect((await agent.get('/page')).text).toBe('ok');
    await deleteUser('u@x.com');
    const res = await agent.get('/page');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?error=revoked');
    expect((await agent.get('/page')).headers.location).toBe('/login');
  });

  it('role changes take effect on the next request; usuario gets 403 on requireAdmin', async () => {
    await addUser('u@x.com', 'usuario', null);
    const app = createApp();
    const r = express.Router();
    r.get('/admin-only', requireAuth, requireAdmin, (_req, res) => res.json({ ok: true }));
    app.use('/api', r);
    const agent = request.agent(app);
    await loginAs(agent, 'u@x.com');
    const denied = await agent.get('/api/admin-only');
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ ok: false, error: 'Você não tem permissão para isso.' });
    const { setUserRole } = await import('../../src/repos/users.js');
    await setUserRole('u@x.com', 'admin');
    expect((await agent.get('/api/admin-only')).status).toBe(200);
  });

  it('super passes requireAdmin', async () => {
    const app = createApp();
    app.get('/api/x', requireAuth, requireAdmin, (_req, res) => res.json({ ok: true }));
    const agent = request.agent(app);
    await loginAs(agent, 'boss@nextfit.com.br');
    expect((await agent.get('/api/x')).status).toBe(200);
  });

  it('role is never stored in the cookie', async () => {
    const agent = request.agent(createApp());
    const res = await agent.get('/auth/dev-login').query({ email: 'boss@nextfit.com.br' });
    const raw = (res.headers['set-cookie'] as unknown as string[]).join(';');
    const b64 = /session=([^;]+)/.exec(raw)![1]!;
    const payload = JSON.parse(Buffer.from(decodeURIComponent(b64), 'base64').toString());
    expect(payload).toEqual({ email: 'boss@nextfit.com.br', name: 'boss@nextfit.com.br' });
    expect(raw).toMatch(/httponly/i);
    expect(raw).toMatch(/samesite=lax/i);
  });
});

describe('logout and dev-login', () => {
  it('POST /api/logout clears the session', async () => {
    const agent = request.agent(createApp());
    await loginAs(agent, 'boss@nextfit.com.br');
    expect((await agent.get('/api/me')).status).toBe(200);
    const out = await agent.post('/api/logout');
    expect(out.status).toBe(200);
    expect(out.body).toEqual({ ok: true });
    expect((await agent.get('/api/me')).status).toBe(401);
  });

  it('dev-login unknown email → not_allowed', async () => {
    const res = await request(createApp()).get('/auth/dev-login').query({ email: 'nobody@x.com' });
    expect(res.headers.location).toBe('/login?error=not_allowed');
  });

  it('dev-login is 404 with NODE_ENV=production even if DEV_LOGIN=1', async () => {
    setEnv({ NODE_ENV: 'production' });
    const res = await request(createApp()).get('/auth/dev-login').query({ email: 'boss@nextfit.com.br' });
    expect(res.status).toBe(404);
  });

  it('dev-login is 404 without DEV_LOGIN=1', async () => {
    setEnv({ DEV_LOGIN: undefined });
    const res = await request(createApp()).get('/auth/dev-login').query({ email: 'boss@nextfit.com.br' });
    expect(res.status).toBe(404);
  });

  it('production requires SESSION_SECRET', () => {
    setEnv({ NODE_ENV: 'production', SESSION_SECRET: undefined });
    expect(() => createApp()).toThrow(/SESSION_SECRET/);
  });
});
