import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ADMIN, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

describe('dashboard / refresh / token', () => {
  it('requires auth', async () => {
    const res = await request(createApp()).get('/api/dashboard');
    expect(res.status).toBe(401);
    expect((await request(createApp()).post('/api/refresh')).status).toBe(401);
  });

  it('demo refresh then dashboard', async () => {
    const a = await agentAs(ADMIN);
    const r = await a.post('/api/refresh');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, total_ativas: 20 });
    const d = await a.get('/api/dashboard');
    expect(d.status).toBe(200);
    expect(d.body.data.total_active).toBe(20);
    expect(d.body.demo).toBe(true);
    expect(d.body.hasToken).toBe(false);
    expect(d.body.user).toEqual({ email: ADMIN, name: ADMIN, role: 'admin' });
    expect(d.body.snapshots).toHaveLength(1);
  });

  it('refresh failure returns 500 with the message', async () => {
    process.env.RADAR_DEMO = '0';
    const a = await agentAs(ADMIN);
    const r = await a.post('/api/refresh');
    expect(r.status).toBe(500);
    expect(r.body.ok).toBe(false);
    expect(typeof r.body.error).toBe('string');
  });

  it('token: demo ok; empty token outside demo is 400', async () => {
    const a = await agentAs(ADMIN);
    expect((await a.post('/api/token').send({ refresh_token: 'x' })).body).toEqual({ ok: true });
    process.env.RADAR_DEMO = '0';
    const bad = await a.post('/api/token').send({});
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ ok: false, error: 'Cole o refresh_token antes de continuar.' });
  });
});
