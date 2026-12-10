import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { requireRole, Sessions } from '../../identity/application/sessions';
import { Database } from '../../infrastructure/database/database.module';
import { normalizeEvidenceUrl } from '../../evidence/application/evidence';
import { choice, object, string, uuid } from '../../shared/presentation/input';
import { sectionDescendants } from '../application/section-tree';
import { utcNow } from '../../assessments/infrastructure/postgres-assessments';

type Kind = 'standards' | 'sections' | 'items';
const kinds = ['standards', 'sections', 'items'] as const;

function optionalText(value: unknown, limit = 4000) {
  return value === '' || value === undefined || value === null
    ? ''
    : string(value, limit);
}

function url(value: unknown) {
  try {
    return normalizeEvidenceUrl(string(value, 2048));
  } catch {
    throw new BadRequestException('URL inválida');
  }
}

function order(value: unknown) {
  const number = value ?? 0;
  if (
    typeof number !== 'number' ||
    !Number.isInteger(number) ||
    number < 0 ||
    number > 100000
  )
    throw new BadRequestException('Orden inválido');
  return number;
}

@Controller('api/admin/catalog')
export class CatalogAdminController {
  constructor(
    private readonly database: Database,
    private readonly sessions: Sessions,
  ) {}

  private async admin(header?: string) {
    requireRole(
      (await this.sessions.authenticate(header)).actor,
      'administrator',
    );
  }

  @Get('families')
  async families(@Headers('authorization') header?: string) {
    await this.admin(header);
    return this.database.query(
      'SELECT id, name FROM standard_families WHERE deleted_at IS NULL ORDER BY name',
    );
  }

  @Post('families')
  async createFamily(
    @Body() raw: unknown,
    @Headers('authorization') header?: string,
  ) {
    await this.admin(header);
    const body = object(raw);
    const [family] = await this.database.query(
      'INSERT INTO standard_families (name, description) VALUES ($1, $2) RETURNING id, name',
      [string(body.name), optionalText(body.description)],
    );
    return family;
  }

  @Post(':kind')
  async create(
    @Param('kind') kind: string,
    @Body() raw: unknown,
    @Headers('authorization') header?: string,
  ) {
    await this.admin(header);
    return this.save(choice(kind, kinds), object(raw));
  }

  @Patch(':kind/:id')
  async update(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() raw: unknown,
    @Headers('authorization') header?: string,
  ) {
    await this.admin(header);
    return this.save(choice(kind, kinds), object(raw), uuid(id));
  }

