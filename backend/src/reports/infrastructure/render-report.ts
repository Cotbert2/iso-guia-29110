import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  calculateCompliance,
  type Counts,
  type ResponseValue,
} from '../../assessments/domain/compliance';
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
    row.notes ?? '',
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
      'Observación',
      'Acción de mejora',
      'Evidencias',
    ]).font = { bold: true };
    checklist.addRows(rows);
    checklist.columns = [
      { width: 18 },
      { width: 55 },
      { width: 25 },
      { width: 50 },
      { width: 40 },
      { width: 50 },
    ];
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  return renderPdf(data);
}

const ink = '#13263D';
const muted = '#466079';
const accent = '#08786D';
const border = '#DBE5EA';
const surface = '#F1F6F8';
const margin = 48;

const numberFormat = new Intl.NumberFormat('es-EC', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateFormat = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

function dateLabel(value?: Date | string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : `${dateFormat.format(date)} UTC`;
}

function countAnswers(rows: ReportSnapshot['answers']): Counts {
  const counts: Counts = { C: 0, P: 0, NC: 0, NA: 0, pending: 0 };
  for (const row of rows) {
    const value = row.value as ResponseValue | null;
    if (value && Object.hasOwn(answers, value)) counts[value]++;
    else counts.pending++;
  }
  return counts;
}

function groupAnswers(answers: ReportSnapshot['answers']) {
  const groups = new Map<string, ReportSnapshot['answers']>();
  for (const row of answers) {
    const code = row.item_snapshot.code.split('.')[0];
    const label =
      code === 'GP'
        ? 'GP · Gestión del proyecto'
        : code === 'IS'
          ? 'IS · Implementación del software'
          : 'Prácticas de la norma';
    const group = groups.get(label) ?? [];
    group.push(row);
    groups.set(label, group);
  }
  return groups;
}

function renderPdf(data: ReportSnapshot): Promise<Buffer> {
  const counts = countAnswers(data.answers);
  const groups = groupAnswers(data.answers);
  const gaps = data.answers.filter(
    ({ value }) => value === 'P' || value === 'NC',
  );
  // Items marked as not applicable cannot be backed by evidence, so they are left out.
  const applicable = data.answers.filter(({ value }) => value !== 'NA');
  const withEvidence = applicable.filter(
    ({ evidence }) => evidence.length > 0,
  ).length;
  const { assessment } = data;
  const header = assessment.header_snapshot;
  const percentage =
    assessment.compliance_percentage === null
      ? null
      : Number(assessment.compliance_percentage);
  const status =
    assessment.implementation_status === 'COMPLIANT' &&
    !assessment.evidence_complete
      ? 'Conforme por porcentaje · Evidencia pendiente'
      : (states[assessment.implementation_status ?? ''] ??
        'Sin ítems aplicables');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin,
      bufferPages: true,
      info: {
        Title: 'Reporte de evaluación · ISO-Guía 29110',
        Creator: 'ISO-Guía 29110',
      },
    });
    const buffers: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const width = doc.page.width - 2 * margin;
    const bottom = doc.page.height - margin - 12;
    let continuation = 'Detalle de la evaluación';

    const text = (value: string, size = 10, color = ink, bold = false) => {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .fillColor(color);
      doc.text(value, margin, doc.y, { width, lineGap: 2 });
    };
    const rule = () => {
      doc
        .save()
        .strokeColor(border)
        .moveTo(margin, doc.y)
        .lineTo(margin + width, doc.y)
        .stroke()
        .restore();
      doc.y += 10;
    };
    const pageHeader = () => {
      doc.save().rect(0, 0, doc.page.width, 6).fill(accent).restore();
      doc.y = 30;
      text('ISO-GUÍA 29110', 10, accent, true);
      doc.y = 65;
    };
    const page = (title: string, bookmark?: string) => {
      continuation = title;
      doc.addPage();
      pageHeader();
      if (bookmark) doc.outline.addItem(bookmark);
      text(title, 23, ink, true);
      doc.y += 12;
    };
    const ensureSpace = (height: number) => {
      if (doc.y + height > bottom) page(continuation);
    };
    const measure = (value: string, size = 10, bold = false) =>
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .heightOfString(value, { width, lineGap: 2 });

    pageHeader();
    doc.outline.addItem('Resumen');
    text('Reporte de evaluación', 28, ink, true);
    text(String(header.subject_name ?? 'Organización o proyecto'), 15, muted);
    doc.y += 9;
    const standard = [
      header.standard_code,
      header.standard_title,
      header.edition && `Edición ${header.edition}`,
    ]
      .filter(Boolean)
      .join(' · ');
    if (standard) text(standard, 11, muted);
    doc.y += 17;

    const metrics = [
      {
        label: 'CUMPLIMIENTO',
        value:
          percentage === null ? '—' : `${numberFormat.format(percentage)} %`,
      },
      {
        label: 'RESPUESTAS REGISTRADAS',
        value: `${data.answers.length - counts.pending} / ${data.answers.length}`,
      },
      { label: 'BRECHAS DETECTADAS', value: String(gaps.length) },
    ];
    const cardY = doc.y;
    const cardWidth = (width - 20) / 3;
    metrics.forEach(({ label, value }, index) => {
      const x = margin + index * (cardWidth + 10);
      doc
        .save()
        .roundedRect(x, cardY, cardWidth, 71, 6)
        .fill(surface)
        .restore();
      doc
        .font('Helvetica-Bold')
        .fontSize(8)
        .fillColor(muted)
        .text(label, x + 12, cardY + 13, { width: cardWidth - 24 });
      doc
        .font('Helvetica-Bold')
        .fontSize(22)
        .fillColor(index === 0 ? accent : ink)
        .text(value, x + 12, cardY + 30, { width: cardWidth - 24 });
    });
    doc.y = cardY + 87;
    text(`Estado de aplicación · ${status}`, 12, accent, true);
    text(
      `Evidencias respaldadas en ${withEvidence} de ${applicable.length} ítems aplicables · Respaldo ${assessment.evidence_complete ? 'completo' : 'pendiente'}`,
      10,
      muted,
    );
    doc.y += 18;

    text('Resultados por proceso', 15, ink, true);
    doc.y += 6;
    for (const [label, rows] of groups) {
      ensureSpace(49);
      const processCounts = countAnswers(rows);
      const processPercentage = calculateCompliance(processCounts).percentage;
      text(label, 11, ink, true);
      text(
        processPercentage === null
          ? 'Sin ítems aplicables'
          : `${numberFormat.format(processPercentage)} % de cumplimiento · ${rows.length - processCounts.pending} de ${rows.length} respuestas`,
        9,
        muted,
      );
      const barY = doc.y + 3;
      doc
        .save()
        .roundedRect(margin, barY, width, 5, 2.5)
        .fill(border)
        .restore();
      if (processPercentage && processPercentage > 0) {
        const filledWidth = (width * processPercentage) / 100;
        doc
          .save()
          .roundedRect(
            margin,
            barY,
            filledWidth,
            5,
            Math.min(2.5, filledWidth / 2),
          )
          .fill(accent)
          .restore();
      }
      doc.y = barY + 17;
    }
    ensureSpace(122);
    text('Distribución de respuestas', 11, ink, true);
    text(
      `Cumple ${counts.C}  ·  Parcial ${counts.P}  ·  No cumple ${counts.NC}  ·  No aplica ${counts.NA}  ·  Pendiente ${counts.pending}`,
      10,
      muted,
    );
    doc.y += 13;
    rule();
    text(
      `Evaluación realizada por: ${String(header.evaluator_name ?? '—')}`,
      10,
      muted,
    );
    text(
      `Fecha de evaluación: ${dateLabel(assessment.assessed_at)}`,
      10,
      muted,
    );
    text(
      `Reporte generado por: ${data.generated_by ?? '—'} · ${dateLabel(data.generated_at)}`,
      10,
      muted,
    );

    const writeAnswer = (
      row: ReportSnapshot['answers'][number],
      brief = false,
    ) => {
      const title = `${row.item_snapshot.code} · ${row.item_snapshot.statement}`;
      const value = row.value
        ? (answers[row.value] ?? 'Pendiente')
        : 'Pendiente';
      const action = row.improvement_action
        ? `Acción de mejora: ${row.improvement_action}`
        : brief
          ? 'Acción de mejora: pendiente de registrar'
          : '';
      const evidence = row.evidence
        .map(
          ({ file_name, external_url, description }) =>
            file_name || external_url || description,
        )
        .filter(Boolean)
        .join(', ');
      const evidenceLine = !brief && evidence ? `Evidencias: ${evidence}` : '';
      const observation =
        !brief && row.notes?.trim() ? `Observación: ${row.notes.trim()}` : '';
      const height =
        measure(title, 10, true) +
        measure(value, 9) +
        (observation ? measure(observation, 9) : 0) +
        (action ? measure(action, 9) : 0) +
        (evidenceLine ? measure(evidenceLine, 9) : 0) +
        20;
      ensureSpace(Math.min(height, bottom - 110));
      text(title, 10, ink, true);
      text(
        value,
        9,
        row.value === 'NC' ? '#9F2624' : row.value === 'P' ? '#8B4D08' : muted,
        true,
      );
      if (observation) text(observation, 9, muted);
      if (action) text(action, 9, muted);
      if (evidenceLine) text(evidenceLine, 9, muted);
      doc.y += 5;
      rule();
    };

    if (gaps.length > 0) {
      page('Brechas y acciones de mejora', 'Brechas');
      text(
        `${counts.NC} ítems no cumplen · ${counts.P} cumplen parcialmente`,
        11,
        muted,
      );
      doc.y += 15;
      for (const row of [
        ...gaps.filter(({ value }) => value === 'NC'),
        ...gaps.filter(({ value }) => value === 'P'),
      ]) {
        writeAnswer(row, true);
      }
    }

    page('Detalle de la evaluación', 'Detalle');
    if (!data.answers.length)
      text('Esta evaluación no tiene ítems.', 11, muted);
    for (const [label, rows] of groups) {
      ensureSpace(82);
      text(label, 15, accent, true);
      doc.y += 8;
      for (const row of rows) writeAnswer(row);
      doc.y += 7;
    }

    const pages = doc.bufferedPageRange();
    for (let index = pages.start; index < pages.start + pages.count; index++) {
      doc.switchToPage(index);
      const y = doc.page.height - 32;
      doc
        .save()
        .strokeColor(border)
        .moveTo(margin, y - 9)
        .lineTo(margin + width, y - 9)
        .stroke()
        .restore();
      doc.font('Helvetica').fontSize(8).fillColor(muted);
      doc.text('ISO-Guía 29110 · Reporte de evaluación', margin, y, {
        lineBreak: false,
      });
      const pagination = `${index - pages.start + 1} / ${pages.count}`;
      doc.text(pagination, margin + width - doc.widthOfString(pagination), y, {
        lineBreak: false,
      });
    }

    doc.end();
  });
}
