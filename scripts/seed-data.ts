#!/usr/bin/env tsx

/**
 * Seed Database with Clean Data
 *
 * Imports cleaned/curated data from data/ folder into the database.
 * Run with: npm run db:seed
 *
 * Data files:
 *   - data/properties.csv - Properties (homes, storage units)
 *   - data/containers.csv - Containers (boxes)
 *   - data/items.csv - Items with property/container references
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as fs from 'fs';
import * as path from 'path';
import { eq } from 'drizzle-orm';
import * as schema from '../src/db/schema';
import { locations, containers, items, ItemState } from '../src/db/schema';

// Target user ID - update this to match your user
const USER_ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

// Simple CSV parser
function parseCsv<T extends Record<string, string>>(content: string): T[] {
  const lines = content.split('\n');
  const headers = parseCsvLine(lines[0]);
  const rows: T[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = parseCsvLine(line);
    const row: Record<string, string> = {};

    headers.forEach((header, idx) => {
      row[header] = values[idx] || '';
    });

    rows.push(row as T);
  }

  return rows;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current.trim());

  return fields;
}

async function seedData() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  const client = postgres(process.env.DATABASE_URL);
  const db = drizzle(client, { schema });

  const dataDir = path.join(process.cwd(), 'data');

  // Check for existing data
  const existingItems = await db.select().from(items).where(eq(items.userId, USER_ID)).limit(1);
  if (existingItems.length > 0) {
    console.log('Data already exists for this user. Use --force to overwrite.');
    const forceFlag = process.argv.includes('--force');
    if (!forceFlag) {
      await client.end();
      return;
    }
    console.log('--force flag detected. Clearing existing data...');
    await db.delete(items).where(eq(items.userId, USER_ID));
    await db.delete(containers).where(eq(containers.userId, USER_ID));
    await db.delete(locations).where(eq(locations.userId, USER_ID));
  }

  // 1. Import locations
  console.log('\n1. Importing locations...');
  const locationsCsv = fs.readFileSync(path.join(dataDir, 'locations.csv'), 'utf-8');
  const locationRows = parseCsv<{ name: string; type: string; address: string; notes: string }>(
    locationsCsv
  );

  const locationMap: Record<string, string> = {};
  for (const row of locationRows) {
    const [inserted] = await db
      .insert(locations)
      .values({
        userId: USER_ID,
        name: row.name,
        type: row.type,
        address: row.address || undefined,
        notes: row.notes || undefined,
      })
      .returning();

    locationMap[row.name] = inserted.id;
    console.log(`   + ${row.name} (${row.type})`);
  }

  // 2. Import containers
  console.log('\n2. Importing containers...');
  const containersCsv = fs.readFileSync(path.join(dataDir, 'containers.csv'), 'utf-8');
  const containerRows = parseCsv<{ name: string; type: string; location: string }>(containersCsv);

  const containerMap: Record<string, string> = {};
  for (const row of containerRows) {
    const locationId = row.location ? locationMap[row.location] : undefined;

    const [inserted] = await db
      .insert(containers)
      .values({
        userId: USER_ID,
        name: row.name,
        type: row.type || 'box',
        currentLocationId: locationId,
        isPacked: true,
      })
      .returning();

    containerMap[row.name] = inserted.id;
    console.log(`   + ${row.name}`);
  }

  // 3. Import items
  console.log('\n3. Importing items...');
  const itemsCsv = fs.readFileSync(path.join(dataDir, 'items.csv'), 'utf-8');
  const itemRows = parseCsv<{
    name: string;
    category: string;
    sub_category: string;
    state: string;
    value: string;
    quantity: string;
    notes: string;
    destination: string;
    location: string;
    container: string;
  }>(itemsCsv);

  let count = 0;
  for (const row of itemRows) {
    if (!row.name) continue;

    const locationId = row.location ? locationMap[row.location] : undefined;
    const containerId = row.container ? containerMap[row.container] : undefined;
    const value = row.value ? parseFloat(row.value) : undefined;
    const quantity = parseInt(row.quantity) || 1;

    await db.insert(items).values({
      userId: USER_ID,
      name: row.name,
      category: row.category || undefined,
      subCategory: row.sub_category || undefined,
      currentLocationId: locationId,
      currentContainerId: containerId,
      state: (row.state as ItemState) || 'ACTIVE',
      quantity: quantity.toString(),
      value: value?.toString(),
      notes: row.notes || undefined,
      destination: row.destination || undefined,
    });

    count++;
    if (count % 50 === 0) {
      console.log(`   ${count} items...`);
    }
  }

  // Summary
  console.log('\n========================================');
  console.log('Seed complete!');
  console.log(`   Locations: ${Object.keys(locationMap).length}`);
  console.log(`   Containers: ${Object.keys(containerMap).length}`);
  console.log(`   Items: ${count}`);
  console.log('========================================\n');

  await client.end();
}

seedData().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
