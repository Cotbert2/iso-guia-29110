import { inflateSync } from 'node:zlib';
import ExcelJS from 'exceljs';
import { renderReport } from './render-report';

const fixture = {
  assessment: {
    header_snapshot: {
      subject_name: 'Organización de prueba',
      standard_code: '29110-5-1-2',
    },
    compliance_percentage: '70',
    implementation_status: 'IN_PROGRESS',
    evidence_complete: false,
  },
  answers: [
    {
      item_snapshot: { code: 'GP.1', statement: 'Planificar' },
      value: 'P',
      improvement_action: 'Revisar',
      evidence: [],
    },
  ],
};

it('renders a PDF and an Excel file carrying the assessment results', async () => {
  expect((await renderReport('PDF', fixture)).subarray(0, 4).toString()).toBe(
    '%PDF',
  );
  const xlsx = await renderReport('XLSX', fixture);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(xlsx));
  expect(workbook.getWorksheet('Resumen')?.getCell('B3').value).toBe(70);
  expect(workbook.getWorksheet('Respuestas')?.getCell('A2').value).toBe('GP.1');
});

it('keeps the executive summary and findings on separate PDF pages', async () => {
  const pdf = (await renderReport('PDF', fixture)).toString('latin1');
  expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(3);
  expect(pdf).toContain('/Title (Resumen)');
  expect(pdf).toContain('/Title (Brechas)');
  expect(pdf).toContain('/Title (Detalle)');
});

function pdfText(pdf: Buffer): string {
  const source = pdf.toString('latin1');
  const streams = [...source.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)];
  let text = '';
  for (const [, body] of streams) {
    let content: string;
    try {
      content = inflateSync(Buffer.from(body, 'latin1')).toString('latin1');
    } catch {
      continue;
    }
    for (const [, hex] of content.matchAll(/<([0-9a-f]+)>/gi)) {
      text += Buffer.from(hex, 'hex').toString('latin1');
    }
    text += '\n';
  }
  return text;
}

const mixed = {
  ...fixture,
  answers: [
    {
      item_snapshot: { code: 'GP.1', statement: 'Planificar' },
      value: 'C',
      notes: 'El plan está aprobado',
      improvement_action: null,
      evidence: [{ file_name: 'plan.pdf' }],
    },
    {
      item_snapshot: { code: 'GP.2', statement: 'Controlar' },
      value: 'NA',
      notes: null,
      improvement_action: null,
      evidence: [],
    },
    {
      item_snapshot: { code: 'GP.3', statement: 'Cerrar' },
      value: 'P',
      notes: 'Falta el acta de cierre',
      improvement_action: 'Redactar el acta',
      evidence: [],
    },
  ],
};

it('counts evidence coverage over applicable items only', async () => {
  const text = pdfText(await renderReport('PDF', mixed));
  expect(text).toContain('Evidencias respaldadas en 1 de 2 ítems aplicables');
  expect(text).not.toContain('de 3 ítems');
});

it('includes each free-text observation in the PDF detail', async () => {
  const text = pdfText(await renderReport('PDF', mixed));
  expect(text).toContain('Observación: El plan está aprobado');
  expect(text).toContain('Observación: Falta el acta de cierre');
});

it('includes each free-text observation in the Excel answers sheet', async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    Buffer.from(await renderReport('XLSX', mixed)) as unknown as ArrayBuffer,
  );
  const sheet = workbook.getWorksheet('Respuestas');
  expect(sheet?.getRow(1).values).toContain('Observación');
  const column = (sheet?.getRow(1).values as string[]).indexOf('Observación');
  expect(sheet?.getRow(2).getCell(column).value).toBe('El plan está aprobado');
  expect(sheet?.getRow(3).getCell(column).value).toBe('');
});
