import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { getUser } from '../../src/repos/users.js';
import { ADMIN, SUPER, USER, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

describe('access management', () => {
  it('usuario gets 403 on access and token', async () => {
    const a = await agentAs(USER);
    expect((await a.get('/api/access')).status).toBe(403);
    expect((await a.post('/api/access').send({ email: 'x@y.com', role: 'usuario' })).status).toBe(403);
    expect((await a.post('/api/token').send({ refresh_token: 'x' })).status).toBe(403);
    expect((await a.get('/api/dashboard')).status).toBe(200);
  });

  it('unauthenticated gets 401', async () => {
    expect((await request(createApp()).get('/api/access')).status).toBe(401);
  });

  it('lists super admins and users with ISO dates', async () => {
    const a = await agentAs(ADMIN);
    const res = await a.get('/api/access');
    expect(res.status).toBe(200);
    expect(res.body.superAdmins).toEqual([SUPER]);
    const u = res.body.users.find((x: { email: string }) => x.email === USER);
    expect(Object.keys(u).sort()).toEqual(['addedAt', 'addedBy', 'email', 'lastLogin', 'role']);
    expect(u.addedBy).toBe(SUPER);
    expect(new Date(u.addedAt).toISOString()).toBe(u.addedAt);
    expect(u.lastLogin).toBeNull();
  });

  it('add: validation, duplicates, super admins; then role change and delete', async () => {
    const a = await agentAs(ADMIN);
    for (const email of ['', 'semarroba', 'a@b', 'a@'.padEnd(210, 'x') + '.com']) {
      const r = await a.post('/api/access').send({ email, role: 'usuario' });
      expect(r.status).toBe(400);
      expect(r.body).toEqual({ ok: false, error: 'Informe um e-mail válido.' });
    }
    expect((await a.post('/api/access').send({ email: 'n@x.com', role: 'root' })).status).toBe(400);
    const dup = await a.post('/api/access').send({ email: USER.toUpperCase(), role: 'admin' });
    expect(dup.status).toBe(400);
    expect(dup.body.error).toBe('Esse e-mail já tem acesso.');
    const sup = await a.post('/api/access').send({ email: SUPER, role: 'usuario' });
    expect(sup.status).toBe(400);
    expect(sup.body.error).toBe('Super admins são definidos no servidor e não podem ser alterados aqui.');

    const ok = await a.post('/api/access').send({ email: ' New@X.com ', role: 'usuario' });
    expect(ok.body.ok).toBe(true);
    expect(ok.body.users.some((u: { email: string }) => u.email === 'new@x.com')).toBe(true);
    expect((await getUser('new@x.com'))?.addedBy).toBe(ADMIN);

    const role = await a.post('/api/access/role').send({ email: 'new@x.com', role: 'admin' });
    expect(role.body.ok).toBe(true);
    expect((await getUser('new@x.com'))?.role).toBe('admin');
    expect((await a.post('/api/access/role').send({ email: SUPER, role: 'usuario' })).body.error).toBe(
      'Super admins são definidos no servidor e não podem ser alterados aqui.',
    );
    const self = await a.post('/api/access/role').send({ email: ADMIN, role: 'usuario' });
    expect(self.status).toBe(400);
    expect(self.body.error).toBe('Você não pode remover nem rebaixar o seu próprio acesso.');
    expect((await a.post('/api/access/delete').send({ email: ADMIN })).body.error).toBe(
      'Você não pode remover nem rebaixar o seu próprio acesso.',
    );
    expect((await a.post('/api/access/delete').send({ email: SUPER })).body.error).toBe(
      'Super admins são definidos no servidor e não podem ser alterados aqui.',
    );
    const del = await a.post('/api/access/delete').send({ email: 'new@x.com' });
    expect(del.body.ok).toBe(true);
    expect(await getUser('new@x.com')).toBeNull();
  });
});
