import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  oauthAuthorizationRequests,
  oauthClients,
  oauthCodes,
  oauthGrants,
} from '@/db/schema/oauth';
import { now } from '@/lib/clock';
import type { SafeFetch } from '@/lib/safe-fetch';
import { appUrl } from '@/mcp/present';
import { READ_SCOPE, WRITE_SCOPE, type Scope } from '@/mcp/scopes';
import { resolveClientForAuthorization } from './clients';
import { isChallenge } from './pkce';
import { redirectMatches } from './redirect';
import { matchesResource, mcpResource } from './resource';

export const REQUEST_TTL_MS = 10 * 60_000;
export const CODE_TTL_MS = 5 * 60_000;
export const OAUTH_COOKIE = '__Host-possessions-oauth';

export const secret = () => randomBytes(32).toString('base64url');
export const sha256hex = (s: string) => createHash('sha256').update(s).digest('hex');

/** `redirectUri` with `params` appended (its own query kept) and `iss` = the issuer (RFC 9207). */
export function authorizationResponse(
  redirectUri: string,
  params: Record<string, string | null | undefined>
): string {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.append(k, v);
  url.searchParams.append('iss', appUrl());
  return url.href;
}

export type AuthorizeOutcome =
  /** Not a trusted client and redirect URI: a 400 page, never a redirect. */
  | { kind: 'page'; message: string }
  /** An error the client hears about at its redirect URI. */
  | { kind: 'redirect'; location: string }
  /** A stored request: the browser goes to the consent page holding `csrf` in the cookie. */
  | { kind: 'consent'; location: string; csrf: string };

const KNOWN_SCOPES: Scope[] = [READ_SCOPE, WRITE_SCOPE];

/** Absent: both scopes. Otherwise the known values among the space-separated ones. */
function requestedScopes(scope: string | null): Scope[] {
  if (scope === null) return KNOWN_SCOPES;
  const asked = scope.split(' ');
  return KNOWN_SCOPES.filter((s) => asked.includes(s));
}

/** The first check an authorization request fails after its redirect URI is trusted, or null. */
function redirectError(q: URLSearchParams): string | null {
  if ([...new Set(q.keys())].some((k) => q.getAll(k).length > 1)) return 'invalid_request';
  if (q.get('response_type') !== 'code') return 'unsupported_response_type';
  if (q.get('code_challenge_method') !== 'S256' || !isChallenge(q.get('code_challenge') ?? '')) {
    return 'invalid_request';
  }
  if (!matchesResource(q.get('resource') ?? '')) return 'invalid_target';
  if (requestedScopes(q.get('scope')).length === 0) return 'invalid_scope';
  return null;
}

/** `GET /api/oauth/authorize` (R12). */
export async function authorizeRequest(
  db: Database,
  fetch: SafeFetch,
  q: URLSearchParams
): Promise<AuthorizeOutcome> {
  if ([...q.values()].some((v) => v.includes('\0')))
    return { kind: 'page', message: 'The request contains a NUL character.' };
  const clientIds = q.getAll('client_id');
  const redirects = q.getAll('redirect_uri');
  if (clientIds.length !== 1)
    return { kind: 'page', message: 'The request names no single client_id.' };
  if (redirects.length !== 1)
    return { kind: 'page', message: 'The request names no single redirect_uri.' };
  const client = await resolveClientForAuthorization(db, fetch, clientIds[0]);
  if (!client)
    return { kind: 'page', message: 'The client is unknown or its metadata is invalid.' };
  const redirectUri = redirects[0];
  if (!client.redirectUris.some((r) => redirectMatches(redirectUri, r))) {
    return { kind: 'page', message: 'The redirect_uri is not registered for this client.' };
  }

  const state = q.get('state');
  const error = redirectError(q);
  if (error)
    return { kind: 'redirect', location: authorizationResponse(redirectUri, { error, state }) };

  const handle = secret();
  const csrf = secret();
  const at = now();
  await db.insert(oauthAuthorizationRequests).values({
    handleHash: sha256hex(handle),
    clientId: client.clientId,
    redirectUri,
    state,
    codeChallenge: q.get('code_challenge') as string,
    scopes: requestedScopes(q.get('scope')),
    resource: mcpResource(),
    csrfHash: sha256hex(csrf),
    expiresAt: new Date(at.getTime() + REQUEST_TTL_MS),
    createdAt: at,
  });
  return {
    kind: 'consent',
    location: `${appUrl()}/oauth/consent?request=${encodeURIComponent(handle)}`,
    csrf,
  };
}

