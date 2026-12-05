import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * OAuth authorization server (R11, R12). Possessions is the issuer for one protected resource, the MCP
 * endpoint. Every client is public: DCR (`dcr_` IDs) or a Client ID Metadata Document (its https URL,
 * cached here until `metadata_expires_at`). Codes, tokens, handles and csrf values are stored only as
 * SHA-256 hex (R23).
 */

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const oauthClients = pgTable(
  'oauth_clients',
  {
    clientId: text('client_id').primaryKey(),
    kind: text('kind', { enum: ['dcr', 'cimd'] }).notNull(),
    name: text('name').notNull(),
    redirectUris: text('redirect_uris').array().notNull(),
    metadataExpiresAt: ts('metadata_expires_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [check('oauth_clients_kind_check', sql`${t.kind} in ('dcr', 'cimd')`)]
);

export const oauthAuthorizationRequests = pgTable(
  'oauth_authorization_requests',
  {
    handleHash: text('handle_hash').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    redirectUri: text('redirect_uri').notNull(),
    state: text('state'),
    codeChallenge: text('code_challenge').notNull(),
    scopes: text('scopes').array().notNull(),
    resource: text('resource').notNull(),
    csrfHash: text('csrf_hash').notNull(),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('oauth_authorization_requests_client_id_idx').on(t.clientId)]
);

export const OAUTH_REVOKED_REASONS = [
  'user',
  'revoke_endpoint',
  'code_reuse',
  'refresh_reuse',
] as const;
export type OAuthRevokedReason = (typeof OAUTH_REVOKED_REASONS)[number];

export const oauthGrants = pgTable(
  'oauth_grants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: 'cascade' }),
    clientName: text('client_name').notNull(),
    scopes: text('scopes').array().notNull(),
    resource: text('resource').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    revokedAt: ts('revoked_at'),
    revokedReason: text('revoked_reason', { enum: OAUTH_REVOKED_REASONS }),
  },
  (t) => [
    index('oauth_grants_user_id_idx').on(t.userId),
    index('oauth_grants_client_id_idx').on(t.clientId),
    check(
      'oauth_grants_revoked_reason_check',
      sql`${t.revokedReason} in ('user', 'revoke_endpoint', 'code_reuse', 'refresh_reuse')`
    ),
  ]
);

export const oauthCodes = pgTable(
  'oauth_codes',
  {
    codeHash: text('code_hash').primaryKey(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => oauthGrants.id, { onDelete: 'cascade' }),
    redirectUri: text('redirect_uri').notNull(),
    codeChallenge: text('code_challenge').notNull(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
  },
  (t) => [index('oauth_codes_grant_id_idx').on(t.grantId)]
);

export const oauthRefreshTokens = pgTable(
  'oauth_refresh_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => oauthGrants.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    rotatedAt: ts('rotated_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('oauth_refresh_tokens_grant_id_idx').on(t.grantId)]
);

export const oauthAccessTokens = pgTable(
  'oauth_access_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => oauthGrants.id, { onDelete: 'cascade' }),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('oauth_access_tokens_grant_id_idx').on(t.grantId)]
);

export type OAuthClient = typeof oauthClients.$inferSelect;
export type OAuthGrant = typeof oauthGrants.$inferSelect;
