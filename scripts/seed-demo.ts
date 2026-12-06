#!/usr/bin/env tsx

/**
 * Creates or resets the demo account (R24): DEMO_EMAIL signs in with DEMO_PASSWORD, credentials only,
 * no 2FA. An existing demo account is deleted with all its data (keys and connections included), then
 * recreated and seeded through src/domain with the web actor: a home and a storage unit, 25 items,
 * generated photos for 14 of them, one loan, one sale and a short history.
 * Run with: npm run db:seed-demo
 */

import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import * as icons from 'lucide-react';

const email = process.env.DEMO_EMAIL?.trim();
const password = process.env.DEMO_PASSWORD;
if (!email || !password) {
  process.stderr.write('DEMO_EMAIL and DEMO_PASSWORD are required\n');
  process.exit(1);
}

type Icon = keyof typeof icons;
type Spec = {
  name: string;
  at: string;
  category: string;
  value: number;
  description?: string;
  quantity?: number;
  /** One generated photo per entry: glyph and two background colours. */
  photos?: Array<[Icon, string, string]>;
};

const PLACES: Array<{
  key: string;
  kind: 'location' | 'area' | 'container';
  name: string;
  parent?: string;
}> = [
  { key: 'home', kind: 'location', name: 'Home' },
  { key: 'garage', kind: 'area', name: 'Garage', parent: 'home' },
  { key: 'living', kind: 'area', name: 'Living room', parent: 'home' },
  { key: 'kitchen', kind: 'area', name: 'Kitchen', parent: 'home' },
  { key: 'office', kind: 'area', name: 'Office', parent: 'home' },
  { key: 'toolChest', kind: 'container', name: 'Tool chest', parent: 'garage' },
  { key: 'campingBin', kind: 'container', name: 'Camping bin', parent: 'garage' },
  { key: 'desk', kind: 'container', name: 'Desk drawer', parent: 'office' },
  { key: 'unit', kind: 'location', name: 'Storage unit' },
  { key: 'bay', kind: 'area', name: 'Bay 14', parent: 'unit' },
  { key: 'holiday', kind: 'container', name: 'Holiday box', parent: 'bay' },
];

const ITEMS: Spec[] = [
  {
    name: 'Cordless drill',
    at: 'garage',
    category: 'Tools',
    value: 149,
    description: '18 V brushless, two batteries and charger.',
    photos: [
      ['Drill', '#1e3a5f', '#2f6690'],
      ['Battery', '#264653', '#2a9d8f'],
      ['Cable', '#3d405b', '#5c6185'],
    ],
  },
  {
    name: 'Mountain bike',
    at: 'garage',
    category: 'Sports',
    value: 820,
    description: 'Hardtail, 29 in wheels, size M.',
    photos: [['Bike', '#14532d', '#2d6a4f']],
  },
  {
    name: 'Snowboard',
    at: 'garage',
    category: 'Sports',
    value: 380,
    description: '156 cm with bindings.',
    photos: [['Snowflake', '#1e40af', '#3b82f6']],
  },
  {
    name: 'Shovel',
    at: 'garage',
    category: 'Garden',
    value: 35,
    photos: [['Shovel', '#78350f', '#a16207']],
  },
  {
    name: 'Car roof box',
    at: 'garage',
    category: 'Auto',
    value: 410,
    description: '420 L, keys in the desk drawer.',
    photos: [['Car', '#334155', '#64748b']],
  },
  { name: 'Hammer', at: 'toolChest', category: 'Tools', value: 25 },
  {
    name: 'Socket wrench set',
    at: 'toolChest',
    category: 'Tools',
    value: 89,
    photos: [['Wrench', '#7f1d1d', '#b91c1c']],
  },
  { name: 'Paint brushes', at: 'toolChest', category: 'Tools', value: 18, quantity: 6 },
  {
    name: 'Camping tent',
    at: 'campingBin',
    category: 'Outdoor',
    value: 260,
    description: 'Three-person, freestanding.',
    photos: [['Tent', '#365314', '#4d7c0f']],
  },
  {
    name: 'Camping stove',
    at: 'campingBin',
    category: 'Outdoor',
    value: 65,
    photos: [['Flame', '#9a3412', '#ea580c']],
  },
  { name: 'Camping lantern', at: 'campingBin', category: 'Outdoor', value: 30 },
  {
    name: 'Hiking backpack',
    at: 'campingBin',
    category: 'Outdoor',
    value: 140,
    description: '45 L with rain cover.',
  },
  {
    name: 'Acoustic guitar',
    at: 'living',
    category: 'Music',
    value: 540,
    description: 'Dreadnought, solid spruce top. Spare strings in the case.',
    photos: [['Guitar', '#78350f', '#b45309']],
  },
  {
    name: 'Television',
    at: 'living',
    category: 'Electronics',
    value: 900,
    description: '55 in OLED.',
    photos: [['Tv', '#111827', '#374151']],
  },
  { name: 'Bluetooth speaker', at: 'living', category: 'Electronics', value: 120 },
  { name: 'Floor lamp', at: 'living', category: 'Furniture', value: 75 },
  {
    name: 'Espresso machine',
    at: 'kitchen',
    category: 'Appliances',
    value: 480,
    description: 'Dual boiler. Descale every three months.',
    photos: [['Coffee', '#44403c', '#78716c']],
  },
  { name: 'Stand mixer', at: 'kitchen', category: 'Appliances', value: 330 },
  {
    name: 'Dutch oven',
    at: 'kitchen',
    category: 'Kitchen',
    value: 95,
    photos: [['CookingPot', '#991b1b', '#dc2626']],
  },
  {
    name: 'Laptop',
    at: 'office',
    category: 'Electronics',
    value: 1600,
    description: '14 in, 32 GB.',
    photos: [['Laptop', '#1f2937', '#4b5563']],
  },
  {
    name: 'Mirrorless camera',
    at: 'office',
    category: 'Electronics',
    value: 1100,
    description: 'Body with a 35 mm lens.',
    photos: [['Camera', '#0f172a', '#334155']],
  },
  { name: 'Noise-cancelling headphones', at: 'desk', category: 'Electronics', value: 280 },
  { name: 'Passport wallet', at: 'desk', category: 'Documents', value: 0 },
  { name: 'Ski jacket', at: 'bay', category: 'Clothing', value: 220 },
  { name: 'String lights', at: 'holiday', category: 'Seasonal', value: 40, quantity: 4 },
];

