import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Module,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { AssessmentError } from '../../assessments/application/assessments';
import { PostgresAssessments } from '../../assessments/infrastructure/postgres-assessments';
import { AssessmentModule } from '../../assessments/presentation/assessment.module';
import { Sessions } from '../../identity/application/sessions';
import { IdentityModule } from '../../identity/presentation/identity.module';
import { Database } from '../../infrastructure/database/database.module';
import { object, string, uuid } from '../../shared/presentation/input';
import {
  normalizeEvidenceUrl,
  type EvidenceStorage,
} from '../application/evidence';
import { createEvidenceStorage } from '../infrastructure/evidence-storage';

const STORAGE = Symbol('evidence-storage');
type FileUpload = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
const acceptedMimes = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
];

@Controller('api/assessments/:id/responses/:responseId/evidence')
class EvidenceController {
  constructor(
    private readonly database: Database,
    private readonly sessions: Sessions,
    private readonly assessments: PostgresAssessments,
    @Inject(STORAGE) private readonly storage: EvidenceStorage,
  ) {}

  private async response(
    manager: EntityManager,
    responseId: string,
    assessmentId: string,
  ) {
    const [row] = await manager.query<Array<{ id: string }>>(
      'SELECT id FROM responses WHERE id = $1 AND assessment_id = $2 AND deleted_at IS NULL',
      [uuid(responseId), uuid(assessmentId)],
    );
    if (!row) throw new AssessmentError(404, 'Ítem no disponible');
    return row.id;
  }

  @Post('link')
  async link(
    @Param('id') id: string,
    @Param('responseId') responseId: string,
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    const { actor } = await this.sessions.authenticate(authorization);
    const input = object(raw);
    let url: string;
    try {
      url = normalizeEvidenceUrl(string(input.url, 2048));
    } catch {
      throw new BadRequestException('Enlace de evidencia inválido');
    }
    const description = input.description
      ? string(input.description, 1000)
      : '';
    return this.database.transaction(async (manager) => {
      await this.assessments.authorized(manager, actor, uuid(id), true);
      const target = await this.response(manager, responseId, id);
      const [record] = await manager.query<unknown[]>(
        "INSERT INTO evidence (response_id, type, description, external_url) VALUES ($1, 'link', $2, $3) RETURNING id",
        [target, description, url],
      );
      await this.assessments.recalculate(manager, id);
      return record;
    });
  }

  @Post('file')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(
    @Param('id') id: string,
    @Param('responseId') responseId: string,
    @UploadedFile() file: FileUpload | undefined,
    @Headers('authorization') authorization?: string,
  ) {
    const { actor } = await this.sessions.authenticate(authorization);
    if (!file || !file.size || !acceptedMimes.includes(file.mimetype))
      throw new BadRequestException('Archivo de evidencia inválido');
    const key = randomUUID();
    await this.database.transaction(async (manager) => {
      await this.assessments.authorized(manager, actor, uuid(id), true);
      await this.response(manager, responseId, id);
    });
    await this.storage.put(key, file.buffer, file.mimetype);
    try {
      return await this.database.transaction(async (manager) => {
        await this.assessments.authorized(manager, actor, uuid(id), true);
        const target = await this.response(manager, responseId, id);
        const [record] = await manager.query<unknown[]>(
          "INSERT INTO evidence (response_id, type, s3_key, file_name, mime_type, size_bytes) VALUES ($1, 'file', $2, $3, $4, $5) RETURNING id",
          [target, key, string(file.originalname), file.mimetype, file.size],
        );
        await this.assessments.recalculate(manager, id);
        return record;
      });
    } catch (error) {
      await this.storage.remove(key).catch(() => undefined);
      throw error;
    }
  }

  @Get(':evidenceId/file')
  async download(
    @Param('id') id: string,
    @Param('responseId') responseId: string,
    @Param('evidenceId') evidenceId: string,
    @Headers('authorization') authorization?: string,
  ) {
    const { actor } = await this.sessions.authenticate(authorization);
    const evidence = await this.database.transaction(async (manager) => {
      await this.assessments.authorized(manager, actor, uuid(id));
      const target = await this.response(manager, responseId, id);
      const [record] = await manager.query<
        Array<{ s3_key: string; file_name: string }>
      >(
        "SELECT s3_key, file_name FROM evidence WHERE id = $1 AND response_id = $2 AND type = 'file' AND deleted_at IS NULL",
        [uuid(evidenceId), target],
      );
      if (!record) throw new AssessmentError(404, 'Evidencia no disponible');
      return record;
    }, true);
    const filename = evidence.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
    return new StreamableFile(await this.storage.get(evidence.s3_key), {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${filename}"`,
    });
  }
}

@Module({
  imports: [IdentityModule, AssessmentModule],
  controllers: [EvidenceController],
  providers: [{ provide: STORAGE, useFactory: createEvidenceStorage }],
})
export class EvidenceModule {}
