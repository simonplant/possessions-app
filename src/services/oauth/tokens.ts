import { and, asc, eq, exists, gt, isNull, lt, notExists, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  oauthAccessTokens,
  oauthAuthorizationRequests,
  oauthClients,
  oauthCodes,
  oauthGrants,
  oauthRefreshTokens,
  type OAuthGrant,
  type OAuthRevokedReason,
} from '@/db/schema/oauth';
import { now } from '@/lib/clock';
import { secret, sha256hex } from './authorize';
import { OAuthError } from './errors';
import { verifierMatches } from './pkce';
import { matchesResource, mcpResource } from './resource';

export const ACCESS_TTL_S = 3600;
export const REFRESH_TTL_MS = 30 * 86_400_000;

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Db = Database | Tx;

export type TokenResponse = {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
};

/** A token request's result; the transaction commits a reuse revocation before the error is raised. */
export type TokenOutcome =
  | { ok: true; grantId: string; body: TokenResponse }
  | { ok: false; grantId: string | null; error: OAuthError };

const invalidGrant = (grantId: string | null, description: string): TokenOutcome => ({
  ok: false,
  grantId,
  error: new OAuthError('invalid_grant', description),
});

export async function revokeGrant(db: Db, grantId: string, reason: OAuthRevokedReason) {
  await db
    .update(oauthGrants)
    .set({ revokedAt: now(), revokedReason: reason })
    .where(and(eq(oauthGrants.id, grantId), isNull(oauthGrants.revokedAt)));
}

async function issue(tx: Tx, grant: OAuthGrant, at: Date): Promise<TokenResponse> {
  const access = `oat_${secret()}`;
  const refresh = `ort_${secret()}`;
  await tx.insert(oauthAccessTokens).values({
    tokenHash: sha256hex(access),
    grantId: grant.id,
    expiresAt: new Date(at.getTime() + ACCESS_TTL_S * 1000),
    createdAt: at,
  });
  await tx.insert(oauthRefreshTokens).values({
    tokenHash: sha256hex(refresh),
    grantId: grant.id,
    expiresAt: new Date(at.getTime() + REFRESH_TTL_MS),
    createdAt: at,
  });
  return {
    access_token: access,
    token_type: 'Bearer',
    expires_in: ACCESS_TTL_S,
    refresh_token: refresh,
    scope: grant.scopes.join(' '),
  };
}

/** RFC 8707 §2.2: a token request may omit `resource`; one naming another resource is refused. */
function checkResource(resource: string | null) {
  if (resource !== null && !matchesResource(resource)) {
    throw new OAuthError('invalid_target', 'resource must be this server’s MCP endpoint');
  }
}

export type CodeExchange = {
  clientId: string;
  code: string;
  verifier: string;
  redirectUri: string | null;
  resource: string | null;
};

/** `grant_type=authorization_code`: single use; a second use revokes the grant (`code_reuse`). */
export async function exchangeCode(db: Database, x: CodeExchange): Promise<TokenOutcome> {
  checkResource(x.resource);
  return db.transaction(async (tx) => {
    const at = now();
    const [row] = await tx
      .select({ code: oauthCodes, grant: oauthGrants })
      .from(oauthCodes)
      .innerJoin(oauthGrants, eq(oauthGrants.id, oauthCodes.grantId))
      .where(eq(oauthCodes.codeHash, sha256hex(x.code)))
      .for('update', { of: oauthCodes });
    if (!row) return invalidGrant(null, 'the code is unknown');
    const { code, grant } = row;
    if (code.usedAt) {
      await revokeGrant(tx, grant.id, 'code_reuse');
      return invalidGrant(grant.id, 'the code was already used');
    }
    if (
      code.expiresAt <= at ||
      grant.clientId !== x.clientId ||
      (x.redirectUri !== null && x.redirectUri !== code.redirectUri) ||
      !verifierMatches(x.verifier, code.codeChallenge)
    ) {
      return invalidGrant(grant.id, 'the code is expired or does not match this request');
    }
    await tx.update(oauthCodes).set({ usedAt: at }).where(eq(oauthCodes.codeHash, code.codeHash));
    return { ok: true, grantId: grant.id, body: await issue(tx, grant, at) };
  });
}

export type Refresh = { clientId: string; refreshToken: string; resource: string | null };

/** `grant_type=refresh_token`: rotates; presenting a rotated token revokes the grant (`refresh_reuse`). */
export async function refreshTokens(db: Database, r: Refresh): Promise<TokenOutcome> {
  checkResource(r.resource);
  return db.transaction(async (tx) => {
    const at = now();
    const [row] = await tx
      .select({ token: oauthRefreshTokens, grant: oauthGrants })
      .from(oauthRefreshTokens)
      .innerJoin(oauthGrants, eq(oauthGrants.id, oauthRefreshTokens.grantId))
      .where(eq(oauthRefreshTokens.tokenHash, sha256hex(r.refreshToken)))
      .for('update', { of: oauthRefreshTokens });
    if (!row || row.grant.clientId !== r.clientId)
      return invalidGrant(null, 'the refresh token is unknown');
    const { token, grant } = row;
    if (grant.revokedAt) return invalidGrant(grant.id, 'the grant was revoked');
    if (token.rotatedAt) {
      await revokeGrant(tx, grant.id, 'refresh_reuse');
      return invalidGrant(grant.id, 'the refresh token was already used');
    }
    if (token.expiresAt <= at) return invalidGrant(grant.id, 'the refresh token expired');
    await tx
      .update(oauthRefreshTokens)
      .set({ rotatedAt: at })
      .where(eq(oauthRefreshTokens.tokenHash, token.tokenHash));
    return { ok: true, grantId: grant.id, body: await issue(tx, grant, at) };
  });
}

