import { describe, expect, it } from 'vitest';
import type { ComplaintRecord } from '../../src/domain/types.js';
import { statsForGroup } from '../../src/domain/metrics.js';

const rec = (id: string, score: number, source?: string): ComplaintRecord => ({
  id,
  created: '2026-08-10T10:00:00',
  status: 'FINISHED',
  evaluated: true,
  score,
  solved: true,
  dealAgain: true,
  tag_origem: null,
  categoria: null,
  responsavel: null,
  first_seen: null,
  last_seen: null,
  deactivated_at: null,
  ...(source ? { source } : {}),
});

const maValue = (group: ComplaintRecord[]) =>
  statsForGroup(group).ra1000.criteria.find((c) => c.label.startsWith('Nota do Consumidor'))!.value;

describe('statsForGroup ra1000 MA repr (Python int vs float)', () => {
  it('one manual complaint scored 8 → "8.0" (Python stores float(score))', () => {
    expect(maValue([rec('manual-1', 8, 'manual')])).toBe('8.0');
  });
  it('manual mixed with API integer scores → float repr', () => {
    expect(maValue([rec('1', 6), rec('manual-1', 8, 'manual')])).toBe('7.0');
  });
  it('API-only integer scores with exact mean → int repr "8"', () => {
    expect(maValue([rec('1', 8)])).toBe('8');
    expect(maValue([rec('1', 7), rec('2', 9)])).toBe('8');
  });
  it('API integer scores with non-integer mean → float repr', () => {
    expect(maValue([rec('1', 7), rec('2', 8)])).toBe('7.5');
  });
});
