import { randomUUID } from 'node:crypto';
import { PostgresAssessments } from '../src/assessments/infrastructure/postgres-assessments';
import { Database } from '../src/infrastructure/database/database.module';
import type { Actor } from '../src/identity/application/sessions';

const describeDatabase =
  process.env.ISO_DATABASE_INTEGRATION === 'true' ? describe : describe.skip;

describeDatabase('PostgreSQL assessment repository', () => {
  let database: Database;
  let assessments: PostgresAssessments;
  const actor: Actor = {
    id: randomUUID(),
    name: 'Pruebas SQL',
    email: `${randomUUID()}@example.test`,
    role: 'evaluator',
  };

  beforeAll(async () => {
    database = new Database();
    assessments = new PostgresAssessments(database);
    await database.query(
      "INSERT INTO users (id, name, email, role, password_hash) VALUES ($1, $2, $3, 'evaluator', 'test only')",
      [actor.id, actor.name, actor.email],
    );
  });
  afterAll(async () => database.onApplicationShutdown());

  it('freezes snapshots, reads a batch without joins, and serializes concurrent answers', async () => {
    const family = randomUUID();
    const standard = randomUUID();
    const section = randomUUID();
    const subject = randomUUID();
    await database.query(
      'INSERT INTO standard_families (id, name) VALUES ($1, $2)',
      [family, family],
    );
    await database.query(
      "INSERT INTO standards (id, family_id, code, title, edition, type, official_url, access_type) VALUES ($1, $2, 'test', 'Prueba', '1', 'guide', 'https://example.test', 'free')",
      [standard, family],
    );
    await database.query(
      "INSERT INTO sections (id, standard_id, type, code, name) VALUES ($1, $2, 'process', 'GP', 'Gestión')",
      [section, standard],
    );
    await database.query(
      "INSERT INTO assessment_subjects (id, type, name, team_size, target_profile) VALUES ($1, 'project', 'Prueba local', 3, 'Básico')",
      [subject],
    );
    const insertItems = (first: number, last: number) =>
      database.query(
        `INSERT INTO items (standard_id, section_id, code, statement, sort_order)
       SELECT $1, $2, n::text, 'Enunciado inicial', n FROM generate_series($3::int, $4::int) AS n`,
        [standard, section, first, last],
      );
    await insertItems(1, 1);
    const small = await assessments.open(actor, subject, standard);
    await insertItems(2, 50);
    const large = await assessments.open(actor, subject, standard);
    await database.query(
      "UPDATE items SET statement = 'Enunciado editado' WHERE standard_id = $1",
      [standard],
    );

    const collected: string[] = [];
    const original = database.transaction.bind(database);
    const observer = jest
      .spyOn(database, 'transaction')
      .mockImplementation((work, consistent) =>
        original(async (manager) => {
          const query = manager.query.bind(manager);
          const trace = jest
            .spyOn(manager, 'query')
            .mockImplementation((sql, params) => {
              collected.push(sql);
              return query(sql, params);
            });
          try {
            return await work(manager);
          } finally {
            trace.mockRestore();
          }
        }, consistent),
      );
    const one = await assessments.detail(actor, small.id, { offset: 0 });
    const batchCount = collected.length;
    collected.length = 0;
    const fifty = await assessments.detail(actor, large.id, { offset: 0 });
    expect(one.responses).toHaveLength(1);
    expect(fifty.responses).toHaveLength(50);
    expect(collected).toHaveLength(batchCount);
    expect(collected.length).toBeGreaterThan(0);
    expect(collected.every((statement) => !/\bJOIN\b/i.test(statement))).toBe(
      true,
    );
    expect(JSON.stringify(fifty.responses[0])).toContain('Enunciado inicial');
    observer.mockRestore();

    await Promise.all(
      fifty.responses.slice(0, 2).map(({ id }) =>
        assessments.answer(actor, large.id, id, {
          value: 'C',
          notes: null,
          assigneeId: null,
          improvementAction: null,
        }),
      ),
    );
    const updated = await assessments.detail(actor, large.id, { offset: 0 });
    expect(Number(updated.assessment.compliance_percentage)).toBe(4);
    await expect(
      assessments.detail({ ...actor, id: randomUUID() }, large.id, {
        offset: 0,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await assessments.close(actor, large.id);
    await expect(
      assessments.answer(actor, large.id, fifty.responses[0].id, {
        value: 'NA',
        notes: null,
        assigneeId: null,
        improvementAction: null,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('stores the observation, the responsible user and the answer date per item (RF-08)', async () => {
    const family = randomUUID();
    const standard = randomUUID();
    const section = randomUUID();
    const subject = randomUUID();
    await database.query(
      'INSERT INTO standard_families (id, name) VALUES ($1, $2)',
      [family, family],
    );
    await database.query(
      "INSERT INTO standards (id, family_id, code, title, edition, type, official_url, access_type) VALUES ($1, $2, 'rf08', 'Prueba', '1', 'guide', 'https://example.test', 'free')",
      [standard, family],
    );
    await database.query(
      "INSERT INTO sections (id, standard_id, type, code, name) VALUES ($1, $2, 'process', 'GP', 'Gestión')",
      [section, standard],
    );
    await database.query(
      "INSERT INTO assessment_subjects (id, type, name, team_size, target_profile) VALUES ($1, 'project', 'Prueba RF-08', 3, 'Básico')",
      [subject],
    );
    await database.query(
      `INSERT INTO items (standard_id, section_id, code, statement, sort_order)
       VALUES ($1, $2, '1', 'Enunciado', 1)`,
      [standard, section],
    );
    const assessment = await assessments.open(actor, subject, standard);
    const before = await assessments.detail(actor, assessment.id, {
      offset: 0,
    });
    expect(before.responses[0].answered_at).toBeNull();

    await assessments.answer(actor, assessment.id, before.responses[0].id, {
      value: 'P',
      notes: 'Observación del evaluador',
      assigneeId: actor.id,
      improvementAction: 'Completar el plan',
    });

    const after = await assessments.detail(actor, assessment.id, {
      offset: 0,
    });
    expect(after.responses[0]).toMatchObject({
      value: 'P',
      notes: 'Observación del evaluador',
      assignee_id: actor.id,
      improvement_action: 'Completar el plan',
    });
    expect(after.responses[0].answered_at).not.toBeNull();
  });
});
