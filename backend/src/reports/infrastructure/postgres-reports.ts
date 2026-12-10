import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import type { EntityManager } from 'typeorm';
import { AssessmentError } from '../../assessments/application/assessments';
import {
  PostgresAssessments,
  utcNow,
} from '../../assessments/infrastructure/postgres-assessments';
import type { Actor } from '../../identity/application/sessions';
import { Database } from '../../infrastructure/database/database.module';
import type {
  ReportAnswer,
  ReportFormat,
  ReportSnapshot,
} from '../application/report';
import { renderReport } from './render-report';

type Report = {
  id: string;
  assessment_id: string;
  format: ReportFormat;
  report_data: ReportSnapshot;
};
type Recipient = { id: string; email: string; role: string };
type Delivery = { id: string; recipient_id: string; recipient_email: string };

@Injectable()
export class PostgresReports {
  constructor(
    private readonly database: Database,
    private readonly assessments: PostgresAssessments,
  ) {}

  async create(
    actor: Actor,
    assessmentId: string,
    format: ReportFormat,
    key: string,
    recipientIds: string[] = [],
  ) {
    return this.database.transaction(async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`${actor.id}:${key}`],
      );
      await manager.query(
        'SELECT id FROM assessments WHERE id = $1 AND deleted_at IS NULL FOR SHARE',
        [assessmentId],
      );
      const assessment = await this.assessments.authorized(
        manager,
        actor,
        assessmentId,
      );
      const [existing] = await manager.query<Report[]>(
        'SELECT id, assessment_id, format, report_data FROM reports WHERE generated_by = $1 AND request_key = $2 AND deleted_at IS NULL',
        [actor.id, key],
      );
      const selection = [...new Set(recipientIds)].sort();
      if (existing) {
        const previous = await manager.query<Array<{ recipient_id: string }>>(
          'SELECT recipient_id FROM report_deliveries WHERE report_id = $1 ORDER BY recipient_id',
          [existing.id],
        );
        if (
          existing.assessment_id !== assessmentId ||
          existing.format !== format ||
          JSON.stringify(previous.map((row) => row.recipient_id)) !==
            JSON.stringify(selection)
        ) {
          throw new AssessmentError(
            409,
            'La solicitud ya tiene otros parámetros',
          );
        }
        return existing;
      }

      const recipients = selection.length
        ? await manager.query<Recipient[]>(
            'SELECT id, email FROM users WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL FOR SHARE',
            [selection],
          )
        : [];
      if (recipients.length !== selection.length)
        throw new AssessmentError(404, 'Un destinatario no está disponible');