const SOLD = 'Snowboard';
const LOANED = 'Camping tent';

/** A 800×600 JPEG: a Lucide glyph on a diagonal gradient. */
async function photo([icon, from, to]: [Icon, string, string]): Promise<Buffer> {
  const glyph = renderToStaticMarkup(
    createElement(icons[icon] as ComponentType<Record<string, unknown>>, {
      size: 300,
      color: '#fdf8f3',
      strokeWidth: 1.25,
    })
  ).replace('<svg ', '<svg x="250" y="150" ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/>${glyph}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}

async function main(demoEmail: string, demoPassword: string) {
  const { eq } = await import('drizzle-orm');
  const { db } = await import('../src/db/client');
  const { accounts, users } = await import('../src/db/schema');
  const { default: bcrypt } = await import('bcryptjs');
  const { createUser } = await import('../src/lib/auth/utils');
  const { AccountDeletionService } = await import('../src/services/account-deletion');
  const { addItems, attachFile, createPlace, moveItems, setItemState, updateItem } =
    await import('../src/domain');
  const { webActor } = await import('../src/domain/types');
  const { now } = await import('../src/lib/clock');

  const existing = await db.query.users.findFirst({ where: eq(users.email, demoEmail) });
  if (existing) {
    // Only the demo account is ever reset: a password account whose password is DEMO_PASSWORD and that has no
    // Google or Apple sign-in. Any other account with this email is someone's real data.
    const linked = await db.query.accounts.findFirst({ where: eq(accounts.userId, existing.id) });
    const isDemo =
      !!existing.password && !linked && (await bcrypt.compare(demoPassword, existing.password));
    if (!isDemo) {
      console.error(
        `${demoEmail} belongs to an account that is not the demo account; nothing changed`
      );
      process.exit(1);
    }
    const deleted = await new AccountDeletionService(db).deleteAllUserData(existing.id);
    if (!deleted.success) throw new Error(`could not reset the demo account: ${deleted.error}`);
  }
  const user = await createUser(demoEmail, demoPassword, 'Demo');
  const actor = webActor(user.id);

  const placeIds: Record<string, string> = {};
  for (const p of PLACES) {
    const { place } = await createPlace(actor, {
      kind: p.kind,
      name: p.name,
      ...(p.parent ? { parentId: placeIds[p.parent] } : {}),
    });
    placeIds[p.key] = place.id;
  }

  // The bike is entered in the wrong place first, then moved: part of the history.
  const { items } = await addItems(
    actor,
    ITEMS.map((s) => ({
      name: s.name,
      placeId: placeIds[s.name === 'Mountain bike' ? 'bay' : s.at],
      category: s.category,
      value: s.value,
      ...(s.quantity ? { quantity: s.quantity } : {}),
      ...(s.description ? { description: s.description } : {}),
    }))
  );
  const idOf = (name: string) => items.find((i) => i.name === name)?.id as string;

  for (const s of ITEMS) {
    for (const p of s.photos ?? []) {
      await attachFile(actor, idOf(s.name), {
        kind: 'photo',
        bytes: await photo(p),
        mimeType: 'image/jpeg',
        filename: `${s.name.toLowerCase().replace(/\W+/g, '-')}.jpg`,
      });
    }
  }

  await moveItems(actor, [idOf('Mountain bike')], placeIds.garage);
  await updateItem(actor, idOf('Hammer'), { description: 'Claw hammer, 16 oz.' });
  const due = new Date(now().getTime() + 21 * 86_400_000).toISOString().slice(0, 10);
  await setItemState(actor, idOf(LOANED), {
    state: 'LOANED',
    counterparty: 'Sam',
    note: 'For a weekend trip',
    dueDate: due,
  });
  await setItemState(actor, idOf(SOLD), { state: 'SOLD', counterparty: 'Marketplace buyer' });

  const photos = ITEMS.reduce((n, s) => n + (s.photos?.length ?? 0), 0);
  process.stdout.write(
    `demo account ${demoEmail}: ${PLACES.length} places, ${items.length} items, ${photos} photos\n`
  );
}

main(email, password).then(
  () => process.exit(0),
  (e: unknown) => {
    process.stderr.write(`seed-demo failed: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  }
);
