-- Add lifecycle fields to items table for selling, lending, and disposal workflows

-- Selling/listing tracking
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_platform" varchar(100);
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_price" numeric(10, 2);
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listing_url" text;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "listed_at" timestamp;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "sold_price" numeric(10, 2);
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "sold_at" timestamp;

-- Disposal tracking
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposed_at" timestamp;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposal_method" varchar(50);
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "disposal_notes" text;
