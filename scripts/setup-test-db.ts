#!/usr/bin/env tsx

/**
 * Setup Test Database
 *
 * Creates test database and applies schema
 */

import postgres from 'postgres';

async function setupTestDatabase() {
  console.log('Setting up test database...');

  // Connect to postgres (default db) to create test database
  const adminConnection = postgres(
    'postgresql://possessions:possessions_dev@localhost:5432/postgres',
    { max: 1 }
  );

  try {
    // Drop and recreate test database
    console.log('Dropping existing test database...');
    await adminConnection.unsafe(`DROP DATABASE IF EXISTS possessions_test`);

    console.log('Creating test database...');
    await adminConnection.unsafe(`CREATE DATABASE possessions_test`);

    await adminConnection.end();

    // Connect to test database and apply schema
    const testConnection = postgres(
      'postgresql://possessions:possessions_dev@localhost:5432/possessions_test',
      { max: 1 }
    );

    console.log('Applying schema to test database...');

    // Create tables manually for test database
    // This is needed because we're not using migrations in test
    await testConnection.unsafe(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" text PRIMARY KEY NOT NULL,
        "name" varchar(255),
        "email" varchar(255) NOT NULL UNIQUE,
        "email_verified" timestamp,
        "image" text,
        "password" text,
        "password_reset_token" text,
        "password_reset_expires" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "properties" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(255) NOT NULL,
        "type" varchar(50) NOT NULL,
        "address" text,
        "notes" text,
        "monthly_cost" numeric(10, 2),
        "cost_start_date" date,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "locations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "property_id" uuid NOT NULL REFERENCES "properties"("id") ON DELETE CASCADE,
        "name" varchar(255) NOT NULL,
        "type" varchar(50),
        "description" text,
        "floor" varchar(50),
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "containers" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "current_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "current_location_id" uuid REFERENCES "locations"("id") ON DELETE SET NULL,
        "name" varchar(255) NOT NULL,
        "type" varchar(50),
        "description" text,
        "label" text,
        "external_id" varchar(100),
        "is_sealed" boolean DEFAULT false NOT NULL,
        "is_packed" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(255) NOT NULL,
        "description" text,
        "category" varchar(100),
        "sub_category" varchar(100),
        "current_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "current_location_id" uuid REFERENCES "locations"("id") ON DELETE SET NULL,
        "current_container_id" uuid REFERENCES "containers"("id") ON DELETE SET NULL,
        "state" varchar(50) NOT NULL DEFAULT 'ACTIVE',
        "quantity" numeric DEFAULT 1,
        "value" numeric(10, 2),
        "dimensions" jsonb,
        "weight" jsonb,
        "images" jsonb DEFAULT '[]',
        "ai_extracted_data" jsonb,
        "purchase_date" date,
        "purchase_price" numeric(10, 2),
        "current_value" numeric(10, 2),
        "loaned_to" text,
        "loaned_date" date,
        "expected_return_date" date,
        "listing_platform" varchar(100),
        "listing_price" numeric(10, 2),
        "listing_url" text,
        "listed_at" timestamp,
        "sold_price" numeric(10, 2),
        "sold_at" timestamp,
        "disposed_at" timestamp,
        "disposal_method" varchar(50),
        "disposal_notes" text,
        "destination" text,
        "notes" text,
        "last_verified_at" timestamp,
        "verification_due_at" timestamp,
        "staleness_score" integer DEFAULT 0,
        "needs_review" boolean DEFAULT false,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "item_history" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "item_id" uuid NOT NULL REFERENCES "items"("id") ON DELETE CASCADE,
        "event_type" varchar(50) NOT NULL,
        "previous_state" varchar(50),
        "new_state" varchar(50),
        "from_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "from_location_id" uuid REFERENCES "locations"("id") ON DELETE SET NULL,
        "from_container_id" uuid REFERENCES "containers"("id") ON DELETE SET NULL,
        "to_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "to_location_id" uuid REFERENCES "locations"("id") ON DELETE SET NULL,
        "to_container_id" uuid REFERENCES "containers"("id") ON DELETE SET NULL,
        "actor_id" text,
        "actor_type" varchar(50) DEFAULT 'user' NOT NULL,
        "evidence_photo_url" text,
        "metadata" jsonb,
        "notes" text,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "moving_projects" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" text NOT NULL,
        "name" varchar(255) NOT NULL,
        "description" text,
        "from_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "to_property_id" uuid REFERENCES "properties"("id") ON DELETE SET NULL,
        "start_date" date,
        "move_date" date,
        "completion_date" date,
        "status" varchar(50) NOT NULL DEFAULT 'planning',
        "is_archived" boolean DEFAULT false NOT NULL,
        "notes" text,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "moving_tasks" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "project_id" uuid NOT NULL REFERENCES "moving_projects"("id") ON DELETE CASCADE,
        "title" varchar(255) NOT NULL,
        "description" text,
        "category" varchar(50),
        "is_completed" boolean DEFAULT false NOT NULL,
        "completed_at" timestamp,
        "completed_by" text,
        "due_date" date,
        "priority" varchar(20) DEFAULT 'medium',
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "valuations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "item_id" uuid NOT NULL REFERENCES "items"("id") ON DELETE CASCADE,
        "value" numeric(10, 2) NOT NULL,
        "valuation_type" varchar(50) NOT NULL,
        "source" varchar(100),
        "confidence" numeric(3, 2),
        "notes" text,
        "evidence_url" text,
        "valued_at" timestamp DEFAULT now() NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "insurance_policies" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(255) NOT NULL,
        "provider" varchar(255),
        "policy_number" varchar(100),
        "coverage_amount" numeric(12, 2),
        "deductible" numeric(10, 2),
        "premium_monthly" numeric(10, 2),
        "start_date" date,
        "renewal_date" date,
        "notes" text,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
      );

      CREATE TABLE IF NOT EXISTS "item_insurance" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "item_id" uuid NOT NULL REFERENCES "items"("id") ON DELETE CASCADE,
        "policy_id" uuid NOT NULL REFERENCES "insurance_policies"("id") ON DELETE CASCADE,
        "covered_value" numeric(10, 2),
        "rider_required" boolean DEFAULT false,
        "notes" text,
        "created_at" timestamp DEFAULT now() NOT NULL
      );
    `);

    console.log('✅ Test database setup complete!');

    await testConnection.end();
  } catch (error) {
    console.error('❌ Error setting up test database:', error);
    process.exit(1);
  }
}

setupTestDatabase();
