import postgres from 'postgres';
import { assertTestDatabase, TEST_DATABASE_URL } from './test-db';

/** Direct SQL on the guarded `_test` database, for state no route can reach (an expired key). */
export async function withTestSql<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  assertTestDatabase(TEST_DATABASE_URL);
  const sql = postgres(TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}
