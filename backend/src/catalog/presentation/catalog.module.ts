import {
  Controller,
  Get,
  Headers,
  Module,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { Sessions } from '../../identity/application/sessions';
import { IdentityModule } from '../../identity/presentation/identity.module';
import { uuid } from '../../shared/presentation/input';
import { CatalogAdminController } from './catalog-admin.controller';
import { Catalog } from '../application/catalog';
import { PostgresCatalog } from '../infrastructure/postgres-catalog';

@Controller('api/catalog')
class CatalogController {
  constructor(
    private readonly catalog: Catalog,
    private readonly sessions: Sessions,
  ) {}

  @Get()
  async browse(@Headers('authorization') authorization?: string) {
    await this.sessions.authenticate(authorization);
    return this.catalog.browse();
  }

  @Get(':id')
  async standard(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    await this.sessions.authenticate(authorization);
    const standard = await this.catalog.standard(uuid(id));
    if (!standard) throw new NotFoundException();
    return standard;
  }

  @Get(':id/checklist')
  async checklist(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    await this.standard(id, authorization);
    return this.catalog.checklist(id);
  }
}

@Module({
  imports: [IdentityModule],
  controllers: [CatalogController, CatalogAdminController],
  providers: [
    PostgresCatalog,
    {
      provide: Catalog,
      inject: [PostgresCatalog],
      useFactory: (store: PostgresCatalog) => new Catalog(store),
    },
  ],
})
export class CatalogModule {}
