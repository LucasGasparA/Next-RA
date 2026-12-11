import { afterEach, describe, expect, it, vi } from 'vitest';
import { nowSaoPaulo } from '../../src/lib/time.js';

describe('nowSaoPaulo', () => {
  afterEach(() => vi.useRealTimers());

  it('local getters reflect Sao Paulo wall time (UTC-3)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-01T02:30:15Z')); // 2026-02-28 23:30:15 in SP
    const d = nowSaoPaulo();
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(1);
    expect(d.getDate()).toBe(28);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(30);
    expect(d.getSeconds()).toBe(15);
  });

  it('handles the midnight hour without rolling to 24', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T03:05:00Z')); // 00:05 in SP
    const d = nowSaoPaulo();
    expect(d.getDate()).toBe(15);
    expect(d.getHours()).toBe(0);
  });
});
