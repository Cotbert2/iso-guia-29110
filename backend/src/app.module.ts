import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AssessmentModule } from './assessments/presentation/assessment.module';
import { CatalogModule } from './catalog/presentation/catalog.module';
import { EvidenceModule } from './evidence/presentation/evidence.module';
import { ReportsModule } from './reports/presentation/reports.module';
import { DatabaseModule } from './infrastructure/database/database.module';
import { IdentityModule } from './identity/presentation/identity.module';
import { AppService } from './app.service';

@Module({
  imports: [
    DatabaseModule,
    IdentityModule,
    CatalogModule,
    AssessmentModule,
    EvidenceModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
