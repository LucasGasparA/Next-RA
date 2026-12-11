import express from 'express';
import { combinedStatusLabels } from '../domain/colors.js';
import { filterComplaintsForExport, generateComplaintsCsv } from '../domain/export.js';
import { generateCoordinatorReportMarkdown } from '../domain/report.js';
import { generateComplaintsPdf } from '../export/pdf.js';
import { dbMutex } from '../lib/mutex.js';
import { nowSaoPaulo } from '../lib/time.js';
import { loadDb } from '../repos/complaints.js';
import { queryStr } from './util.js';

export function exportsRouter(): express.Router {
  const r = express.Router();

  r.get('/api/export/complaints', async (req, res) => {
    const q = req.query;
    const fmt = (typeof q.format === 'string' && q.format ? q.format : 'pdf').toLowerCase();
    const start = queryStr(q.start);
    const end = queryStr(q.end);
    const db = await dbMutex.run(loadDb);
    const rows = filterComplaintsForExport(db, {
      start,
      end,
      status: queryStr(q.status),
      origem: queryStr(q.origem),
      categoria: queryStr(q.categoria),
      responsavel: queryStr(q.responsavel),
    });
    const labels = combinedStatusLabels(db.custom_statuses ?? []);
    const period = `${start ?? 'inicio'}_a_${end ?? 'fim'}`;
    if (fmt === 'csv') {
      res
        .type('text/csv')
        .set('Content-Disposition', `attachment; filename="reclamacoes_${period}.csv"`)
        .send(generateComplaintsCsv(rows, labels));
      return;
    }
    const pdf = await generateComplaintsPdf(rows, start, end, labels, nowSaoPaulo());
    res.type('application/pdf').set('Content-Disposition', `attachment; filename="reclamacoes_${period}.pdf"`).send(pdf);
  });

  r.get('/api/report/markdown', async (_req, res) => {
    const db = await dbMutex.run(loadDb);
    res.set('Content-Type', 'text/markdown; charset=utf-8').send(generateCoordinatorReportMarkdown(db, nowSaoPaulo()));
  });

  return r;
}
