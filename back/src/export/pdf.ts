import PDFDocument from 'pdfkit';
import { exportRowFields, pdfSafe } from '../domain/export.js';
import type { ComplaintRecord } from '../domain/types.js';

const MM = 72 / 25.4;
const HEADERS = ['Título', 'Responsável', 'Criada em', 'Status', 'Nota', 'Origem', 'Motivo'];
const WIDTHS = [90, 35, 30, 32, 15, 35, 35].map((w) => w * MM);
const MARGIN = 12 * MM;
const PAD = 1.5;
const HEAD_FONT = ['Helvetica-Bold', 9] as const;
const BODY_FONT = ['Helvetica', 8.5] as const;

const p2 = (n: number) => String(n).padStart(2, '0');

/** Complaints table as an A4 landscape PDF (main.py generate_complaints_pdf). `now` supplies the "Gerado em" stamp. */
export function generateComplaintsPdf(
  rows: ComplaintRecord[],
  start: string | null,
  end: string | null,
  statusLabels: Record<string, string>,
  now: Date,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = MARGIN;
    const bottom = doc.page.height - MARGIN;
    const maxCell = bottom - MARGIN - 2 * PAD - 12;

    const drawRow = (cells: string[], font: readonly [string, number]): void => {
      doc.font(font[0]).fontSize(font[1]);
      const texts = cells.map(pdfSafe);
      const heights = texts.map((t, i) => Math.min(doc.heightOfString(t, { width: WIDTHS[i]! - 2 * PAD }), maxCell));
      const h = Math.max(...heights, font[1]) + 2 * PAD;
      if (doc.y + h > bottom) {
        doc.addPage();
        if (font !== HEAD_FONT) {
          drawRow(HEADERS, HEAD_FONT);
          doc.font(font[0]).fontSize(font[1]);
        }
      }
      const top = doc.y;
      let x = left;
      texts.forEach((t, i) => {
        const w = WIDTHS[i]!;
        doc.rect(x, top, w, h).lineWidth(0.5).stroke('#999999');
        doc.fillColor('#000000').text(t, x + PAD, top + PAD, { width: w - 2 * PAD, height: h - 2 * PAD, ellipsis: true, lineBreak: true });
        x += w;
      });
      doc.x = left;
      doc.y = top + h;
    };

    doc.font('Helvetica-Bold').fontSize(16).text(pdfSafe('Next RA - Reclamações'), left, MARGIN);
    const periodo = `${start || '(sem início)'} a ${end || '(sem fim)'}`;
    const stamp = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
    doc
      .font('Helvetica')
      .fontSize(10)
      .text(pdfSafe(`Período: ${periodo}  -  Total: ${rows.length} reclamação(ões)  -  Gerado em ${stamp}`), left, doc.y + 2);
    doc.y += 10;

    drawRow(HEADERS, HEAD_FONT);
    for (const c of rows) drawRow(exportRowFields(c, statusLabels), BODY_FONT);
    doc.end();
  });
}
