import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  catalogDetails,
  catalogEntries,
  relatedChecklists,
  relatedOfficialPages,
} from './catalog-data';
import { basicActivities } from './basic-profile-data';

@Injectable()
export class CatalogSeeder {
  async seed(manager: EntityManager): Promise<void> {
    const [family] = await manager.query<Array<{ id: string }>>(
      `INSERT INTO standard_families (name, description) VALUES ('ISO/IEC 29110', 'Perfiles de ciclo de vida para entidades muy pequeñas')
     ON CONFLICT (name) WHERE deleted_at IS NULL DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    );
    const metadata = catalogEntries.map(
      ([code, title, edition, type, page, access_type, introduction]) => {
        const official_url = `https://www.iso.org/standard/${page}.html`;
        const [audience, purpose, profiles, main_content] =
          catalogDetails[code];
        const sources = [{ title: 'Catálogo ISO', url: official_url }];
        const related = relatedOfficialPages[code];
        if (related) {
          sources.push({
            title: related[0],
            url: `https://www.iso.org/standard/${related[1]}.html`,
          });
        }
        return {
          code,
          title,
          edition,
          type,
          official_url,
          access_type,
          introduction,
          audience,
          purpose,
          profiles,
          main_content,
          sources,
        };
      },
    );
    const standards = await manager.query<Array<{ code: string; id: string }>>(
      `INSERT INTO standards (family_id, code, title, edition, type, official_url, access_type, introduction,
       audience, purpose, profiles, main_content, sources)
     SELECT $1, code, title, edition, type, official_url, access_type, introduction,
       audience, purpose, profiles, main_content, sources
     FROM jsonb_to_recordset($2::jsonb) AS seed(code text, title text, edition text,
       type text, official_url text, access_type text, introduction text,
       audience text, purpose text, profiles text[], main_content text, sources jsonb)
     ON CONFLICT (family_id, code, edition) WHERE deleted_at IS NULL DO UPDATE
     SET audience = COALESCE(NULLIF(standards.audience, ''), EXCLUDED.audience),
       purpose = COALESCE(NULLIF(standards.purpose, ''), EXCLUDED.purpose),
       profiles = CASE WHEN cardinality(standards.profiles) = 0 THEN EXCLUDED.profiles ELSE standards.profiles END,
       main_content = COALESCE(NULLIF(standards.main_content, ''), EXCLUDED.main_content),
       sources = CASE WHEN standards.sources = '[]' OR standards.sources =
         jsonb_build_array(jsonb_build_object('title', 'Catálogo ISO', 'url', EXCLUDED.official_url))
         THEN EXCLUDED.sources ELSE standards.sources END,
       access_type = CASE WHEN standards.official_url = EXCLUDED.official_url AND standards.access_type = 'paid'
         THEN EXCLUDED.access_type ELSE standards.access_type END
     RETURNING id, code`,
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
    const activities = await manager.query<Array<{ id: string; code: string }>>(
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
  }
}
