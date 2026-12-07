import { createDataSource } from './data-source';
import { hashPassword } from '../../identity/infrastructure/passwords';

import { catalogEntries, relatedChecklists } from './catalog-data';
import { basicActivities } from './basic-profile-data';

async function seed() {
  const url = process.env.DATABASE_URL;
  const adminPassword = process.env.ISO_ADMIN_PASSWORD;
  if (!url || !adminPassword || adminPassword.length < 12) {
    throw new Error(
      'Define DATABASE_URL e ISO_ADMIN_PASSWORD con al menos doce caracteres.',
    );
  }

  const database = await createDataSource(url).initialize();
  try {
    await database.transaction(async (manager) => {
      const email = (process.env.ISO_ADMIN_EMAIL ?? 'admin@example.test')
        .trim()
        .toLowerCase();
      const passwordHash = await hashPassword(adminPassword);
      await manager.query(
        `INSERT INTO users (name, email, role, password_hash) VALUES ($1, $2, 'administrator', $3)
         ON CONFLICT (email) WHERE deleted_at IS NULL DO NOTHING`,
        ['Administración', email, passwordHash],
      );
      if (process.env.ISO_SEED_DEMO !== 'true') return;

      const [family] = await manager.query<Array<{ id: string }>>(
        `INSERT INTO standard_families (name, description) VALUES ('ISO/IEC 29110', 'Perfiles de ciclo de vida para entidades muy pequeñas')
         ON CONFLICT (name) WHERE deleted_at IS NULL DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      );
      const metadata = catalogEntries.map(
        ([code, title, edition, type, page, access_type, introduction]) => {
          const official_url = `https://www.iso.org/standard/${page}.html`;
          return {
            code,
            title,
            edition,
            type,
            official_url,
            access_type,
            introduction,
            sources: [{ title: 'Catálogo ISO', url: official_url }],
          };
        },
      );
      const standards = await manager.query<
        Array<{ code: string; id: string }>
      >(
        `INSERT INTO standards (family_id, code, title, edition, type, official_url, access_type, introduction, sources)
         SELECT $1, code, title, edition, type, official_url, access_type, introduction, sources
         FROM jsonb_to_recordset($2::jsonb) AS seed(code text, title text, edition text,
           type text, official_url text, access_type text, introduction text, sources jsonb)
         ON CONFLICT (family_id, code, edition) WHERE deleted_at IS NULL DO UPDATE
         SET code = EXCLUDED.code RETURNING id, code`,
        [family.id, JSON.stringify(metadata)],
      );
      const metadataByCode = new Map(
        standards.map((standard) => [standard.code, standard]),
      );
      const overview = metadataByCode.get('29110-1-1');
      const standard = metadataByCode.get('29110-5-1-2');
      if (!overview || !standard)
        throw new Error('Catálogo de ejemplo incompleto.');
      await manager.query(
        `INSERT INTO standard_links (source_standard_id, target_standard_id)
         SELECT $1, unnest($2::uuid[])
         ON CONFLICT (source_standard_id, target_standard_id) WHERE deleted_at IS NULL DO NOTHING`,
        [
          overview.id,
          standards
            .filter((item) => item.id !== overview.id)
            .map((item) => item.id),
        ],
      );
      const otherStandards = standards.filter(
        (entry) => entry.id !== standard.id,
      );
      const tree = await manager.query<
        Array<{ id: string; standard_id: string }>
      >(
        `INSERT INTO sections (standard_id, type, code, name)
         SELECT unnest($1::uuid[]), 'section', 'GUIA', 'Preguntas orientativas'
         ON CONFLICT (standard_id, code) WHERE deleted_at IS NULL DO UPDATE SET code = EXCLUDED.code RETURNING id, standard_id`,
        [otherStandards.map((entry) => entry.id)],
      );
      const byStandard = new Map(
        tree.map((section) => [section.standard_id, section.id]),
      );
      const questions = otherStandards.flatMap((entry) =>
        relatedChecklists[entry.code].map(([statement, product], index) => ({
          standard_id: entry.id,
          section_id: byStandard.get(entry.id),
          code: `GUIA.${index + 1}`,
          statement,
          product,
          sort_order: index,
        })),
      );
      await manager.query(
        `INSERT INTO items (standard_id, section_id, code, statement, expected_work_product, sort_order)
         SELECT standard_id, section_id, code, statement, product, sort_order
         FROM jsonb_to_recordset($1::jsonb) AS seed(standard_id uuid, section_id uuid, code text, statement text, product text, sort_order integer)
         ON CONFLICT (standard_id, code) WHERE deleted_at IS NULL DO NOTHING`,
        [JSON.stringify(questions)],
      );
      const sections = await manager.query<Array<{ id: string; code: string }>>(
        `INSERT INTO sections (standard_id, type, code, name, sort_order)
         VALUES ($1, 'process', 'GP', 'Gestión del proyecto', 0), ($1, 'process', 'IS', 'Implementación del software', 1)
         ON CONFLICT (standard_id, code) WHERE deleted_at IS NULL DO UPDATE SET code = EXCLUDED.code RETURNING id, code`,
        [standard.id],
      );
      const sectionIds = new Map(sections.map(({ id, code }) => [code, id]));
      const activityRows = basicActivities.map(
        ([process, code, name], sort_order) => ({
          parent_id: sectionIds.get(process),
          code,
          name,
          sort_order,
        }),
      );
      const activities = await manager.query<
        Array<{ id: string; code: string }>
      >(
        `INSERT INTO sections (standard_id, parent_id, type, code, name, sort_order)
         SELECT $1, parent_id, 'activity', code, name, sort_order
         FROM jsonb_to_recordset($2::jsonb) AS seed(parent_id uuid, code text, name text, sort_order integer)
         ON CONFLICT (standard_id, code) WHERE deleted_at IS NULL DO UPDATE SET code = EXCLUDED.code RETURNING id, code`,
        [standard.id, JSON.stringify(activityRows)],
      );
      const activityIds = new Map(activities.map(({ id, code }) => [code, id]));
      const tasks = basicActivities.flatMap(([process, activity, , prompts]) =>
        prompts.map(([statement, product], index) => ({
          section_id: activityIds.get(activity),
          code: `${activity}.${index + 1}`,
          statement,
          product,
          responsible_roles: [process],
        })),
      );
      const rows = tasks.map((task, sort_order) => ({ ...task, sort_order }));
      await manager.query(
        `INSERT INTO items (standard_id, section_id, code, statement, expected_work_product, sort_order, responsible_roles)
         SELECT $1, section_id, code, statement, product, sort_order, responsible_roles
         FROM jsonb_to_recordset($2::jsonb) AS seed(section_id uuid, code text, statement text, product text,
           sort_order integer, responsible_roles text[])
         ON CONFLICT (standard_id, code) WHERE deleted_at IS NULL DO NOTHING`,
        [standard.id, JSON.stringify(rows)],
      );
    });
  } finally {
    await database.destroy();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
