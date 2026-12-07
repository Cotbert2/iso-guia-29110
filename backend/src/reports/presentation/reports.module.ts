import {
  Body,
  Controller,
  Get,
  Headers,
  Module,
  Param,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { AssessmentModule } from '../../assessments/presentation/assessment.module';
import { requireRole, Sessions } from '../../identity/application/sessions';
import { IdentityModule } from '../../identity/presentation/identity.module';
import { choice, object, uuid } from '../../shared/presentation/input';
import { PostgresReports } from '../infrastructure/postgres-reports';
import { renderReport } from '../infrastructure/render-report';
import { BadRequestException } from '@nestjs/common';

@Controller('api/assessments/:id/reports')
class ReportController {
  constructor(
    private readonly sessions: Sessions,
    private readonly reports: PostgresReports,
  ) {}

  private async evaluator(token?: string) {
    const { actor } = await this.sessions.authenticate(token);
    requireRole(actor, 'evaluator');
    return actor;
  }

  @Post('export')
  async export(
    @Param('id') id: string,
    @Body() raw: unknown,
    @Headers('authorization') token?: string,
  ) {
    const actor = await this.evaluator(token);
    const body = object(raw);
    const format = choice(body.format, ['PDF', 'XLSX']);
    const report = await this.reports.create(
      actor,
      uuid(id),
      format,
      uuid(body.requestKey),
    );
    return new StreamableFile(await renderReport(format, report.report_data), {
      type:
        format === 'PDF'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="reporte.${format.toLowerCase()}"`,
    });
  }

  @Post('send')
  async createDelivery(
    @Param('id') id: string,
    @Body() raw: unknown,
    @Headers('authorization') token?: string,
  ) {
    const actor = await this.evaluator(token);
    const body = object(raw);
    if (
      !Array.isArray(body.recipients) ||
      !body.recipients.length ||
      body.recipients.length > 25
    )
      throw new BadRequestException(
        'Selecciona entre uno y veinticinco destinatarios',
      );
    const report = await this.reports.create(
      actor,
      uuid(id),
      choice(body.format, ['PDF', 'XLSX']),
      uuid(body.requestKey),
      body.recipients.map(uuid),
    );
    return {
      reportId: report.id,
      deliveries: await this.reports.deliveries(actor, id, report.id),
    };
  }

  @Post(':reportId/deliveries')
  async dispatch(
    @Param('id') id: string,
    @Param('reportId') reportId: string,
    @Body() raw: unknown,
    @Headers('authorization') token?: string,
  ) {
    return this.reports.send(
      await this.evaluator(token),
      uuid(id),
      uuid(reportId),
      raw != null && object(raw).retry === true,
    );
  }

  @Get(':reportId/deliveries')
  async status(
    @Param('id') id: string,
    @Param('reportId') reportId: string,
    @Headers('authorization') token?: string,
  ) {
    return this.reports.deliveries(
      await this.evaluator(token),
      uuid(id),
      uuid(reportId),
    );
  }
}

@Module({
  imports: [IdentityModule, AssessmentModule],
  controllers: [ReportController],
  providers: [PostgresReports],
})
export class ReportsModule {}
