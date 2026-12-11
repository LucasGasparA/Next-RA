import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Db } from '../../src/domain/types.js';
import { buildDashboardData } from '../../src/domain/metrics.js';
import { generateCoordinatorReportMarkdown } from '../../src/domain/report.js';
import { filterComplaintsForExport, generateComplaintsCsv } from '../../src/domain/export.js';
import { combinedStatusLabels, pctColor, scoreColor } from '../../src/domain/colors.js';

const golden = (name: string): string =>
  readFileSync(new URL(`../golden/${name}`, import.meta.url), 'utf8');
const loadDb = (): Db => JSON.parse(golden('db.json')) as Db;

const CASES = {
  sep: new Date(2026, 8, 20, 12, 0, 0),
  dec: new Date(2026, 11, 11, 9, 0, 0),
} as const;

describe.each(Object.entries(CASES))('golden %s', (name, now) => {
  it('buildDashboardData', () => {
    expect(buildDashboardData(loadDb(), now)).toEqual(JSON.parse(golden(`dashboard_${name}.json`)));
  });

  it('ra1000 values keep Python float repr', () => {
    const got = buildDashboardData(loadDb(), now);
    const exp = JSON.parse(golden(`dashboard_${name}.json`)) as typeof got;
    const values = (d: typeof got) => [
      d.ar.ra1000.criteria.map((c) => c.value),
      d.projection.ra1000.criteria.map((c) => c.value),
      ...d.monthly.map((m) => m.ra1000.criteria.map((c) => c.value)),
    ];
    expect(values(got)).toStrictEqual(values(exp));
  });

  it('generateCoordinatorReportMarkdown', () => {
    expect(generateCoordinatorReportMarkdown(loadDb(), now)).toBe(golden(`report_${name}.md`));
  });

  it('CSV export', () => {
    const db = loadDb();
    const rows = filterComplaintsForExport(db, { start: '2026-04-01' });
    const csv = generateComplaintsCsv(rows, combinedStatusLabels(db.custom_statuses));
    expect(csv).toBe(golden(`export_${name}.csv`));
  });

  it('does not mutate the db', () => {
    const db = loadDb();
    const before = JSON.stringify(db);
    buildDashboardData(db, now);
    generateCoordinatorReportMarkdown(db, now);
    expect(JSON.stringify(db)).toBe(before);
  });
});

describe('colors (misc.json)', () => {
  const misc = JSON.parse(golden('misc.json')) as {
    score_color: { input: number | null; output: string }[];
    pct_color: { input: number | null; output: string }[];
  };
  it.each(misc.score_color)('scoreColor($input) = $output', ({ input, output }) => {
    expect(scoreColor(input)).toBe(output);
  });
  it.each(misc.pct_color)('pctColor($input) = $output', ({ input, output }) => {
    expect(pctColor(input)).toBe(output);
  });
});
