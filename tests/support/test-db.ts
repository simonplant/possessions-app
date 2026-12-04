import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://possessions:possessions_dev@127.0.0.1:5432/possessions_test';

/** Refuses any database whose name does not end in `_test`: tests never touch dev or production data. */
export function assertTestDatabase(url: string): string {
  const name = new URL(url).pathname.replace(/^\//, '');
  if (!/_test$/.test(name)) {
    throw new Error(
      `Refusing to run tests against database "${name}": its name must end in _test.`
    );
  }
  return name;
}

/** Creates the test database if missing, wipes it, and applies every migration. */
export async function resetTestDatabase(url = TEST_DATABASE_URL): Promise<void> {
  const name = assertTestDatabase(url);
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const adminSql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const exists = await adminSql`select 1 from pg_database where datname = ${name}`;
    if (exists.length === 0) await adminSql.unsafe(`create database "${name}"`);
  } finally {
    await adminSql.end();
  }

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(
      'drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;'
    );
    await migrate(drizzle(sql), { migrationsFolder: 'src/db/migrations' });
  } finally {
    await sql.end();
  }
}
