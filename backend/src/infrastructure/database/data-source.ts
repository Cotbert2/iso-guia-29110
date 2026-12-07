import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { types } from 'pg';
import { DataSource, MigrationInterface, QueryRunner } from 'typeorm';

// Application timestamp columns store UTC even though PostgreSQL omits an offset.
types.setTypeParser(
  types.builtins.TIMESTAMP,
  (value) => new Date(value.replace(' ', 'T') + 'Z'),
);

class InitialSchema1796515200000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const sql = await readFile(
      resolve(__dirname, '../../../db/001_initial.sql'),
      'utf8',
    );
    await runner.query(sql);
  }

  async down(): Promise<void> {
    throw new Error('Restore a backup to reverse the initial schema.');
  }
}

export function createDataSource(url: string): DataSource {
  return new DataSource({
    type: 'postgres',
    url,
    synchronize: false,
    migrations: [InitialSchema1796515200000],
  });
}

export async function migrateDatabase(url: string): Promise<string[]> {
  const dataSource = await createDataSource(url).initialize();
  try {
    return (await dataSource.runMigrations({ transaction: 'all' })).map(
      ({ name }) => name,
    );
  } finally {
    await dataSource.destroy();
  }
}
