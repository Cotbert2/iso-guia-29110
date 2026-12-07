import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Item, Section } from '../../catalog/application/catalog';
import { AccessError, type Actor } from '../../identity/application/sessions';
import { Database } from '../../infrastructure/database/database.module';
import {
  AssessmentError,
  type Answer,
  type AssessmentStore,
  type ChecklistFilter,
  type SubjectInput,
} from '../application/assessments';
import { freezeChecklist } from '../domain/checklist';
import {
  calculateCompliance,
  type Counts,
  type ResponseValue,
} from '../domain/compliance';

import { summarizeGroups, type GroupCount } from '../domain/dashboard';

type Subject = { id: string; name: string; target_profile: string };
export type Assessment = {
  id: string;
  subject_id: string;
  standard_id: string;
  evaluator_id: string;
  closed_at: Date | null;
  header_snapshot: Record<string, unknown>;
  compliance_percentage: string | null;
  implementation_status: string | null;
  evidence_complete: boolean;
};
type ResponseRow = {
  id: string;
  process_id: string | null;
  value: ResponseValue | null;
  improvement_action: string | null;
};
export const utcNow = "(statement_timestamp() AT TIME ZONE 'UTC')";

@Injectable()
export class PostgresAssessments implements AssessmentStore {
  constructor(private readonly database: Database) {}

  subjects() {
    return this.database.query(
      'SELECT * FROM assessment_subjects WHERE deleted_at IS NULL ORDER BY name, id LIMIT 200',
    );
  }

  async createSubject(input: SubjectInput) {
    const [subject] = await this.database.query(
      'INSERT INTO assessment_subjects (type, name, team_size, target_profile) VALUES ($1, $2, $3, $4) RETURNING *',
      [input.type, input.name, input.teamSize, input.targetProfile],
    );
    return subject;
  }

  async activeSubject(
    manager: EntityManager,
    id: string,
    lock = false,
  ): Promise<Subject> {
    const [subject] = await manager.query<Subject[]>(
      `SELECT * FROM assessment_subjects WHERE id = $1 AND deleted_at IS NULL${lock ? ' FOR SHARE' : ''}`,
      [id],
    );
    if (!subject)
      throw new AssessmentError(404, 'Organización o proyecto no disponible');
    return subject;
  }

  async authorized(
    manager: EntityManager,
    actor: Actor,
    id: string,
    writable = false,
  ): Promise<Assessment> {
    const [assessment] = await manager.query<Assessment[]>(
      `SELECT * FROM assessments WHERE id = $1 AND deleted_at IS NULL${writable ? ' FOR UPDATE' : ''}`,
      [id],
    );
    if (!assessment) throw new AssessmentError(404, 'Evaluación no disponible');
    if (actor.role !== 'evaluator' || assessment.evaluator_id !== actor.id)
      throw new AccessError(403);
    await this.activeSubject(manager, assessment.subject_id, writable);
    if (writable && assessment.closed_at)
      throw new AssessmentError(409, 'La evaluación está cerrada');
    return assessment;
  }

