import { Injectable } from '@nestjs/common';
import { Database } from '../../infrastructure/database/database.module';
import type {
  CatalogStore,
  Item,
  Section,
  Standard,
  StandardLink,
} from '../application/catalog';

@Injectable()
export class PostgresCatalog implements CatalogStore {
  constructor(private readonly database: Database) {}

  async current() {
    const families = await this.database.query<{ id: string }>(
      'SELECT id FROM standard_families WHERE deleted_at IS NULL',
    );
    if (!families.length) return [];
    return this.database.query<Standard>(
      `SELECT id, type, code, title, edition, official_url, access_type FROM standards
       WHERE family_id = ANY($1::uuid[]) AND is_current AND deleted_at IS NULL ORDER BY code`,
      [families.map(({ id }) => id)],
    );
  }

  links(ids: string[]) {
    return this.database.query<StandardLink>(
      `SELECT source_standard_id, target_standard_id FROM standard_links
       WHERE source_standard_id = ANY($1::uuid[]) AND target_standard_id = ANY($1::uuid[])
       AND deleted_at IS NULL ORDER BY source_standard_id, target_standard_id`,
      [ids],
    );
  }

  async standard(id: string) {
    const [standard] = await this.database.query<Standard>(
      'SELECT * FROM standards WHERE id = $1 AND deleted_at IS NULL',
      [id],
    );
    return standard;
  }

  async checklist(id: string) {
    const [sections, items] = await Promise.all([
      this.database.query<Section>(
        'SELECT id, parent_id, type, code, name, sort_order FROM sections WHERE standard_id = $1 AND deleted_at IS NULL ORDER BY sort_order, id',
        [id],
      ),
      this.database.query<Item>(
        'SELECT id, section_id, code, statement, expected_work_product, responsible_roles, sort_order FROM items WHERE standard_id = $1 AND deleted_at IS NULL ORDER BY sort_order, id',
        [id],
      ),
    ]);
    return { sections, items };
  }
}