      const answers = await manager.query<
        Array<Omit<ReportAnswer, 'evidence'> & { id: string }>
      >(
        'SELECT id, item_snapshot, value, notes, improvement_action FROM responses WHERE assessment_id = $1 AND deleted_at IS NULL ORDER BY position, id',
        [assessmentId],
      );
      const evidence = await this.assessments.evidenceFor(
        manager,
        answers.map(({ id }) => id),
      );
      const byResponse = new Map<string, typeof evidence>();
      for (const entry of evidence) {
        const current = byResponse.get(entry.response_id) ?? [];
        current.push(entry);
        byResponse.set(entry.response_id, current);
      }
      const generatedAt = new Date().toISOString();
      const snapshot: ReportSnapshot = {
        generated_at: generatedAt,
        generated_by: actor.name,
        assessment,
        answers: answers.map((answer) => ({
          ...answer,
          evidence: byResponse.get(answer.id) ?? [],
        })),
      };
      const [report] = await manager.query<Report[]>(
        'INSERT INTO reports (assessment_id, generated_by, format, report_data, request_key, generated_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [assessmentId, actor.id, format, snapshot, key, generatedAt],
      );
      if (recipients.length) {
        await manager.query(
          `INSERT INTO report_deliveries (report_id, recipient_id, recipient_email)
           SELECT $1, id, email FROM jsonb_to_recordset($2::jsonb) AS recipient(id uuid, email text)`,
          [report.id, JSON.stringify(recipients)],
        );
      }
      return report;
    });
  }

  async deliveries(actor: Actor, assessmentId: string, reportId: string) {
    return this.database.transaction(async (manager) => {
      await this.activeReport(manager, actor, assessmentId, reportId);
      return manager.query(
        'SELECT id, recipient_id, recipient_email, status, attempt_count, attempted_at, details FROM report_deliveries WHERE report_id = $1 AND deleted_at IS NULL ORDER BY recipient_email',
        [reportId],
      );
    }, true);
  }

  private async activeReport(
    manager: EntityManager,
    actor: Actor,
    assessmentId: string,
    reportId: string,
  ) {
    await this.assessments.authorized(manager, actor, assessmentId);
    const [report] = await manager.query<Report[]>(
      'SELECT * FROM reports WHERE id = $1 AND assessment_id = $2 AND generated_by = $3 AND deleted_at IS NULL',
      [reportId, assessmentId, actor.id],
    );
    if (!report) throw new AssessmentError(404, 'Reporte no disponible');
    return report;
  }

  async send(
    actor: Actor,
    assessmentId: string,
    reportId: string,
    retry = false,
  ) {
    const smtp = process.env.SMTP_URL;
    const from = process.env.SMTP_FROM;
    if (!smtp || !from)
      throw new AssessmentError(409, 'SMTP no está configurado');
    const token = randomUUID();
    const { report, batch } = await this.database.transaction(
      async (manager) => {
        const report = await this.activeReport(
          manager,
          actor,
          assessmentId,
          reportId,
        );
        await manager.query(
          `UPDATE report_deliveries SET status = 'indeterminate', details = 'Reserva de envío vencida',
         lease_token = NULL, lease_expires_at = NULL WHERE report_id = $1 AND status = 'processing'
         AND lease_expires_at <= ${utcNow} AND deleted_at IS NULL`,
          [reportId],
        );
        const batch = await manager.query<Delivery[]>(
          `SELECT id, recipient_id, recipient_email FROM report_deliveries
         WHERE report_id = $1 AND status = $2 AND deleted_at IS NULL
         ORDER BY created_at, id LIMIT 25 FOR UPDATE SKIP LOCKED`,
          [reportId, retry ? 'failed' : 'pending'],
        );
        if (batch.length)
          await manager.query(
            `UPDATE report_deliveries SET status = 'processing', attempt_count = attempt_count + 1,
         attempted_at = ${utcNow}, lease_token = $2, lease_expires_at = ${utcNow} + interval '30 minutes'
         WHERE id = ANY($1::uuid[])`,
            [batch.map(({ id }) => id), token],
          );
        return { report, batch };
      },
    );
    if (!batch.length) return this.deliveries(actor, assessmentId, reportId);

    const content = await renderReport(report.format, report.report_data).catch(
      () => null,
    );
    const active = await this.database.transaction(async (manager) => {
      try {
        await this.activeReport(manager, actor, assessmentId, reportId);
      } catch (error) {
        if (error instanceof AssessmentError) return [];
        throw error;
      }
      const users = await manager.query<Recipient[]>(
        'SELECT id, email, role FROM users WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL',
        [[actor.id, ...batch.map((row) => row.recipient_id)]],
      );
      return users.some(
        (user) => user.id === actor.id && user.role === 'evaluator',
      )
        ? users
        : [];
    }, true);
    const activeEmails = new Map(active.map(({ id, email }) => [id, email]));
    const smtpUrl = new URL(smtp);
    smtpUrl.searchParams.set('connectionTimeout', '10000');
    smtpUrl.searchParams.set('socketTimeout', '20000');
    const transporter = nodemailer.createTransport(smtpUrl.toString());
    const outcomes: Array<{
      id: string;
      status: string;
      details: string | null;
    }> = [];
    try {
      for (const delivery of batch) {
        if (
          !content ||
          activeEmails.get(delivery.recipient_id) !== delivery.recipient_email
        ) {
          outcomes.push({
            id: delivery.id,
            status: 'failed',
            details: 'Reporte o destinatario no disponible',
          });
          continue;
        }
        try {
          const result = await transporter.sendMail({
            from,
            to: delivery.recipient_email,
            subject: 'ISO-Guía 29110 · Reporte de evaluación',
            text: 'Se adjunta el reporte de evaluación solicitado.',
            attachments: [
              { filename: `reporte.${report.format.toLowerCase()}`, content },
            ],
          });
          outcomes.push({
            id: delivery.id,
            status: result.accepted.length ? 'sent' : 'failed',
            details: null,
          });
        } catch (error) {
          const failure = error as { responseCode?: number };
          outcomes.push({
            id: delivery.id,
            status: failure.responseCode ? 'failed' : 'indeterminate',
            details: failure.responseCode
              ? `SMTP ${failure.responseCode}`
              : 'SMTP no confirmó el resultado',
          });
        }
      }
    } finally {
      transporter.close();
    }
    // CASE is built only from numbered placeholders; all values are bound parameters.
    const ids = outcomes.map(({ id }) => id);
    const values = outcomes.flatMap(({ id, status, details }) => [
      id,
      status,
      details,
    ]);
    const cases = (column: number) =>
      outcomes
        .map(
          (_, index) =>
            `WHEN $${index * 3 + 3}::uuid THEN $${index * 3 + column}::text`,
        )
        .join(' ');
    await this.database.query(
      `UPDATE report_deliveries SET status = CASE id ${cases(4)} ELSE status END,
       details = CASE id ${cases(5)} ELSE details END, lease_token = NULL, lease_expires_at = NULL
       WHERE id = ANY($1::uuid[]) AND lease_token = $2 AND status = 'processing'
       AND lease_expires_at > ${utcNow} AND deleted_at IS NULL`,
      [ids, token, ...values],
    );
    return this.deliveries(actor, assessmentId, reportId);
  }
}
