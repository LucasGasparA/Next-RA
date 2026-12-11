import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadDb } from '../../src/repos/complaints.js';
import { getSetting } from '../../src/repos/settings.js';
import { ADMIN, USER, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

const items = [
  { id: 'a1', title: 'Um', created: '2026-09-01T10:00:00', status: 'PENDING' },
  { id: 'a2', title: 'Dois', created: '2026-09-02T10:00:00', status: 'ANSWERED' },
];

describe('dashboard / refresh', () => {
  it('requires auth', async () => {
    const app = createApp();
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
    expect((await request(app).post('/api/refresh')).status).toBe(401);
    expect((await request(app).post('/api/ingest').send({ items, complete: true })).status).toBe(401);
  });

  it('no data yet: hasData false; demo refresh loads the fixture through ingest', async () => {
    const a = await agentAs(ADMIN);
    const before = await a.get('/api/dashboard');
    expect(before.body.hasData).toBe(false);
    expect(before.body).not.toHaveProperty('hasToken');
    const r = await a.post('/api/refresh');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, total_ativas: 20 });
    const d = await a.get('/api/dashboard');
    expect(d.status).toBe(200);
    expect(d.body.data.total_active).toBe(20);
    expect(d.body.demo).toBe(true);
    expect(d.body.hasData).toBe(true);
    expect(d.body.user).toEqual({ email: ADMIN, name: ADMIN, role: 'admin' });
    expect(d.body.snapshots).toHaveLength(1);
  });

  it('outside demo /api/refresh is gone (410) and never calls the network', async () => {
    process.env.RADAR_DEMO = '0';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const a = await agentAs(ADMIN);
      const r = await a.post('/api/refresh');
      expect(r.status).toBe(410);
      expect(r.body).toEqual({ ok: false, error: 'Use Atualizar agora com a extensão.' });
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('/api/token no longer exists', async () => {
    const a = await agentAs(ADMIN);
    expect((await a.post('/api/token').send({ refresh_token: 'x' })).status).toBe(404);
  });
});

describe('POST /api/ingest', () => {
  it('any role can ingest; stores complaints, last_sync and a snapshot', async () => {
    process.env.RADAR_DEMO = '0';
    const a = await agentAs(USER);
    const r = await a.post('/api/ingest').send({ items, complete: true });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, total_ativas: 2 });
    const db = await loadDb();
    expect(Object.keys(db.complaints).sort()).toEqual(['a1', 'a2']);
    expect(db.last_sync).toMatchObject({ complete: true, fetched: 2 });
    const d = await a.get('/api/dashboard');
    expect(d.body.hasData).toBe(true);
    expect(d.body.snapshots).toHaveLength(1);
  });

  it.each([
    [{}, 'Requisição inválida: envie {items, complete}.'],
    [{ items: 'x', complete: true }, 'Requisição inválida: envie {items, complete}.'],
    [{ items: [], complete: 'yes' }, 'Requisição inválida: envie {items, complete}.'],
    [{ items: [{ title: 'sem id' }], complete: true }, 'Cada reclamação precisa de id ou legacyId.'],
    [{ items: [{ id: '' }], complete: true }, 'Cada reclamação precisa de id ou legacyId.'],
    [{ items: [5], complete: true }, 'Reclamação 1 inválida.'],
    [{ items: [{ id: '1' }, { id: '2', created: 1 }], complete: true }, 'Reclamação 2 inválida: campo "created" com formato inesperado.'],
    [{ items: [{ id: '1', interactions: 5 }], complete: true }, 'Reclamação 1 inválida: campo "interactions" com formato inesperado.'],
    [{ items: [{ id: '1', score: 'dez' }], complete: true }, 'Reclamação 1 inválida: campo "score" com formato inesperado.'],
    [{ items: [{ id: '1', evaluated: 'sim' }], complete: true }, 'Reclamação 1 inválida: campo "evaluated" com formato inesperado.'],
    [{ items: [{ id: '1', status: 3 }], complete: true }, 'Reclamação 1 inválida: campo "status" com formato inesperado.'],
    [{ items: [{ id: { x: 1 } }], complete: true }, 'Reclamação 1 inválida: campo "id" com formato inesperado.'],
  ])('invalid body %j -> 400', async (body, error) => {
    const a = await agentAs(ADMIN);
    const r = await a.post('/api/ingest').send(body);
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ ok: false, error });
    expect(await getSetting('last_sync')).toBeNull();
  });

  it('a malformed item never reaches the DB: the dashboard keeps working', async () => {
    const a = await agentAs(ADMIN);
    await a.post('/api/ingest').send({ items, complete: true });
    const bad = await a.post('/api/ingest').send({ items: [{ ...items[0], created: 20260901, interactions: 'x' }], complete: false });
    expect(bad.status).toBe(400);
    const d = await a.get('/api/dashboard');
    expect(d.status).toBe(200);
    expect((await loadDb()).complaints['a1']!.created).toBe('2026-09-01T10:00:00');
  });

  it('null/missing optional fields and extra fields are accepted', async () => {
    const a = await agentAs(ADMIN);
    const r = await a.post('/api/ingest').send({
      items: [{ id: 'n1', created: null, score: null, dealAgain: null, interactions: null, extra: { deep: [1] } }, { legacyId: 5 }],
      complete: false,
    });
    expect(r.status).toBe(200);
    expect((await loadDb()).complaints['n1']!.extra).toEqual({ deep: [1] });
    expect((await a.get('/api/dashboard')).status).toBe(200);
  });

  it('complete=true with no items is refused while there are active complaints', async () => {
    const a = await agentAs(ADMIN);
    // Nothing stored yet: an empty complete listing is fine.
    expect((await a.post('/api/ingest').send({ items: [], complete: true })).status).toBe(200);
    await a.post('/api/ingest').send({ items, complete: true });
    const r = await a.post('/api/ingest').send({ items: [], complete: true });
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ ok: false, error: 'Nenhuma reclamação recebida; nada foi alterado.' });
    const db = await loadDb();
    expect(db.complaints['a1']!.deactivated_at).toBeNull();
    expect(db.complaints['a2']!.deactivated_at).toBeNull();
    // A partial empty listing is harmless and accepted.
    expect((await a.post('/api/ingest').send({ items: [], complete: false })).status).toBe(200);
  });

  it('rejects more than 20000 items', async () => {
    const a = await agentAs(ADMIN);
    const many = Array.from({ length: 20_001 }, (_, i) => ({ id: String(i) }));
    const r = await a.post('/api/ingest').send({ items: many, complete: false });
    expect(r.status).toBe(400);
    expect(r.body).toEqual({ ok: false, error: 'No máximo 20000 reclamações por envio.' });
  });

  it('accepts a body above the default 100kb limit (other routes keep it)', async () => {
    const a = await agentAs(ADMIN);
    const big = Array.from({ length: 200 }, (_, i) => ({ id: `b${i}`, title: 'x'.repeat(1000), created: '2026-09-01T10:00:00' }));
    const r = await a.post('/api/ingest').send({ items: big, complete: false });
    expect(r.status).toBe(200);
    expect(r.body.total_ativas).toBe(200);
    const other = await a.post('/api/tag').send({ id: 'b1', tags: ['x'.repeat(200_000)] });
    expect(other.status).toBe(413);
  });

  it('legacyId works as id; user edits survive a re-ingest; partial ingest deactivates nothing', async () => {
    const a = await agentAs(ADMIN);
    await a.post('/api/ingest').send({ items: [...items, { legacyId: 77, title: 'legado', created: '2026-09-03T10:00:00' }], complete: true });
    expect((await a.post('/api/tag').send({ id: 'a1', tags: ['Site'] })).body).toEqual({ ok: true });
    expect((await a.post('/api/categoria').send({ id: 'a1', categoria: 'Cobrança' })).body).toEqual({ ok: true });
    expect((await a.post('/api/responsavel').send({ id: 'a1', responsavel: 'Ana' })).body).toEqual({ ok: true });

    // The API copy must not be able to overwrite user-owned fields or mark itself manual.
    const again = [{ ...items[0], title: 'Um (novo)', tag_origem: ['X'], categoria: 'Y', responsavel: 'Z', source: 'manual' }];
    const r = await a.post('/api/ingest').send({ items: again, complete: false });
    expect(r.body).toEqual({ ok: true, total_ativas: 3 });
    let db = await loadDb();
    expect(db.complaints['a1']).toMatchObject({ title: 'Um (novo)', tag_origem: ['Site'], categoria: 'Cobrança', responsavel: 'Ana' });
    expect(db.complaints['a1']!.source).toBeUndefined();
    expect(db.complaints['77']!.deactivated_at).toBeNull();
    expect(db.last_sync!.complete).toBe(false);

    // Complete listing without a2/77: those get deactivated, a1 keeps its edits.
    await a.post('/api/ingest').send({ items: [items[0]], complete: true });
    db = await loadDb();
    expect(db.complaints['a2']!.deactivated_at).not.toBeNull();
    expect(db.complaints['77']!.deactivated_at).not.toBeNull();
    expect(db.complaints['a1']).toMatchObject({ categoria: 'Cobrança', responsavel: 'Ana', deactivated_at: null });
  });
});
