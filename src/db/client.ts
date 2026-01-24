import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

function isValidDatabaseUrl(url: string | undefined): url is string {
  if (!url) return false;
  // Reject placeholder values
  if (url === 'CHANGE_ME' || url.startsWith('${')) return false;
  // Must be a valid postgres URL
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

function createDb() {
  const dbUrl = process.env.DATABASE_URL;

  // During build time, allow missing/invalid DATABASE_URL
  // Next.js collects page data but won't actually call the db
  if (!isValidDatabaseUrl(dbUrl)) {
    // Return a mock db for build time - it won't actually be called
    const mockClient = postgres('postgres://build:build@localhost:5432/build');
    return drizzle(mockClient, { schema });
  }

  const client = postgres(dbUrl);
  return drizzle(client, { schema });
}

export const db = createDb();

export type Database = typeof db;
