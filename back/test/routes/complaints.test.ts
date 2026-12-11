import { describe, expect, it } from 'vitest';
import { dbMutex } from '../../src/lib/mutex.js';
import { ADMIN, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

async function seeded() {
  const a = await agentAs(ADMIN);
  await a.post('/api/refresh');
  const d = await a.get('/api/dashboard');
  const id: string = d.body.data.recent[0].id;
  return { a, id };
}

describe('complaint edits', () => {
  it('tag/categoria/responsavel set, 404 for unknown', async () => {
    const { a, id } = await seeded();
    expect((await a.post('/api/tag').send({ id, tags: [' Foo ', '', 'Bar'] })).body).toEqual({ ok: true });
    expect((await a.post('/api/categoria').send({ id, categoria: 'Cat1' })).body).toEqual({ ok: true });
    expect((await a.post('/api/responsavel').send({ id, responsavel: 'Ana' })).body).toEqual({ ok: true });
    const d = await a.get('/api/dashboard');
    const c = d.body.data.recent.find((x: { id: string }) => x.id === id);
    expect(c.tag_origem).toEqual(['Foo', 'Bar']);
    expect(c.categoria).toBe('Cat1');
    expect(c.responsavel).toBe('Ana');
    const nf = await a.post('/api/tag').send({ id: 'nope', tags: [] });
    expect(nf.status).toBe(404);
    expect(nf.body).toEqual({ ok: false, error: 'reclamação não encontrada' });
    expect((await a.post('/api/categoria').send({ id: 'nope' })).status).toBe(404);
    expect((await a.post('/api/responsavel').send({ id: 'nope' })).status).toBe(404);
  });

  it('list CRUD: add (60 chars), rename propagates, delete in use is 400', async () => {
    const { a, id } = await seeded();
    const long = 'x'.repeat(80);
    const add = await a.post('/api/categorias').send({ name: long });
    expect(add.body.ok).toBe(true);
    expect(add.body.categorias).toEqual(['x'.repeat(60)]);
    expect((await a.post('/api/categorias').send({ name: '  ' })).body.categorias).toEqual(['x'.repeat(60)]);
    await a.post('/api/categoria').send({ id, categoria: 'Antiga' });
    const del = await a.post('/api/categorias/delete').send({ name: 'Antiga' });
    expect(del.status).toBe(400);
    expect(del.body).toEqual({ ok: false, error: '1 reclamação(ões) usam isso — reatribua antes de excluir.' });
    expect((await a.post('/api/categorias/rename').send({ old: 'Antiga', new: 'Nova' })).body).toEqual({ ok: true });
    const d = await a.get('/api/dashboard');
    expect(d.body.data.recent.find((c: { id: string }) => c.id === id).categoria).toBe('Nova');
    expect((await a.get('/api/categorias')).body.categorias).toContain('Nova');
    const dup = await a.post('/api/categorias/rename').send({ old: 'Nova', new: 'x'.repeat(60) });
    expect(dup.status).toBe(400);
    expect(dup.body.error).toBe('Já existe um item com esse nome.');
    const empty = await a.post('/api/categorias/rename').send({ old: 'Nova', new: '' });
    expect(empty.body.error).toBe('Nome novo é obrigatório.');
    await a.post('/api/categoria').send({ id, categoria: null });
    expect((await a.post('/api/categorias/delete').send({ name: 'Nova' })).body).toEqual({ ok: true });
    expect((await a.get('/api/tags')).body.tags).toContain('CSM');
    expect((await a.get('/api/responsaveis')).body.responsaveis).toEqual([]);
    expect((await a.post('/api/tags/rename').send({ old: 'CSM', new: 'CS' })).body.ok).toBe(true);
    expect((await a.post('/api/responsaveis').send({ name: 'Zé' })).body.responsaveis).toEqual(['Zé']);
    expect((await a.post('/api/responsaveis/delete').send({ name: 'Zé' })).body.ok).toBe(true);
  });

  it('statuses: native names refused, rename propagates', async () => {
    const { a, id } = await seeded();
    const nat = await a.post('/api/statuses').send({ name: 'Respondida' });
    expect(nat.status).toBe(400);
    expect(nat.body).toEqual({ ok: false, error: 'Esse nome já é um status nativo da API.' });
    const add = await a.post('/api/statuses').send({ name: 'Em análise' });
    expect(add.body.statuses.map((s: { name: string }) => s.name)).toContain('Em análise');
    expect((await a.get('/api/statuses')).body.statuses.length).toBe(add.body.statuses.length);
    const man = await a.post('/api/complaints/manual').send({ title: 'T', status: 'Em análise', created: '2026-01-02' });
    expect(man.body).toEqual({ ok: true });
    expect((await a.post('/api/statuses/rename').send({ old: 'Respondida', new: 'X' })).body.error).toBe(
      'Status nativo não pode ser renomeado.',
    );
    expect((await a.post('/api/statuses/delete').send({ name: 'Respondida' })).body.error).toBe(
      'Status nativo não pode ser excluído.',
    );
    const del = await a.post('/api/statuses/delete').send({ name: 'Em análise' });
    expect(del.status).toBe(400);
    expect((await a.post('/api/statuses/rename').send({ old: 'Em análise', new: 'Revisando' })).body).toEqual({ ok: true });
    const d = await a.get('/api/dashboard');
    expect(d.body.data.recent.some((c: { status: string }) => c.status === 'Revisando')).toBe(true);
    void id;
  });

  it('manual complaint: valid ok, empty title 400', async () => {
    const { a } = await seeded();
    const ok = await a.post('/api/complaints/manual').send({ title: 'Manual 1', status: 'ANSWERED', created: '2026-09-03' });
    expect(ok.body).toEqual({ ok: true });
    const d = await a.get('/api/dashboard');
    expect(d.body.data.total_active).toBe(21);
    const bad = await a.post('/api/complaints/manual').send({ title: '  ', status: 'ANSWERED', created: '2026-09-03' });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ ok: false, error: 'Título é obrigatório.' });
  });
});

describe('edits vs refresh lock', () => {
  it('edit routes wait for dbMutex (held by a refresh merge+write) before writing', async () => {
    const { a, id } = await seeded();
    await a.post('/api/categorias').send({ name: 'Velha' });
    let release!: () => void;
    const held = dbMutex.run(() => new Promise<void>((r) => (release = r)));
    const finished: string[] = [];
    const tag = a.post('/api/tag').send({ id, tags: ['X'] }).then((r) => (finished.push('tag'), r));
    const ren = a.post('/api/categorias/rename').send({ old: 'Velha', new: 'Nova' }).then((r) => (finished.push('rename'), r));
    await new Promise((r) => setTimeout(r, 150));
    expect(finished).toEqual([]);
    release();
    await held;
    expect((await tag).body).toEqual({ ok: true });
    expect((await ren).body).toEqual({ ok: true });
    expect((await a.get('/api/categorias')).body.categorias).toEqual(['Nova']);
    const d = await a.get('/api/dashboard');
    expect(d.body.data.recent.find((x: { id: string }) => x.id === id).tag_origem).toEqual(['X']);
  });
});
