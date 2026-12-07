import {
  ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  Controller,
  ExceptionFilter,
  Get,
  Headers,
  HttpCode,
  Inject,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import type { Response } from 'express';
import { requireRole, Sessions } from '../../identity/application/sessions';
import { IdentityModule } from '../../identity/presentation/identity.module';
import { choice, object, string, uuid } from '../../shared/presentation/input';
import {
  ASSESSMENT_STORE,
  AssessmentError,
  type AssessmentStore,
} from '../application/assessments';
import { PostgresAssessments } from '../infrastructure/postgres-assessments';

const values = ['C', 'P', 'NC', 'NA'] as const;
const filters = [...values, 'pending', 'gap'] as const;
const optionalText = (value: unknown) =>
  value === undefined || value === null || value === ''
    ? null
    : string(value, 4000);

@Catch(AssessmentError)
class AssessmentFilter implements ExceptionFilter<AssessmentError> {
  catch(error: AssessmentError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(error.status)
      .json({ message: error.message });
  }
}

@Controller('api')
class AssessmentController {
  constructor(
    private readonly sessions: Sessions,
    @Inject(ASSESSMENT_STORE) private readonly assessments: AssessmentStore,
  ) {}

  private async evaluator(authorization?: string) {
    const { actor } = await this.sessions.authenticate(authorization);
    requireRole(actor, 'evaluator');
    return actor;
  }

  @Get('subjects')
  async subjects(@Headers('authorization') authorization?: string) {
    await this.evaluator(authorization);
    return this.assessments.subjects();
  }

  @Post('subjects')
  async createSubject(
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    await this.evaluator(authorization);
    const body = object(raw);
    const teamSize = body.teamSize;
    if (
      typeof teamSize !== 'number' ||
      !Number.isInteger(teamSize) ||
      teamSize < 1 ||
      teamSize > 99999
    ) {
      throw new BadRequestException('Tamaño de equipo inválido');
    }
    return this.assessments.createSubject({
      type: choice(body.type, ['organization', 'project']),
      name: string(body.name),
      teamSize,
      targetProfile: string(body.targetProfile),
    });
  }

  @Get('subjects/:id/dashboard')
  async dashboard(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.assessments.dashboard(
      await this.evaluator(authorization),
      uuid(id),
    );
  }

  @Get('subjects/:id/assessments')
  async history(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return this.assessments.history(
      await this.evaluator(authorization),
      uuid(id),
    );
  }

  @Post('subjects/:id/assessments')
  async open(
    @Param('id') id: string,
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    return this.assessments.open(
      await this.evaluator(authorization),
      uuid(id),
      uuid(object(raw).standardId),
    );
  }

  @Get('assessments/:id')
  async detail(
    @Param('id') id: string,
    @Query('processId') process?: string,
    @Query('value') value?: string,
    @Query('offset') offset?: string,
    @Headers('authorization') authorization?: string,
  ) {
    const actor = await this.evaluator(authorization);
    if (offset !== undefined && !/^\d{1,6}$/.test(offset))
      throw new BadRequestException('Página inválida');
    return this.assessments.detail(actor, uuid(id), {
      processId: process ? uuid(process) : undefined,
      value: value ? choice(value, filters) : undefined,
      offset: Number(offset ?? 0),
    });
  }

  @Patch('assessments/:id/responses/:responseId')
  async answer(
    @Param('id') id: string,
    @Param('responseId') responseId: string,
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    const actor = await this.evaluator(authorization);
    const body = object(raw);
    return this.assessments.answer(actor, uuid(id), uuid(responseId), {
      value: body.value === null ? null : choice(body.value, values),
      notes: optionalText(body.notes),
      assigneeId: body.assigneeId ? uuid(body.assigneeId) : null,
      improvementAction: optionalText(body.improvementAction),
    });
  }

  @Post('assessments/:id/close')
  @HttpCode(204)
  async close(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    await this.assessments.close(await this.evaluator(authorization), uuid(id));
  }
}

@Module({
  imports: [IdentityModule],
  controllers: [AssessmentController],
  providers: [
    PostgresAssessments,
    { provide: ASSESSMENT_STORE, useExisting: PostgresAssessments },
    { provide: APP_FILTER, useClass: AssessmentFilter },
  ],
  exports: [PostgresAssessments],
})
export class AssessmentModule {}
