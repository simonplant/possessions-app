/**
 * Test Database Utilities
 *
 * Helpers for setting up and tearing down test database
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import type { Database } from '@/db/client';

let testDb: Database | null = null;
let testClient: ReturnType<typeof postgres> | null = null;

/**
 * Get or create test database connection
 */
export function getTestDb(): Database {
  if (!testDb) {
    const connectionString = process.env.DATABASE_URL!;
    testClient = postgres(connectionString, { max: 1 });
    testDb = drizzle(testClient, { schema }) as Database;
  }
  return testDb;
}

/**
 * Clean all tables in the test database
 */
export async function cleanDatabase() {
  const db = getTestDb();

  // Delete in reverse order of dependencies
  await db.delete(schema.itemHistory);
  await db.delete(schema.items);
  await db.delete(schema.movingTasks);
  await db.delete(schema.movingProjects);
  await db.delete(schema.containers);
  await db.delete(schema.locations);
  await db.delete(schema.properties);
  await db.delete(schema.users);
}

/**
 * Close test database connection
 */
export async function closeTestDb() {
  if (testClient) {
    await testClient.end();
    testClient = null;
    testDb = null;
  }
}

/**
 * Create a test user with unique ID
 */
export async function createTestUser(overrides?: Partial<typeof schema.users.$inferInsert>) {
  const db = getTestDb();
  const uniqueId = `test-user-${Date.now()}-${Math.random().toString(36).substring(7)}`;
  const [user] = await db
    .insert(schema.users)
    .values({
      id: uniqueId,
      email: `test-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`,
      name: 'Test User',
      password: 'hashed-password',
      ...overrides,
    })
    .returning();
  return user;
}

/**
 * Create a test property
 */
export async function createTestProperty(
  userId: string,
  overrides?: Partial<typeof schema.properties.$inferInsert>
) {
  const db = getTestDb();
  const [property] = await db
    .insert(schema.properties)
    .values({
      userId,
      name: 'Test Property',
      type: 'home',
      ...overrides,
    })
    .returning();
  return property;
}

/**
 * Create a test location
 */
export async function createTestLocation(
  propertyId: string,
  overrides?: Partial<typeof schema.locations.$inferInsert>
) {
  const db = getTestDb();
  const [location] = await db
    .insert(schema.locations)
    .values({
      propertyId,
      name: 'Test Location',
      type: 'room',
      ...overrides,
    })
    .returning();
  return location;
}

/**
 * Create a test container
 */
export async function createTestContainer(
  userId: string,
  propertyId: string,
  overrides?: Partial<typeof schema.containers.$inferInsert>
) {
  const db = getTestDb();
  const [container] = await db
    .insert(schema.containers)
    .values({
      userId,
      currentPropertyId: propertyId,
      name: 'Test Container',
      type: 'box',
      ...overrides,
    })
    .returning();
  return container;
}

/**
 * Create a test item
 */
export async function createTestItem(
  userId: string,
  overrides?: Partial<typeof schema.items.$inferInsert>
) {
  const db = getTestDb();
  const [item] = await db
    .insert(schema.items)
    .values({
      userId,
      name: 'Test Item',
      state: 'ACTIVE',
      ...overrides,
    })
    .returning();
  return item;
}
