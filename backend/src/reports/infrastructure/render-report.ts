import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import type { ReportFormat, ReportSnapshot } from '../application/report';

const states: Record<string, string> = {
  NOT_STARTED: 'No iniciado',
  STARTED: 'En inicio',
  IN_PROGRESS: 'En progreso',
  NEAR_COMPLIANT: 'Casi conforme',
  COMPLIANT: 'Conforme',
};
const answers: Record<string, string> = {
  C: 'Cumple',
  P: 'Cumple parcialmente',
  NC: 'No cumple',
  NA: 'No aplica',
};

export async function renderReport(
  format: ReportFormat,
  data: ReportSnapshot,
): Promise<Buffer> {
  const assessment = data.assessment;
  const percentage =
    assessment.compliance_percentage === null
      ? null
      : Number(assessment.compliance_percentage);
  const summary = [
    [
      'Organización o proyecto',
      String(assessment.header_snapshot.subject_name ?? ''),
    ],
    ['Norma', String(assessment.header_snapshot.standard_code ?? '')],
    ['Cumplimiento (%)', percentage],
    [
      'Estado',
      assessment.implementation_status
        ? states[assessment.implementation_status]
        : 'Sin ítems aplicables',
    ],
    [
      'Respaldo de evidencias',
      assessment.evidence_complete ? 'Completo' : 'Pendiente',
    ],
    ['Generado por', data.generated_by ?? '—'],
    ['Fecha de generación (UTC)', data.generated_at ?? '—'],
  ];
  const rows = data.answers.map((row) => [
    row.item_snapshot.code,
    row.item_snapshot.statement,
    row.value ? answers[row.value] : 'Pendiente',
    row.improvement_action ?? '',
    row.evidence
      .map(
        (entry) => entry.file_name || entry.external_url || entry.description,
      )
      .filter(Boolean)
      .join(', '),
  ]);

  if (format === 'XLSX') {
    const workbook = new ExcelJS.Workbook();
    const info = workbook.addWorksheet('Resumen');
    info.addRows(summary);
    info.getCell('B3').numFmt = '0.00';
    info.columns = [{ width: 28 }, { width: 45 }];
    const checklist = workbook.addWorksheet('Respuestas');
    checklist.addRow([
      'Código',
      'Ítem',
      'Respuesta',
      'Acción de mejora',
      'Evidencias',
    ]).font = { bold: true };
    checklist.addRows(rows);
    checklist.columns = [
      { width: 18 },
      { width: 55 },
      { width: 25 },
      { width: 40 },
      { width: 50 },
    ];
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.fontSize(19).text('ISO-Guía 29110');
    document.fontSize(14).text('Reporte de evaluación').moveDown();
    document.fontSize(11);
    for (const [name, value] of summary) {
      const display =
        typeof value === 'number' ? value.toFixed(2) : (value ?? '—');
      document.text(`${name}: ${display}`);
    }
    document
      .moveDown()
      .fontSize(14)
      .text('Respuestas y evidencias')
      .moveDown()
      .fontSize(11);
    for (const [code, statement, response, action, evidence] of rows) {
      document.text(`${code} — ${statement}`);
      document.text(`Respuesta: ${response}`);
      if (action) document.text(`Acción: ${action}`);
      if (evidence) document.text(`Evidencias: ${evidence}`);
      document.moveDown();
    }
    document.end();
  });
}
