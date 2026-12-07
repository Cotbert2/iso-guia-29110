import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('initial PostgreSQL migration', () => {
  it('declares the thirteen documented tables with audit columns and a touch trigger', () => {
    const sql = readFileSync(
      resolve(process.cwd(), 'db/001_initial.sql'),
      'utf8',
    );
    const tables = [...sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)];
    expect(tables.map(([, name]) => name)).toEqual([
      'standard_families',
      'standards',
      'standard_links',
      'sections',
      'items',
      'users',
      'sessions',
      'assessment_subjects',
      'assessments',
      'responses',
      'evidence',
      'reports',
      'report_deliveries',
    ]);
    for (const [, name, definition] of tables) {
      expect(definition).toMatch(/created_at timestamp NOT NULL/);
      expect(definition).toMatch(/updated_at timestamp NOT NULL/);
      expect(definition).toMatch(/deleted_at timestamp/);
      expect(sql).toContain(`BEFORE UPDATE ON ${name}`);
    }
  });
});