const pendingWhere = (handle: string) =>
  and(
    eq(oauthAuthorizationRequests.handleHash, sha256hex(handle)),
    isNull(oauthAuthorizationRequests.consumedAt),
    gt(oauthAuthorizationRequests.expiresAt, now())
  );

export type PendingRequest = {
  clientId: string;
  clientName: string;
  clientKind: 'dcr' | 'cimd';
  redirectUri: string;
  scopes: string[];
};

/** A pending (unexpired, unconsumed) request by its handle, for the consent page. */
export async function pendingRequest(db: Database, handle: string): Promise<PendingRequest | null> {
  const [row] = await db
    .select({
      clientId: oauthClients.clientId,
      clientName: oauthClients.name,
      clientKind: oauthClients.kind,
      redirectUri: oauthAuthorizationRequests.redirectUri,
      scopes: oauthAuthorizationRequests.scopes,
    })
    .from(oauthAuthorizationRequests)
    .innerJoin(oauthClients, eq(oauthClients.clientId, oauthAuthorizationRequests.clientId))
    .where(pendingWhere(handle));
  return row ?? null;
}

export type DecisionInput = {
  userId: string;
  handle: string;
  csrf: string;
  approve: boolean;
  /** The consent form's write box was ticked. */
  write: boolean;
};

export type DecisionOutcome = { location: string; clientId: string; grantId: string | null };

/**
 * Consumes the request atomically (only with its csrf), so a replay finds nothing (R12's single-use
 * state). Approval stores a grant and a code; denial stores nothing. Null: refused, nothing issued.
 */
export async function decide(db: Database, input: DecisionInput): Promise<DecisionOutcome | null> {
  return db.transaction(async (tx) => {
    const at = now();
    const [request] = await tx
      .update(oauthAuthorizationRequests)
      .set({ consumedAt: at })
      .where(
        and(
          pendingWhere(input.handle),
          eq(oauthAuthorizationRequests.csrfHash, sha256hex(input.csrf))
        )
      )
      .returning();
    if (!request) return null;
    const state = request.state;
    if (!input.approve) {
      return {
        location: authorizationResponse(request.redirectUri, { error: 'access_denied', state }),
        clientId: request.clientId,
        grantId: null,
      };
    }
    const [client] = await tx
      .select({ name: oauthClients.name })
      .from(oauthClients)
      .where(eq(oauthClients.clientId, request.clientId));
    const scopes = [
      READ_SCOPE,
      ...(input.write && request.scopes.includes(WRITE_SCOPE) ? [WRITE_SCOPE] : []),
    ];
    const [grant] = await tx
      .insert(oauthGrants)
      .values({
        userId: input.userId,
        clientId: request.clientId,
        clientName: client.name,
        scopes,
        resource: request.resource,
        createdAt: at,
      })
      .returning({ id: oauthGrants.id });
    const code = `oac_${secret()}`;
    await tx.insert(oauthCodes).values({
      codeHash: sha256hex(code),
      grantId: grant.id,
      redirectUri: request.redirectUri,
      codeChallenge: request.codeChallenge,
      expiresAt: new Date(at.getTime() + CODE_TTL_MS),
    });
    return {
      location: authorizationResponse(request.redirectUri, { code, state }),
      clientId: request.clientId,
      grantId: grant.id,
    };
  });
}
