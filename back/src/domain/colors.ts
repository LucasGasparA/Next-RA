/** Colors and status labels (main.py 1075-1110). */
import { pyRound } from '../lib/pyRound.js';
import type { CustomStatus } from './types.js';

const hex2 = (n: number): string => n.toString(16).toUpperCase().padStart(2, '0');

export function scoreColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return '#8B7FA3';
  const t = Math.max(0, Math.min(10, score)) / 10;
  const [r1, g1, b1] = [0xff, 0x6b, 0x6d]; // coral (ruim)
  const [r2, g2, b2] = [0x3d, 0xd6, 0x8c]; // mint (bom)
  const r = pyRound(r1 + (r2 - r1) * t);
  const g = pyRound(g1 + (g2 - g1) * t);
  const b = pyRound(b1 + (b2 - b1) * t);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

export function pctColor(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return '#8B7FA3';
  return scoreColor(pct / 10);
}

export const STATUS_LABELS: Readonly<Record<string, string>> = {
  PENDING: 'Pendente',
  ANSWERED: 'Respondida',
  FINISHED: 'Finalizada',
  FINISHED_NOT_EVALUATED: 'Finalizada (sem avaliação)',
  IN_TREATMENT: 'Em tratamento',
};

export const STATUS_COLORS: Readonly<Record<string, string>> = {
  PENDING: '#FFC93D',
  ANSWERED: '#B345F7',
  FINISHED: '#3DD68C',
  FINISHED_NOT_EVALUATED: '#C77DF0',
  IN_TREATMENT: '#FF8F5C',
};

export function combinedStatusLabels(customStatuses: CustomStatus[]): Record<string, string> {
  const labels: Record<string, string> = { ...STATUS_LABELS };
  for (const s of customStatuses) labels[s.name] = s.name;
  return labels;
}

export function combinedStatusColors(customStatuses: CustomStatus[]): Record<string, string> {
  const colors: Record<string, string> = { ...STATUS_COLORS };
  for (const s of customStatuses) colors[s.name] = s.color;
  return colors;
}
