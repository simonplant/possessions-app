import { pgTable, text, timestamp, pgEnum, boolean, integer } from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * API Key Schema
 * INT-001: REST API - External access to inventory
 *
 * Stores API keys for external API access with:
 * - Secure hashed key storage
 * - Scope-based permissions (read, write)
 * - Rate limiting tracking
 * - Expiration support
 */

export const apiKeyScopeEnum = pgEnum('api_key_scope', ['read', 'write', 'read_write']);

export const apiKeys = pgTable('api_keys', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),

  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),

  // The key prefix (first 8 chars) for identification in logs
  keyPrefix: text('key_prefix').notNull(),

  // SHA-256 hash of the full key (never store raw key)
  keyHash: text('key_hash').notNull().unique(),

  // Human-readable name for the key
  name: text('name').notNull(),

  // Permissions
  scope: apiKeyScopeEnum('scope').notNull().default('read'),

  // Rate limiting
  rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(60),
  rateLimitPerHour: integer('rate_limit_per_hour').notNull().default(1000),

  // Status
  isActive: boolean('is_active').notNull().default(true),

  // Expiration (null = never expires)
  expiresAt: timestamp('expires_at', { mode: 'date' }),

  // Usage tracking
  lastUsedAt: timestamp('last_used_at', { mode: 'date' }),
  totalRequests: integer('total_requests').notNull().default(0),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Type exports for TypeScript
export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;
export type ApiKeyScope = 'read' | 'write' | 'read_write';
