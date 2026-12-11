import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { pyRound } from '../../src/lib/pyRound.js';

interface RoundCase {
  input: number;
  digits: number;
  output: number;
}
const golden = JSON.parse(
  readFileSync(new URL('../golden/misc.json', import.meta.url), 'utf8'),
) as { round: RoundCase[] };

describe('pyRound', () => {
  it.each(golden.round)('golden: round($input, $digits) = $output', ({ input, digits, output }) => {
    expect(pyRound(input, digits)).toBe(output);
  });

  it.each([
    [2.675, 2, 2.67],
    [0.125, 2, 0.12],
    [0.375, 2, 0.38],
    [3.125, 2, 3.12],
    [2.5, 0, 2],
    [3.5, 0, 4],
    [-2.5, 0, -2],
    [-0.125, 2, -0.12],
    [-2.675, 2, -2.67],
    [-12.345, 2, -12.35],
    [1e-7, 2, 0],
    [1e-7, 7, 1e-7],
    [5e-7, 6, 0],
    [123.456, 1, 123.5],
    [1234.5, -2, 1200],
    [1250, -2, 1200],
    [0, 2, 0],
  ])('round(%s, %s) = %s', (x, nd, expected) => {
    expect(pyRound(x, nd)).toBe(expected);
  });

  it('defaults nd to 0', () => {
    expect(pyRound(2.5)).toBe(2);
    expect(pyRound(7.5)).toBe(8);
  });

  it('keeps negative zero like Python', () => {
    expect(Object.is(pyRound(-0.001, 2), -0)).toBe(true);
  });

  it('passes through non-finite values', () => {
    expect(pyRound(Infinity, 2)).toBe(Infinity);
    expect(pyRound(NaN, 2)).toBeNaN();
  });
});
