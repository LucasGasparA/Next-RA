import { describe, expect, it } from 'vitest';
import { buildManualComplaint, ManualComplaintError } from '../../src/domain/manual.js';
import { pdfSafe } from '../../src/domain/export.js';

const KNOWN = new Set(['PENDING', 'ANSWERED', 'FINISHED', 'FINISHED_NOT_EVALUATED', 'IN_TREATMENT', 'Moderada']);
const NOW = new Date(2026, 8, 20, 12, 0, 0);
const newId = () => '0123456789abcdef0123456789abcdef';
const build = (fields: unknown) => buildManualComplaint(fields, KNOWN, NOW, newId);
const base = { title: 'Uma reclamação', status: 'FINISHED', created: '2026-08-14' };

function expectError(fields: unknown, message: string) {
  let err: unknown;
  try {
    build(fields);
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(ManualComplaintError);
  expect((err as Error).message).toBe(message);
}

describe('buildManualComplaint', () => {
  it('builds the record like Python (golden shape)', () => {
    const rec = build({ ...base, score: 7.5, solved: true, origins: ['CSM', 'Aluno'] });
    expect(rec).toEqual({
      id: 'manual-0123456789ab',
      source: 'manual',
      title: 'Uma reclamação',
      userCity: null,
      userState: null,
      status: 'FINISHED',
      created: '2026-08-14T00:00:00',
      score: 7.5,
      evaluated: true,
      solved: true,
      dealAgain: false,
      complainOrigin: 'MANUAL',
      interactions: [],
      tag_origem: ['CSM', 'Aluno'],
      categoria: null,
      responsavel: null,
      first_seen: '2026-09-20T12:00:00',
      last_seen: '2026-09-20T12:00:00',
      deactivated_at: null,
    });
    expect(Object.keys(rec)[0]).toBe('id');
  });

  it('without score: not evaluated, solved/dealAgain forced false', () => {
    const rec = build({ ...base, score: '', solved: true, deal_again: true, categoria: '  Cobrança ' });
    expect(rec.score).toBeNull();
    expect(rec.evaluated).toBe(false);
    expect(rec.solved).toBe(false);
    expect(rec.dealAgain).toBe(false);
    expect(rec.categoria).toBe('Cobrança');
  });

  it('accepts numeric strings for score', () => {
    expect(build({ ...base, score: ' 8 ' }).score).toBe(8);
  });

  it('error messages', () => {
    expectError({ ...base, title: '   ' }, 'Título é obrigatório.');
    expectError({ ...base, title: undefined }, 'Título é obrigatório.');
    expectError({ ...base, status: 'XYZ' }, 'Status inválido.');
    expectError({ ...base, created: '14/08/2026' }, 'Data de criação inválida.');
    expectError({ ...base, created: '2026-02-30' }, 'Data de criação inválida.');
    expectError({ ...base, score: 'abc' }, 'Nota inválida.');
    expectError({ ...base, score: [1] }, 'Nota inválida.');
    expectError({ ...base, score: 11 }, 'Nota precisa estar entre 0 e 10.');
    expectError({ ...base, score: -0.5 }, 'Nota precisa estar entre 0 e 10.');
  });

  it('truncates title to 300 chars and origins to 20 items of 60 chars', () => {
    const rec = build({
      ...base,
      title: 'x'.repeat(400),
      origins: [...Array.from({ length: 25 }, (_, i) => `o${i}`), 'y'.repeat(80)],
    });
    expect(rec.title).toHaveLength(300);
    expect(rec.tag_origem).toHaveLength(20);
    expect(build({ ...base, origins: ['', null, ' a ', 'b'.repeat(80)] }).tag_origem).toEqual([
      'a',
      'b'.repeat(60),
    ]);
  });
});

describe('pdfSafe', () => {
  it('replaces typographic chars', () => {
    expect(pdfSafe('a—b…“c”')).toBe('a-b..."c"');
    expect(pdfSafe('x–y ‘z’')).toBe("x-y 'z'");
  });
  it('replaces non latin-1 chars with ?', () => {
    expect(pdfSafe('ação 😀 €')).toBe('ação ? ?');
  });
});