  open(actor: Actor, subjectId: string, standardId: string) {
    return this.database.transaction(async (manager) => {
      const subject = await this.activeSubject(manager, subjectId, true);
      const [standard] = await manager.query<
        Array<{
          family_id: string;
          code: string;
          title: string;
          edition: string;
        }>
      >(
        'SELECT family_id, code, title, edition FROM standards WHERE id = $1 AND deleted_at IS NULL FOR SHARE',
        [standardId],
      );
      if (!standard) throw new AssessmentError(404, 'Norma no disponible');
      const sections = await manager.query<Section[]>(
        'SELECT * FROM sections WHERE standard_id = $1 AND deleted_at IS NULL ORDER BY sort_order, id',
        [standardId],
      );
      const items = await manager.query<Item[]>(
        'SELECT * FROM items WHERE standard_id = $1 AND deleted_at IS NULL ORDER BY sort_order, id',
        [standardId],
      );
      if (!items.length)
        throw new AssessmentError(409, 'La norma tiene una lista vacía');
      const snapshot = freezeChecklist(sections, items);
      const [assessment] = await manager.query<Assessment[]>(
        'INSERT INTO assessments (subject_id, standard_id, evaluator_id, header_snapshot) VALUES ($1, $2, $3, $4) RETURNING *',
        [
          subjectId,
          standardId,
          actor.id,
          {
            subject_name: subject.name,
            target_profile: subject.target_profile,
            family_id: standard.family_id,
            standard_code: standard.code,
            standard_title: standard.title,
            edition: standard.edition,
            evaluator_name: actor.name,
          },
        ],
      );
      await manager.query(
        `INSERT INTO responses (assessment_id, standard_id, item_id, process_id, position, item_snapshot)
         SELECT $1, $2, item_id, process_id, position, item_snapshot
         FROM jsonb_to_recordset($3::jsonb) AS row(item_id uuid, process_id uuid, position integer, item_snapshot jsonb)`,
        [assessment.id, standardId, JSON.stringify(snapshot)],
      );
      return assessment;
    }, true);
  }

  detail(actor: Actor, id: string, filter: ChecklistFilter) {
    return this.database.transaction(async (manager) => {
      const assessment = await this.authorized(manager, actor, id);
      const matching = `($2::uuid IS NULL OR process_id = $2)
        AND ($3::text IS NULL OR ($3 = 'pending' AND value IS NULL) OR ($3 = 'gap' AND value IN ('P', 'NC')) OR value = $3)`;
      const parameters = [id, filter.processId ?? null, filter.value ?? null];
      const [progress] = await manager.query<
        { total: number; answered: number; matching: number }[]
      >(
        `SELECT count(*)::int AS total, count(value)::int AS answered,
         (count(*) FILTER (WHERE ${matching}))::int AS matching
         FROM responses WHERE assessment_id = $1 AND deleted_at IS NULL`,
        parameters,
      );
      const responses = await manager.query<ResponseRow[]>(
        `SELECT * FROM responses WHERE assessment_id = $1 AND deleted_at IS NULL
         AND ${matching}
         ORDER BY position, id LIMIT 51 OFFSET $4`,
        [...parameters, filter.offset],
      );
      const page = responses.slice(0, 50);
      const evidence = await this.evidenceFor(
        manager,
        page.map(({ id }) => id),
      );
      const processGroups = await manager.query<
        Array<GroupCount & { path: Array<{ id: string; name: string }> }>
      >(
        `SELECT assessment_id, process_id, item_snapshot->'path' AS path, value, count(*)::int AS count
         FROM responses
         WHERE assessment_id = $1 AND deleted_at IS NULL AND process_id IS NOT NULL
         GROUP BY assessment_id, process_id, item_snapshot->'path', value
         ORDER BY min(position)`,
        [id],
      );
      const processes = Array.from(
        new Map(
          processGroups.map(({ process_id, path }) => [
            process_id,
            { process_id, path },
          ]),
        ).values(),
      );
      return {
        assessment,
        responses: page,
        evidence,
        processes,
        processCompliance:
          summarizeGroups(processGroups).byAssessment[id]?.processes ?? {},
        progress,
        more: responses.length > 50,
      };
    }, true);
  }

  evidenceFor(manager: EntityManager, ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return manager.query<
      Array<{
        response_id: string;
        description?: string;
        external_url?: string;
        file_name?: string;
      }>
    >(
      'SELECT id, response_id, type, description, external_url, file_name, mime_type, size_bytes FROM evidence WHERE response_id = ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY created_at, id',
      [ids],
    );
  }

