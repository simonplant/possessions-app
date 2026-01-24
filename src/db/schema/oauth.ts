import {
  pgTable,
  text,
  timestamp,
  pgEnum,
  boolean,
  integer,
  uuid,
  index,
  unique,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * OAuth 2.0 Authorization Server Schema
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * Implements OAuth 2.0 authorization code flow with:
 * - Client registration and management
 * - Authorization codes with PKCE support
 * - Access tokens with scopes
 * - Refresh tokens for token renewal
 * - Consent records for user approvals
 * - Audit logging for security
 */

// OAuth scopes for third-party access
export const oauthScopeEnum = pgEnum('oauth_scope', [
  'inventory:read', // Read-only access to inventory
  'inventory:write', // Full access to inventory
]);

// OAuth grant types
export const oauthGrantTypeEnum = pgEnum('oauth_grant_type', [
  'authorization_code', // Standard authorization code flow
  'refresh_token', // Token refresh
]);

/**
 * OAuth Clients Table
 *
 * Registered third-party applications that can request access
 */
export const oauthClients = pgTable(
  'oauth_clients',
  {
    id: text('id')
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    // Client identity (format: app_<random>)
    clientId: text('client_id').notNull().unique(),

    // SHA-256 hash of client secret (null for public clients)
    clientSecretHash: text('client_secret_hash'),

    // First 8 chars for identification in logs
    clientSecretPrefix: text('client_secret_prefix'),

    // Human-readable name
    name: text('name').notNull(),

    // Description for consent screen
    description: text('description'),

    // Owner of this client
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Allowed redirect URIs (JSON array)
    redirectUris: text('redirect_uris').notNull(), // JSON array

    // Allowed scopes (comma-separated)
    allowedScopes: text('allowed_scopes').notNull(),

    // Client type (public = no secret required, e.g. mobile apps)
    isPublic: boolean('is_public').notNull().default(false),

    // Status
    isActive: boolean('is_active').notNull().default(true),

    // Rate limiting
    rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(60),
    rateLimitPerHour: integer('rate_limit_per_hour').notNull().default(1000),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('oauth_clients_user_idx').on(table.userId),
    clientIdIdx: index('oauth_clients_client_id_idx').on(table.clientId),
  })
);

/**
 * OAuth Authorization Codes Table
 *
 * Short-lived codes exchanged for access tokens
 */
export const oauthAuthorizationCodes = pgTable(
  'oauth_authorization_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // References
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // SHA-256 hash of the authorization code
    codeHash: text('code_hash').notNull().unique(),

    // Approved scopes
    grantedScopes: text('granted_scopes').notNull(),

    // PKCE support (for public clients)
    codeChallenge: text('code_challenge'),
    codeChallengeMethod: text('code_challenge_method'), // 'S256' or 'plain'

    // OAuth state for CSRF protection
    redirectUri: text('redirect_uri').notNull(),

    // Expiration (10 minutes)
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),

    // Usage tracking
    isUsed: boolean('is_used').notNull().default(false),
    usedAt: timestamp('used_at', { mode: 'date' }),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('oauth_auth_codes_client_idx').on(table.clientId),
    userIdx: index('oauth_auth_codes_user_idx').on(table.userId),
    codeHashIdx: index('oauth_auth_codes_code_hash_idx').on(table.codeHash),
    expiresAtIdx: index('oauth_auth_codes_expires_at_idx').on(table.expiresAt),
  })
);

/**
 * OAuth Access Tokens Table
 *
 * Bearer tokens for API access
 */
export const oauthAccessTokens = pgTable(
  'oauth_access_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // References
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // Link to refresh token (for token refresh tracking)
    refreshTokenId: uuid('refresh_token_id'),

    // SHA-256 hash of the token
    tokenHash: text('token_hash').notNull().unique(),

    // First 8 chars for logs
    tokenPrefix: text('token_prefix').notNull(),

    // Granted scopes
    grantedScopes: text('granted_scopes').notNull(),

    // Expiration (1 hour default)
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),

    // Revocation
    isRevoked: boolean('is_revoked').notNull().default(false),
    revokedAt: timestamp('revoked_at', { mode: 'date' }),

    // Usage tracking
    lastUsedAt: timestamp('last_used_at', { mode: 'date' }),
    totalRequests: integer('total_requests').notNull().default(0),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('oauth_access_tokens_client_idx').on(table.clientId),
    userIdx: index('oauth_access_tokens_user_idx').on(table.userId),
    tokenHashIdx: index('oauth_access_tokens_token_hash_idx').on(table.tokenHash),
    expiresAtIdx: index('oauth_access_tokens_expires_at_idx').on(table.expiresAt),
    refreshTokenIdx: index('oauth_access_tokens_refresh_token_idx').on(table.refreshTokenId),
  })
);

