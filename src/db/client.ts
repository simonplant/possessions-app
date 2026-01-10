import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

function createDb() {
  // During build time (SKIP_ENV_VALIDATION=true), allow missing DATABASE_URL
  // The db won't be used during static page collection
  if (!process.env.DATABASE_URL) {
    if (process.env.SKIP_ENV_VALIDATION) {
      // Return a mock db for build time - it won't actually be called
      const mockClient = postgres('postgres://build:build@localhost:5432/build');
      return drizzle(mockClient, { schema });
    }
    throw new Error('DATABASE_URL environment variable is not set');
  }
  const client = postgres(process.env.DATABASE_URL);
  return drizzle(client, { schema });
}

export const db = createDb();

export type Database = typeof db;
