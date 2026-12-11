/** Naive local ISO strings ("2026-09-20T12:00:00") <-> DateTime columns, treating the wall clock as UTC. */
export function parseNaive(s: string): Date {
  return new Date(s.endsWith('Z') ? s : `${s}Z`);
}

export function formatNaive(d: Date): string {
  return d.toISOString().slice(0, 19);
}

/** A Date whose *local* fields hold the wall clock (see nowSaoPaulo) -> the same wall clock as a UTC Date. */
export function wallClockAsUtc(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
}
