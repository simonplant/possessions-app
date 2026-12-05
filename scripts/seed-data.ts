#!/usr/bin/env tsx

/**
 * Seeds a user's inventory from data/locations.csv, data/containers.csv and data/items.csv
 * through src/domain, so every row lands with its change history.
 * Run with: npm run db:seed [-- --user <userId>]
 *
 * Containers sit in an area; a container's location gets an area named "Storage" to hold them.
 * Item states outside the domain's set become ACTIVE.
 */

import * as fs from 'fs';
import * as path from 'path';
import { addItems, createPlace } from '../src/domain';
import { ITEM_STATES } from '../src/domain/items';
import type { Actor, ItemState, NewItem } from '../src/domain/types';

const userArg = process.argv.indexOf('--user');
const USER_ID = userArg > 0 ? process.argv[userArg + 1] : 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const actor: Actor = { userId: USER_ID, actorType: 'user', principalId: 'seed', clientName: 'seed-data' };

function parseCsv(content: string): Record<string, string>[] {
  const [head, ...lines] = content.split('\n');
  const headers = parseCsvLine(head);
  return lines
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const values = parseCsvLine(line);
      return Object.fromEntries(headers.map((h, i) => [h, values[i] || '']));
    });
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') inQuotes = !inQuotes;
    else if (char === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else current += char;
  }
  fields.push(current.trim());
  return fields;
}

const read = (name: string) =>
  parseCsv(fs.readFileSync(path.join(process.cwd(), 'data', name), 'utf-8'));

async function seedData() {
  const locationIds: Record<string, string> = {};
  for (const row of read('locations.csv')) {
    const { place } = await createPlace(actor, {
      kind: 'location',
      name: row.name,
      details: row.address ? { address: row.address } : undefined,
    });
    locationIds[row.name] = place.id;
  }

  const storageAreaIds: Record<string, string> = {};
  const containerIds: Record<string, string> = {};
  for (const row of read('containers.csv')) {
    const locationId = locationIds[row.location];
    if (!locationId) throw new Error(`container ${row.name}: unknown location "${row.location}"`);
    storageAreaIds[locationId] ??= (
      await createPlace(actor, { kind: 'area', name: 'Storage', parentId: locationId })
    ).place.id;
    const { place } = await createPlace(actor, {
      kind: 'container',
      name: row.name,
      parentId: storageAreaIds[locationId],
    });
    containerIds[row.name] = place.id;
  }

  const entries: NewItem[] = read('items.csv')
    .filter((row) => row.name)
    .map((row) => ({
      name: row.name,
      category: row.category || undefined,
      quantity: parseInt(row.quantity) || 1,
      value: row.value ? parseFloat(row.value) : undefined,
      notes: row.notes || undefined,
      state: (ITEM_STATES as readonly string[]).includes(row.state)
        ? (row.state as ItemState)
        : 'ACTIVE',
      placeId: containerIds[row.container] ?? locationIds[row.location],
    }));
  for (let i = 0; i < entries.length; i += 50) {
    await addItems(actor, entries.slice(i, i + 50));
  }

  console.log(
    `Seeded ${Object.keys(locationIds).length} locations, ${Object.keys(containerIds).length} containers, ${entries.length} items`
  );
  process.exit(0);
}

seedData().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
