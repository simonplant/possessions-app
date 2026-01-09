import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function runMigration() {
  const { sql } = await import('drizzle-orm');
  const { db } = await import('../src/db/client');

  console.log('Running migration to add lifecycle fields...');

  // Selling/listing tracking
  await db.execute(
    sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_platform" varchar(100)`
  );
  await db.execute(
    sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_price" numeric(10, 2)`
  );
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_url" text`);
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listed_at" timestamp`);
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "sold_price" numeric(10, 2)`);
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "sold_at" timestamp`);

  // Disposal tracking
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposed_at" timestamp`);
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposal_method" varchar(50)`);
  await db.execute(sql`ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposal_notes" text`);

  console.log('Migration complete!');
  process.exit(0);
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
