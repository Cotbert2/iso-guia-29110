import {
  Global,
  Injectable,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { QueryErrorFilter } from './query-error.filter';
import type { EntityManager } from 'typeorm';
import { createDataSource } from './data-source';

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly connection = process.env.DATABASE_URL
    ? createDataSource(process.env.DATABASE_URL)
    : undefined;
  private initializing?: Promise<void>;

  private async manager(): Promise<EntityManager> {
    const source = this.connection;
    if (!source) throw new Error('DATABASE_URL is required.');
    if (!this.initializing) {
      this.initializing = source
        .initialize()
        .then(() => undefined)
        .catch((error: unknown) => {
          this.initializing = undefined;
          throw error;
        });
    }
    await this.initializing;
    return source.manager;
  }

  async query<T>(sql: string, parameters: unknown[] = []): Promise<T[]> {
    return (await this.manager()).query<T[]>(sql, parameters);
  }

  async transaction<T>(
    work: (manager: EntityManager) => Promise<T>,
    consistent = false,
  ): Promise<T> {
    return (await this.manager()).transaction(
      consistent ? 'REPEATABLE READ' : 'READ COMMITTED',
      work,
    );
  }

  async onApplicationShutdown() {
    if (this.connection?.isInitialized) await this.connection.destroy();
  }
}

@Global()
@Module({
  providers: [Database, { provide: APP_FILTER, useClass: QueryErrorFilter }],
  exports: [Database],
})
export class DatabaseModule {}
