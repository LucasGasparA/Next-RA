const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/**
 * Returns a Date whose LOCAL getters (getFullYear/getMonth/getDate/getHours/...)
 * reflect America/Sao_Paulo wall-clock time, regardless of the host timezone.
 * The returned instant is NOT the real instant; use it only for calendar math.
 */
export function nowSaoPaulo(): Date {
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(new Date())) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return new Date(p.year!, p.month! - 1, p.day!, p.hour! % 24, p.minute!, p.second!);
}
