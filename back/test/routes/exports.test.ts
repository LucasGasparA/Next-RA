import { describe, expect, it } from 'vitest';
import { ADMIN, agentAs, useApiEnv } from '../helpers/api.js';

useApiEnv();

const binary = (res: import('superagent').Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('exports', () => {
  it('csv with BOM and header; filename', async () => {
    const a = await agentAs(ADMIN);
    await a.post('/api/refresh');
    const res = await a.get('/api/export/complaints').query({ format: 'csv', start: '2026-01-01' }).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toBe('attachment; filename="reclamacoes_2026-01-01_a_fim.csv"');
    expect(res.text.startsWith('﻿Título;Responsável;Criada em;Status;Nota;Origem;Motivo')).toBe(true);
  });

  it('pdf starts with %PDF- (default format), survives odd characters', async () => {
    const a = await agentAs(ADMIN);
    await a.post('/api/refresh');
    await a.post('/api/complaints/manual').send({ title: 'Título “longo” — com … ' + 'palavra '.repeat(80), status: 'ANSWERED', created: '2026-09-03' });
    const res = await a.get('/api/export/complaints').buffer(true).parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="reclamacoes_inicio_a_fim.pdf"');
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('pdf with many rows paginates', async () => {
    const a = await agentAs(ADMIN);
    for (let i = 0; i < 60; i++) {
      await a.post('/api/complaints/manual').send({ title: `Reclamação ${i}`, status: 'ANSWERED', created: '2026-09-03' });
    }
    const res = await a.get('/api/export/complaints').query({ format: 'pdf' }).buffer(true).parse(binary);
    const text = (res.body as Buffer).toString('latin1');
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  });

  it('markdown report', async () => {
    const a = await agentAs(ADMIN);
    await a.post('/api/refresh');
    const res = await a.get('/api/report/markdown');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8');
    expect(res.text.startsWith('## ➡️ Takeaways da reunião anterior')).toBe(true);
  });
});