  @Delete(':kind/:id')
  @HttpCode(204)
  async archive(
    @Param('kind') token: string,
    @Param('id') id: string,
    @Headers('authorization') header?: string,
  ) {
    await this.admin(header);
    const kind = choice(token, kinds);
    uuid(id);
    await this.database.transaction(async (manager) => {
      const initial = await this.active(manager, kind, id);
      if (kind === 'standards') {
        await this.active(manager, 'standards', id, true);
        await this.active(manager, 'standards', id);
        await manager.query(
          `UPDATE items SET deleted_at = ${utcNow} WHERE standard_id = $1 AND deleted_at IS NULL`,
          [id],
        );
        await manager.query(
          `UPDATE sections SET deleted_at = ${utcNow} WHERE standard_id = $1 AND deleted_at IS NULL`,
          [id],
        );
        await manager.query(
          `UPDATE standard_links SET deleted_at = ${utcNow}
          WHERE (source_standard_id = $1 OR target_standard_id = $1) AND deleted_at IS NULL`,
          [id],
        );
      } else {
        await this.active(manager, 'standards', initial.standard_id, true);
        await this.active(manager, kind, id);
        if (kind === 'sections') {
          const sections = await manager.query<
            Array<{ id: string; parent_id: string | null }>
          >(
            'SELECT id, parent_id FROM sections WHERE standard_id = $1 AND deleted_at IS NULL',
            [initial.standard_id],
          );
          const ids = sectionDescendants(sections, id);
          await manager.query(
            `UPDATE items SET deleted_at = ${utcNow} WHERE section_id = ANY($1::uuid[]) AND deleted_at IS NULL`,
            [ids],
          );
          await manager.query(
            `UPDATE sections SET deleted_at = ${utcNow} WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
            [ids],
          );
          return;
        }
      }
      await manager.query(
        `UPDATE ${kind} SET deleted_at = ${utcNow} WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      );
    });
  }

  private async active(
    manager: EntityManager,
    table: Kind | 'standard_families',
    id: string,
    lock = false,
  ) {
    const [row] = await manager.query<
      Array<{ id: string; standard_id: string }>
    >(
      `SELECT * FROM ${table} WHERE id = $1 AND deleted_at IS NULL${lock ? ' FOR UPDATE' : ''}`,
      [id],
    );
    if (!row) throw new NotFoundException('Registro de catálogo no disponible');
    return row;
  }

  private save(kind: Kind, body: Record<string, unknown>, id?: string) {
    return this.database.transaction(async (manager) => {
      const code = string(body.code);
      if (kind === 'standards') {
        const family = uuid(body.family_id);
        await this.active(manager, 'standard_families', family);
        const description: Record<string, unknown> = {};
        for (const field of ['audience', 'purpose', 'main_content']) {
          if (body[field] !== undefined)
            description[field] = optionalText(body[field]);
        }
        if (Array.isArray(body.profiles)) {
          description.profiles = body.profiles
            .slice(0, 20)
            .map((profile) => string(profile, 160));
        }
        const sources: Array<{ title: string; url: string }> = [];
        if (Array.isArray(body.sources)) {
          for (const raw of body.sources.slice(0, 20)) {
            const source = object(raw);
            sources.push({ title: string(source.title), url: url(source.url) });
          }
        }
        return this.write(
          manager,
          kind,
          {
            family_id: family,
            code,
            title: string(body.title),
            edition: string(body.edition),
            type: choice(body.type, [
              'overview',
              'profile',
              'assessment_certification',
              'guide',
            ]),
            introduction: optionalText(body.introduction),
            ...description,
            official_url: url(body.official_url),
            access_type: choice(body.access_type, [
              'free',
              'paid',
              'institutional',
              'reference',
            ]),
            sources: JSON.stringify(sources),
          },
          id,
        );
      }
      const standard = uuid(body.standard_id);
      await this.active(manager, 'standards', standard, true);
      if (id && (await this.active(manager, kind, id)).standard_id !== standard)
        throw new BadRequestException('El registro pertenece a otra norma');
      if (kind === 'sections') {
        const parent = body.parent_id ? uuid(body.parent_id) : null;
        if (parent) {
          const sections = await manager.query<
            Array<{ id: string; parent_id: string | null }>
          >(
            'SELECT id, parent_id FROM sections WHERE standard_id = $1 AND deleted_at IS NULL',
            [standard],
          );
          if (
            !sections.some((section) => section.id === parent) ||
            (id && sectionDescendants(sections, id).includes(parent))
          ) {
            throw new BadRequestException('El apartado padre no es válido');
          }
        }
        return this.write(
          manager,
          kind,
          {
            standard_id: standard,
            parent_id: parent,
            code,
            name: string(body.name),
            type: choice(body.type, ['process', 'activity', 'task', 'section']),
            sort_order: order(body.sort_order),
          },
          id,
        );
      }
      const section = await this.active(
        manager,
        'sections',
        uuid(body.section_id),
      );
      if (section.standard_id !== standard)
        throw new BadRequestException('El apartado pertenece a otra norma');
      return this.write(
        manager,
        kind,
        {
          standard_id: standard,
          section_id: section.id,
          code,
          statement: string(body.statement, 4000),
          expected_work_product: optionalText(body.expected_work_product),
          sort_order: order(body.sort_order),
        },
        id,
      );
    });
  }

  private async write(
    manager: EntityManager,
    table: Kind,
    data: Record<string, unknown>,
    id?: string,
  ) {
    const fields = Object.keys(data);
    const values = Object.values(data);
    const parameters = fields.map((_, index) => `$${index + 1}`);
    const [row] = id
      ? await manager.query<unknown[]>(
          `WITH changed AS (UPDATE ${table} SET ${fields.map((field, i) => `${field} = ${parameters[i]}`).join(', ')}
       WHERE id = $${fields.length + 1} AND deleted_at IS NULL RETURNING *) SELECT * FROM changed`,
          [...values, id],
        )
      : await manager.query<unknown[]>(
          `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${parameters.join(', ')}) RETURNING *`,
          values,
        );
    if (!row) throw new NotFoundException();
    return row;
  }
}
