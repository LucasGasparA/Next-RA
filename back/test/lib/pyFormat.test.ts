import { describe, expect, it } from 'vitest';
import { formatIso, isoDefault, isoSeconds, parseIso, pyFixed, pyFloatRepr, pyMean } from '../../src/lib/pyFormat.js';

describe('pyFormat', () => {
  it('pyFloatRepr matches Python repr', () => {
    expect(pyFloatRepr(100)).toBe('100.0');
    expect(pyFloatRepr(0)).toBe('0.0');
    expect(pyFloatRepr(66.67)).toBe('66.67');
    expect(pyFloatRepr(0.1 + 0.2)).toBe('0.30000000000000004');
    expect(pyFloatRepr(1e-5)).toBe('1e-05');
    expect(pyFloatRepr(1e16)).toBe('1e+16');
  });

  it('pyFixed uses half-even on the exact binary value', () => {
    expect(pyFixed(3.125, 2)).toBe('3.12');
    expect(pyFixed(2.5, 0)).toBe('2');
    expect(pyFixed(3.5, 0)).toBe('4');
    expect(pyFixed(2.675, 2)).toBe('2.67');
    expect(pyFixed(-0.001, 2)).toBe('-0.00');
    expect(pyFixed(9, 1)).toBe('9.0');
  });

  it('pyMean is exact and tracks Python int results', () => {
    expect(pyMean([7, 8])).toEqual({ value: 7.5, isInt: false });
    expect(pyMean([4, 6])).toEqual({ value: 5, isInt: true });
    expect(pyMean([4, 6.0 + 0.5])).toEqual({ value: 5.25, isInt: false });
    expect(pyMean([0.1, 0.2, 0.3]).value).toBe(0.2); // naive sum/len gives 0.20000000000000004
  });

  it('pyMean handles a zero score among others (was Infinity)', () => {
    expect(pyMean([0, 8, 10])).toEqual({ value: 6, isInt: true });
    expect(pyMean([0, 7, 8])).toEqual({ value: 5, isInt: true });
    expect(pyMean([0, 0, 10, 9, 8])).toEqual({ value: 5.4, isInt: false });
    expect(pyMean([0, 5.5])).toEqual({ value: 2.75, isInt: false });
    expect(Number.isFinite(pyMean([0, 1e-300, 10]).value)).toBe(true);
  });

  it('iso helpers use local fields, no ms when zero', () => {
    expect(isoSeconds(new Date(2026, 0, 2, 3, 4, 5, 678))).toBe('2026-01-02T03:04:05');
    expect(isoDefault(new Date(2026, 0, 2, 3, 4, 5))).toBe('2026-01-02T03:04:05');
    expect(isoDefault(new Date(2026, 0, 2, 3, 4, 5, 7))).toBe('2026-01-02T03:04:05.007000');
    expect(formatIso(parseIso('2026-09-20T12:00:00')!)).toBe('2026-09-20T12:00:00');
    expect(formatIso(parseIso('2026-09-20T12:00:00Z')!)).toBe('2026-09-20T12:00:00+00:00');
    expect(parseIso('2026-02-30T00:00:00')).toBeNull();
    expect(parseIso('lixo')).toBeNull();
  });
});
