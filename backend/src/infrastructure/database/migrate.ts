import { migrateDatabase } from './data-source';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required.');

migrateDatabase(url).then(
  (names) =>
    console.log(names.length ? names.join('\n') : 'Database is up to date.'),
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  },
);