  answer(actor: Actor, id: string, responseId: string, input: Answer) {
    return this.database.transaction(async (manager) => {
      await this.authorized(manager, actor, id, true);
      const [response] = await manager.query<ResponseRow[]>(
        'SELECT id, value FROM responses WHERE id = $1 AND assessment_id = $2 AND deleted_at IS NULL',
        [responseId, id],
      );
      if (!response) throw new AssessmentError(404, 'Ítem no disponible');

      let assignee: { id: string; name: string } | undefined;
      if (input.value !== null) {
        [assignee] = await manager.query<Array<{ id: string; name: string }>>(
          'SELECT id, name FROM users WHERE id = $1 AND deleted_at IS NULL FOR SHARE',
          [input.assigneeId ?? actor.id],
        );
        if (!assignee)
          throw new AssessmentError(404, 'Responsable no disponible');
      }
      await manager.query(
        `UPDATE responses SET value = $2, notes = $3, assignee_id = $4, assignee_name = $5,
         answered_at = CASE WHEN $2::text IS NULL THEN NULL ELSE ${utcNow} END, improvement_action = $6 WHERE id = $1`,
        [
          responseId,
          input.value,
          input.value === null ? null : input.notes,
          assignee?.id ?? null,
          assignee?.name ?? null,
          input.value === null ? null : input.improvementAction,
        ],
      );
      if (input.value === null) {
        await manager.query(
          `UPDATE evidence SET deleted_at = ${utcNow} WHERE response_id = $1 AND deleted_at IS NULL`,
          [responseId],
        );
      }
      return this.recalculate(manager, id);
    });
  }

  async recalculate(manager: EntityManager, id: string) {
    const counts: Counts = { C: 0, P: 0, NC: 0, NA: 0, pending: 0 };
    const responses = await manager.query<ResponseRow[]>(
      'SELECT id, value FROM responses WHERE assessment_id = $1 AND deleted_at IS NULL',
      [id],
    );
    for (const response of responses) counts[response.value ?? 'pending']++;
    const applicable = responses.filter(({ value }) => value !== 'NA');
    const backed = new Set(
      (
        await this.evidenceFor(
          manager,
          applicable.map((row) => row.id),
        )
      ).map((row) => row.response_id),
    );
    const evidenceComplete =
      applicable.length > 0 && applicable.every((row) => backed.has(row.id));
    const result = calculateCompliance(counts);
    await manager.query(
      'UPDATE assessments SET compliance_percentage = $2, implementation_status = $3, evidence_complete = $4 WHERE id = $1',
      [id, result.percentage, result.status, evidenceComplete],
    );
    return { ...result, evidenceComplete };
  }

  dashboard(actor: Actor, subjectId: string) {
    return this.database.transaction(async (manager) => {
      await this.activeSubject(manager, subjectId);
      const assessments = await manager.query<Assessment[]>(
        `SELECT DISTINCT ON (header_snapshot->>'family_id', header_snapshot->>'standard_code') *
         FROM assessments WHERE subject_id = $1 AND evaluator_id = $2 AND deleted_at IS NULL
         ORDER BY header_snapshot->>'family_id', header_snapshot->>'standard_code', assessed_at DESC, id DESC`,
        [subjectId, actor.id],
      );
      const ids = assessments.map(({ id }) => id);
      const counts: GroupCount[] = [];
      for (let offset = 0; offset < ids.length; offset += 100) {
        const groups = await manager.query<GroupCount[]>(
          `SELECT assessment_id, process_id, value, count(*)::int AS count FROM responses
           WHERE assessment_id = ANY($1::uuid[]) AND deleted_at IS NULL GROUP BY assessment_id, process_id, value`,
          [ids.slice(offset, offset + 100)],
        );
        counts.push(...groups);
      }
      return { assessments, ...summarizeGroups(counts) };
    }, true);
  }

  history(actor: Actor, subjectId: string) {
    return this.database.transaction(async (manager) => {
      await this.activeSubject(manager, subjectId);
      return manager.query(
        'SELECT * FROM assessments WHERE subject_id = $1 AND evaluator_id = $2 AND deleted_at IS NULL ORDER BY assessed_at DESC, id DESC LIMIT 200',
        [subjectId, actor.id],
      );
    }, true);
  }

  close(actor: Actor, id: string) {
    return this.database.transaction(async (manager) => {
      await this.authorized(manager, actor, id, true);
      await manager.query(
        `UPDATE assessments SET closed_at = ${utcNow} WHERE id = $1`,
        [id],
      );
    });
  }
}
