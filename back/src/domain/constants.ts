/** Constants from main.py (lines 80-100, 637-642). */

export const DEFAULT_TAGS: readonly string[] = ['Suporte Técnico', 'CSM', 'Aluno', 'Comercial', 'Produto'];
export const DEFAULT_CATEGORIES: readonly string[] = [];
export const DEFAULT_CUSTOM_STATUSES: readonly (readonly [string, string])[] = [
  ['Moderada', '#8B7FA3'],
  ['Removida', '#FF6B6D'],
];
export const ANSWERED_INTERACTION_TYPES: ReadonlySet<string> = new Set(['ANSWER', 'FINAL_ANSWER', 'REPLY']);
export const AR_WINDOW_MONTHS = 6;
/** The RA excludes the current month from the reputation window (1 month lag). */
export const AR_WINDOW_LAG_MONTHS = 1;

export const REPORT_TARGET_MA = 8.0;
export const REPORT_TARGET_EVAL_RATE = 80.0;
export const REPORT_TARGET_IN_PCT = 80.0;

/** Official reputation bands: [lo, hi, name, color]. */
export const REPUTATION_BANDS: readonly (readonly [number, number, string, string])[] = [
  [8, 10, 'Ótima', '#3DD68C'],
  [7, 8, 'Boa', '#B345F7'],
  [6, 7, 'Regular', '#FFC93D'],
  [5, 6, 'Ruim', '#FF8F5C'],
];

export function defaultCustomStatuses(): { name: string; color: string }[] {
  return DEFAULT_CUSTOM_STATUSES.map(([name, color]) => ({ name, color }));
}
