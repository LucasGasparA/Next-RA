// Cópia de back/src/lib/pyRound.ts — manter em sincronia manualmente.
/**
 * Equivalent of Python's `round(x, nd)` for floats.
 *
 * Python rounds the exact binary value of the double (not its shortest decimal
 * repr), using half-even only on true ties. We decompose the double into
 * mantissa * 2^exp and do exact BigInt arithmetic, then convert the resulting
 * decimal back to the nearest double (correctly rounded, as Python does).
 */
const buf = new DataView(new ArrayBuffer(8));

export function pyRound(x: number, nd = 0): number {
  if (!Number.isFinite(x) || x === 0) return x;

  buf.setFloat64(0, x);
  const bits = buf.getBigUint64(0);
  const negative = bits >> 63n === 1n;
  const expBits = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  const mant = expBits === 0 ? frac : frac | (1n << 52n);
  const exp = (expBits === 0 ? 1 : expBits) - 1075; // |x| = mant * 2^exp

  let num = mant;
  let den = 1n;
  if (exp >= 0) num <<= BigInt(exp);
  else den <<= BigInt(-exp);
  if (nd >= 0) num *= 10n ** BigInt(nd);
  else den *= 10n ** BigInt(-nd);

  let q = num / den;
  const twice = (num % den) * 2n;
  if (twice > den || (twice === den && q % 2n === 1n)) q += 1n;

  return Number(`${negative ? '-' : ''}${q}e${-nd}`);
}
