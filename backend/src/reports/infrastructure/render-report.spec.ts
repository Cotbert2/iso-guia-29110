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
