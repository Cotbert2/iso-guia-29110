import { Injectable, Module } from '@nestjs/common';
import { createDataSource } from '../database/data-source';
import { AdminSeeder } from './admin.seeder';
import { CatalogSeeder } from './catalog.seeder';

@Injectable()
export class SeedersService {
  constructor(
    private readonly admin: AdminSeeder,
    private readonly catalog: CatalogSeeder,
  ) {}

  async run(environment: NodeJS.ProcessEnv): Promise<void> {
    const url = environment.DATABASE_URL;
    if (!url)
      throw new Error(
        'Define DATABASE_URL antes de ejecutar la carga inicial.',
      );

    const database = await createDataSource(url).initialize();
    try {
      await database.transaction(async (manager) => {
        await this.admin.seed(manager, {
          email: environment.ISO_ADMIN_EMAIL ?? 'admin@example.test',
          name: environment.ISO_ADMIN_NAME ?? 'Administración',
          password: environment.ISO_ADMIN_PASSWORD ?? '',
        });
        if (environment.ISO_SEED_DEMO === 'true')
          await this.catalog.seed(manager);
      });
    } finally {
      await database.destroy();
    }
  }
}

@Module({
  providers: [AdminSeeder, CatalogSeeder, SeedersService],
  exports: [SeedersService],
})
export class SeedersModule {}
