import { describe, expect, it } from 'vitest';
import type { Db, RawComplaint } from '../../src/domain/types.js';
import { mergeComplaints } from '../../src/domain/merge.js';

const T0 = new Date(2026, 8, 1, 8, 0, 0);
const T1 = new Date(2026, 8, 2, 9, 30, 5);

function emptyDb(): Db {
  return {
    tags: [],
    categorias: [],
    responsaveis: [],
    custom_statuses: [],
    complaints: {},
    monthly_overrides: {},
  };
}

const raw = (id: string, extra: Partial<RawComplaint> = {}): RawComplaint => ({
  id,
  title: `t${id}`,
  created: '2026-08-10T10:00:00',
  status: 'PENDING',
  ...extra,
});

describe('mergeComplaints', () => {
  it('stamps first_seen/last_seen/last_sync with naive ISO seconds', () => {
    const db = mergeComplaints(emptyDb(), [raw('1'), { legacyId: 42, title: 'x' }], true, T0);
    expect(db.complaints['1']!.first_seen).toBe('2026-09-01T08:00:00');
    expect(db.complaints['1']!.last_seen).toBe('2026-09-01T08:00:00');
    expect(db.complaints['42']!.id).toBe('42');
    expect(db.last_sync).toEqual({ at: '2026-09-01T08:00:00', complete: true, fetched: 2 });
  });

  it('(a) complete=false never fills deactivated_at', () => {
    let db = mergeComplaints(emptyDb(), [raw('1'), raw('2'), raw('3')], true, T0);
    db = mergeComplaints(db, [raw('1')], false, T1);
    for (const c of Object.values(db.complaints)) expect(c.deactivated_at).toBeNull();
    expect(db.last_sync).toEqual({ at: '2026-09-02T09:30:05', complete: false, fetched: 1 });
  });

  it('(b) complete=true deactivates missing ones, except source=manual', () => {
    let db = mergeComplaints(emptyDb(), [raw('1'), raw('2')], true, T0);
    db.complaints['manual-abc'] = {
      ...db.complaints['2']!,
      id: 'manual-abc',
      source: 'manual',
    };
    db = mergeComplaints(db, [raw('1')], true, T1);
    expect(db.complaints['1']!.deactivated_at).toBeNull();
    expect(db.complaints['2']!.deactivated_at).toBe('2026-09-02T09:30:05');
    expect(db.complaints['manual-abc']!.deactivated_at).toBeNull();
  });

  it('keeps an earlier deactivated_at when still missing', () => {
    let db = mergeComplaints(emptyDb(), [raw('1'), raw('2')], true, T0);
    db = mergeComplaints(db, [raw('1')], true, T0);
    db = mergeComplaints(db, [raw('1')], true, T1);
    expect(db.complaints['2']!.deactivated_at).toBe('2026-09-01T08:00:00');
  });

  it('(c) reappearing complaint is reactivated and keeps tags/categoria/responsavel/first_seen', () => {
    let db = mergeComplaints(emptyDb(), [raw('1'), raw('2')], true, T0);
    const r = db.complaints['2']!;
    r.tag_origem = ['CSM', 'Aluno'];
    r.categoria = 'Cobrança';
    r.responsavel = 'Ana';
    db = mergeComplaints(db, [raw('1')], true, T1);
    expect(db.complaints['2']!.deactivated_at).not.toBeNull();
    db = mergeComplaints(db, [raw('1'), raw('2', { status: 'ANSWERED' })], true, T1);
    const back = db.complaints['2']!;
    expect(back.deactivated_at).toBeNull();
    expect(back.tag_origem).toEqual(['CSM', 'Aluno']);
    expect(back.categoria).toBe('Cobrança');
    expect(back.responsavel).toBe('Ana');
    expect(back.first_seen).toBe('2026-09-01T08:00:00');
    expect(back.last_seen).toBe('2026-09-02T09:30:05');
    expect(back.status).toBe('ANSWERED');
  });

  it('skips items without id/legacyId and does not mutate the input db', () => {
    const db0 = emptyDb();
    const db = mergeComplaints(db0, [{ title: 'sem id' }, raw('1')], true, T0);
    expect(Object.keys(db.complaints)).toEqual(['1']);
    expect(db0.complaints).toEqual({});
    expect(db0.last_sync).toBeUndefined();
  });
});