/**
 * OAuth Refresh Tokens Table
 *
 * Long-lived tokens for obtaining new access tokens
 */
export const oauthRefreshTokens = pgTable(
  'oauth_refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // References
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),

    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    // SHA-256 hash of the token
    tokenHash: text('token_hash').notNull().unique(),

    // First 8 chars for logs
    tokenPrefix: text('token_prefix').notNull(),

    // Scopes (same as access token)
    grantedScopes: text('granted_scopes').notNull(),

    // Expiration (30 days default)
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),

    // Revocation
    isRevoked: boolean('is_revoked').notNull().default(false),
    revokedAt: timestamp('revoked_at', { mode: 'date' }),
    revokedReason: text('revoked_reason'),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('oauth_refresh_tokens_client_idx').on(table.clientId),
    userIdx: index('oauth_refresh_tokens_user_idx').on(table.userId),
    tokenHashIdx: index('oauth_refresh_tokens_token_hash_idx').on(table.tokenHash),
    expiresAtIdx: index('oauth_refresh_tokens_expires_at_idx').on(table.expiresAt),
  })
);

/**
 * OAuth Consents Table
 *
 * Remembers user consent for client/scope combinations
 */
export const oauthConsents = pgTable(
  'oauth_consents',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // References
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),

    // Scopes user consented to
    grantedScopes: text('granted_scopes').notNull(),

    // Timestamps
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    // Prevent duplicate consents
    uniqueConsent: unique('unique_oauth_consent').on(table.userId, table.clientId),
    userIdx: index('oauth_consents_user_idx').on(table.userId),
    clientIdx: index('oauth_consents_client_idx').on(table.clientId),
  })
);

/**
 * OAuth Grants Log Table
 *
 * Audit log of all OAuth grants for security
 */
export const oauthGrantsLog = pgTable(
  'oauth_grants_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    // References
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    clientId: text('client_id').notNull(),

    // Action: 'authorized', 'token_issued', 'token_refreshed', 'revoked'
    action: text('action').notNull(),

    // Scopes involved
    scopes: text('scopes'),

    // IP address and user agent for security audit
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),

    // Additional metadata (JSON)
    metadata: text('metadata'),

    // Timestamp
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('oauth_grants_log_user_idx').on(table.userId),
    clientIdx: index('oauth_grants_log_client_idx').on(table.clientId),
    actionIdx: index('oauth_grants_log_action_idx').on(table.action),
    createdAtIdx: index('oauth_grants_log_created_at_idx').on(table.createdAt),
    // Composite for user audit queries
    userTimelineIdx: index('oauth_grants_log_user_timeline_idx').on(table.userId, table.createdAt),
  })
);

/**
 * OAuth Scope Constants
 */
export const OAuthScope = {
  INVENTORY_READ: 'inventory:read',
  INVENTORY_WRITE: 'inventory:write',
} as const;

export type OAuthScope = (typeof OAuthScope)[keyof typeof OAuthScope];

/**
 * OAuth Grant Type Constants
 */
export const OAuthGrantType = {
  AUTHORIZATION_CODE: 'authorization_code',
  REFRESH_TOKEN: 'refresh_token',
} as const;

export type OAuthGrantType = (typeof OAuthGrantType)[keyof typeof OAuthGrantType];

/**
 * OAuth Grant Action Constants (for logging)
 */
export const OAuthGrantAction = {
  AUTHORIZED: 'authorized',
  TOKEN_ISSUED: 'token_issued',
  TOKEN_REFRESHED: 'token_refreshed',
  REVOKED: 'revoked',
  CONSENT_GRANTED: 'consent_granted',
  CONSENT_REVOKED: 'consent_revoked',
} as const;

export type OAuthGrantAction = (typeof OAuthGrantAction)[keyof typeof OAuthGrantAction];

/**
 * TypeScript types inferred from Drizzle schema
 */
export type OAuthClient = typeof oauthClients.$inferSelect;
export type NewOAuthClient = typeof oauthClients.$inferInsert;

export type OAuthAuthorizationCode = typeof oauthAuthorizationCodes.$inferSelect;
export type NewOAuthAuthorizationCode = typeof oauthAuthorizationCodes.$inferInsert;

export type OAuthAccessToken = typeof oauthAccessTokens.$inferSelect;
export type NewOAuthAccessToken = typeof oauthAccessTokens.$inferInsert;

export type OAuthRefreshToken = typeof oauthRefreshTokens.$inferSelect;
export type NewOAuthRefreshToken = typeof oauthRefreshTokens.$inferInsert;

export type OAuthConsent = typeof oauthConsents.$inferSelect;
export type NewOAuthConsent = typeof oauthConsents.$inferInsert;

export type OAuthGrantLog = typeof oauthGrantsLog.$inferSelect;
export type NewOAuthGrantLog = typeof oauthGrantsLog.$inferInsert;
