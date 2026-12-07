import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service';
import { Database } from './infrastructure/database/database.module';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly database: Database,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('api/health')
  async health() {
    try {
      await this.database.query('SELECT 1 AS ready');
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Base de datos no disponible.');
    }
  }
}