/** The grant a token belongs to, through either table. */
async function grantOfToken(db: Database, token: string) {
  const hash = sha256hex(token);
  const [access] = await db
    .select({ id: oauthGrants.id, clientId: oauthGrants.clientId })
    .from(oauthAccessTokens)
    .innerJoin(oauthGrants, eq(oauthGrants.id, oauthAccessTokens.grantId))
    .where(eq(oauthAccessTokens.tokenHash, hash));
  if (access) return access;
  const [refresh] = await db
    .select({ id: oauthGrants.id, clientId: oauthGrants.clientId })
    .from(oauthRefreshTokens)
    .innerJoin(oauthGrants, eq(oauthGrants.id, oauthRefreshTokens.grantId))
    .where(eq(oauthRefreshTokens.tokenHash, hash));
  return refresh;
}

/**
 * RFC 7009: either token revokes its whole grant. Unknown tokens change nothing; a `client_id` that is
 * not the grant's client is refused.
 */
export async function revokeToken(
  db: Database,
  token: string,
  clientId: string | null
): Promise<void> {
  const grant = await grantOfToken(db, token);
  if (!grant) return;
  if (clientId !== null && clientId !== grant.clientId) {
    throw new OAuthError('invalid_request', 'the token was not issued to this client');
  }
  await revokeGrant(db, grant.id, 'revoke_endpoint');
}

export type AccessGrant = { grantId: string; userId: string; clientName: string; scopes: string[] };

/** A live access token for this resource, or null (R1). */
export async function validateAccessToken(
  db: Database,
  token: string
): Promise<AccessGrant | null> {
  const [row] = await db
    .select({
      grantId: oauthGrants.id,
      userId: oauthGrants.userId,
      clientName: oauthGrants.clientName,
      scopes: oauthGrants.scopes,
      resource: oauthGrants.resource,
    })
    .from(oauthAccessTokens)
    .innerJoin(oauthGrants, eq(oauthGrants.id, oauthAccessTokens.grantId))
    .where(
      and(
        eq(oauthAccessTokens.tokenHash, sha256hex(token)),
        gt(oauthAccessTokens.expiresAt, now()),
        isNull(oauthGrants.revokedAt)
      )
    );
  if (!row || row.resource !== mcpResource()) return null;
  return {
    grantId: row.grantId,
    userId: row.userId,
    clientName: row.clientName,
    scopes: row.scopes,
  };
}

export type GrantOut = {
  id: string;
  clientId: string;
  clientName: string;
  clientKind: 'dcr' | 'cimd';
  scopes: string[];
  createdAt: Date;
  lastUsedAt: Date | null;
};

/** R13 Connections: the user's unrevoked grants that issued tokens. */
export function listGrants(db: Database, userId: string): Promise<GrantOut[]> {
  return db
    .select({
      id: oauthGrants.id,
      clientId: oauthGrants.clientId,
      clientName: oauthGrants.clientName,
      clientKind: oauthClients.kind,
      scopes: oauthGrants.scopes,
      createdAt: oauthGrants.createdAt,
      // An access token is issued per refresh; the newest one is the grant's last use.
      lastUsedAt:
        sql<Date | null>`(select max(${oauthAccessTokens.createdAt}) from ${oauthAccessTokens} where ${oauthAccessTokens.grantId} = ${oauthGrants.id})`.mapWith(
          (v: string | Date | null) => (v === null ? null : new Date(v))
        ),
    })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.clientId, oauthGrants.clientId))
    .where(
      and(
        eq(oauthGrants.userId, userId),
        isNull(oauthGrants.revokedAt),
        exists(
          db
            .select({ one: oauthRefreshTokens.grantId })
            .from(oauthRefreshTokens)
            .where(eq(oauthRefreshTokens.grantId, oauthGrants.id))
        )
      )
    )
    .orderBy(asc(oauthGrants.createdAt));
}

/** The user revokes one of their grants; false when it is unknown, another user's or already revoked. */
export async function revokeUserGrant(
  db: Database,
  userId: string,
  grantId: string
): Promise<boolean> {
  const rows = await db
    .update(oauthGrants)
    .set({ revokedAt: now(), revokedReason: 'user' })
    .where(
      and(
        eq(oauthGrants.id, grantId),
        eq(oauthGrants.userId, userId),
        isNull(oauthGrants.revokedAt)
      )
    )
    .returning({ id: oauthGrants.id });
  return rows.length === 1;
}

/** Deletes expired requests, codes and tokens; rotated refresh tokens stay until they expire. */
export async function prune(db: Database): Promise<void> {
  const at = now();
  await db.delete(oauthAuthorizationRequests).where(lt(oauthAuthorizationRequests.expiresAt, at));
  await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, at));
  await db.delete(oauthAccessTokens).where(lt(oauthAccessTokens.expiresAt, at));
  await db.delete(oauthRefreshTokens).where(lt(oauthRefreshTokens.expiresAt, at));
  // A DCR client never authorized within a day is abandoned.
  await db
    .delete(oauthClients)
    .where(
      and(
        eq(oauthClients.kind, 'dcr'),
        lt(oauthClients.createdAt, new Date(at.getTime() - 86_400_000)),
        notExists(
          db.select().from(oauthGrants).where(eq(oauthGrants.clientId, oauthClients.clientId))
        ),
        notExists(
          db
            .select()
            .from(oauthAuthorizationRequests)
            .where(eq(oauthAuthorizationRequests.clientId, oauthClients.clientId))
        )
      )
    );
}
