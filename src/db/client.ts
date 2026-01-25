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

// Connection pool configuration
// Cloud Run: max 10 instances, db-f1-micro: ~25 connections
// Each instance gets max 3 connections = 30 total (with headroom)
const POOL_CONFIG = {
  // Maximum connections per instance
  // Keep low for serverless - PgBouncer handles the rest
  max: parseInt(process.env.DB_POOL_MAX || '3', 10),

  // Close idle connections after 20 seconds
  // Cloud Run instances can scale to zero, so release quickly
  idle_timeout: parseInt(process.env.DB_IDLE_TIMEOUT || '20', 10),

  // Connection timeout in seconds
  connect_timeout: parseInt(process.env.DB_CONNECT_TIMEOUT || '10', 10),

  // Prepare statements for better performance
  // Safe with PgBouncer in transaction mode
  prepare: false,
};

function createDb() {
  const dbUrl = process.env.DATABASE_URL;

  // During build time, allow missing/invalid DATABASE_URL
  // Next.js collects page data but won't actually call the db
  if (!isValidDatabaseUrl(dbUrl)) {
    // Return a mock db for build time - it won't actually be called
    const mockClient = postgres('postgres://build:build@localhost:5432/build');
    return drizzle(mockClient, { schema });
  }

  const client = postgres(dbUrl, POOL_CONFIG);
  return drizzle(client, { schema });
}

export const db = createDb();

export type Database = typeof db;
