import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { oauthClients, type OAuthClient } from '@/db/schema/oauth';
import { now } from '@/lib/clock';
import type { SafeFetch } from '@/lib/safe-fetch';
import { cleanText } from '@/mcp/present';
import { OAuthError } from './errors';
import { isRegistrableRedirectUri } from './redirect';

const NAME_MAX = 100;
const MAX_REDIRECT_URIS = 10;
const URI_MAX = 2048;
const GRANT_TYPES = ['authorization_code', 'refresh_token'];

/** The CIMD fetch (draft-ietf-oauth-client-id-metadata-document): no redirects, about 5 KB, JSON. */
export const CIMD_FETCH = {
  maxRedirects: 0,
  maxBytes: 5120,
  timeoutMs: 5000,
  accept: 'application/json',
} as const;
const MIN_CACHE_S = 300;
const MAX_CACHE_S = 86_400;

export type RegisteredClient = {
  client_id: string;
  client_id_issued_at: number;
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: 'none';
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 1–10 registrable URIs, or null. */
function redirectUrisOf(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_REDIRECT_URIS) return null;
  if (
    !value.every(
      (u) =>
        typeof u === 'string' &&
        u.length <= URI_MAX &&
        !u.includes('\0') &&
        isRegistrableRedirectUri(u)
    )
  )
    return null;
  return value as string[];
}

/** Absent, or an array of strings all in `allowed`. */
const subsetOf = (value: unknown, allowed: string[]) =>
  value === undefined ||
  (Array.isArray(value) && value.every((v) => typeof v === 'string' && allowed.includes(v)));

const nameOf = (value: unknown, fallback: string) =>
  (typeof value === 'string' ? cleanText(value, NAME_MAX) : '') || fallback;

/** RFC 7591 for public clients. */
export async function registerDcrClient(db: Database, meta: unknown): Promise<RegisteredClient> {
  if (!isObject(meta))
    throw new OAuthError('invalid_client_metadata', 'the body must be a JSON object');
  const redirectUris = redirectUrisOf(meta.redirect_uris);
  if (!redirectUris) {
    throw new OAuthError(
      'invalid_redirect_uri',
      'redirect_uris must list 1 to 10 absolute https URIs or http loopback URIs, without fragments'
    );
  }
  if (meta.token_endpoint_auth_method !== undefined && meta.token_endpoint_auth_method !== 'none') {
    throw new OAuthError('invalid_client_metadata', 'token_endpoint_auth_method must be none');
  }
  if (!subsetOf(meta.grant_types, GRANT_TYPES)) {
    throw new OAuthError(
      'invalid_client_metadata',
      'grant_types may be authorization_code and refresh_token'
    );
  }
  if (!subsetOf(meta.response_types, ['code'])) {
    throw new OAuthError('invalid_client_metadata', 'response_types may be code');
  }
  const issuedAt = now();
  const client = {
    clientId: `dcr_${randomBytes(16).toString('base64url')}`,
    kind: 'dcr' as const,
    name: nameOf(meta.client_name, new URL(redirectUris[0]).host),
    redirectUris,
    createdAt: issuedAt,
    updatedAt: issuedAt,
  };
  await db.insert(oauthClients).values(client);
  return {
    client_id: client.clientId,
    client_id_issued_at: Math.floor(issuedAt.getTime() / 1000),
    client_name: client.name,
    redirect_uris: redirectUris,
    grant_types: GRANT_TYPES,
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  };
}

export const isCimdClientId = (clientId: string) => clientId.startsWith('https://');

/**
 * A CIMD client ID as the raw string: https, a path other than `/`, no fragment, no userinfo, no `.` or
 * `..` segment (checked before URL parsing would collapse them).
 */
export function isValidCimdUrl(clientId: string): boolean {
  if (!isCimdClientId(clientId) || clientId.includes('#') || !URL.canParse(clientId)) return false;
  const rest = clientId.slice('https://'.length);
  const slash = rest.indexOf('/');
  if (slash < 0) return false;
  if (rest.slice(0, slash).includes('@')) return false;
  if (rest.slice(0, slash).includes('?')) return false;
  const path = rest.slice(slash).split('?')[0];
  if (path === '/') return false;
  return path.split('/').every((seg) => !['.', '..'].includes(seg.replace(/%2e/gi, '.')));
}

/** Seconds the document may be cached: max-age clamped to 5 min – 1 day, 5 min absent, 0 for no-store. */
export function cacheSeconds(cacheControl: string | null): number {
  const directives = (cacheControl ?? '')
    .toLowerCase()
    .split(',')
    .map((d) => d.trim());
  if (directives.includes('no-store')) return 0;
  const maxAge = directives.map((d) => /^max-age=(\d+)$/.exec(d)).find(Boolean);
  const seconds = maxAge ? Number(maxAge[1]) : MIN_CACHE_S;
  return Math.min(MAX_CACHE_S, Math.max(MIN_CACHE_S, seconds));
}

/** The document's token endpoint auth methods; a public client needs `none` among them. */
function authMethodsOf(doc: Record<string, unknown>): unknown[] {
  if (Array.isArray(doc.token_endpoint_auth_methods_supported)) {
    return doc.token_endpoint_auth_methods_supported;
  }
  if (doc.token_endpoint_auth_method !== undefined) return [doc.token_endpoint_auth_method];
  return ['none'];
}

/** A fetched document's name and redirect URIs, or null when it is not a valid public-client document. */
function validateCimd(
  clientId: string,
  body: Uint8Array
): { name: string; redirectUris: string[] } | null {
  let doc: unknown;
  try {
    doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    return null;
  }
  if (!isObject(doc) || doc.client_id !== clientId) return null;
  if ('client_secret' in doc || 'client_secret_expires_at' in doc) return null;
  const redirectUris = redirectUrisOf(doc.redirect_uris);
  if (!redirectUris) return null;
  if (
    doc.grant_types !== undefined &&
    !(Array.isArray(doc.grant_types) && doc.grant_types.includes('authorization_code'))
  ) {
    return null;
  }
  if (!authMethodsOf(doc).includes('none')) return null;
  return { name: nameOf(doc.client_name, new URL(clientId).host), redirectUris };
}

async function fetchCimd(
  db: Database,
  fetch: SafeFetch,
  clientId: string
): Promise<OAuthClient | null> {
  let fetched;
  try {
    fetched = await fetch(clientId, CIMD_FETCH);
  } catch {
    return null;
  }
  if (fetched.status !== 200) return null;
  const doc = validateCimd(clientId, fetched.bytes);
  if (!doc) return null;
  const at = now();
  const values = {
    name: doc.name,
    redirectUris: doc.redirectUris,
    metadataExpiresAt: new Date(at.getTime() + cacheSeconds(fetched.cacheControl) * 1000),
    updatedAt: at,
  };
  const [row] = await db
    .insert(oauthClients)
    .values({ clientId, kind: 'cimd', createdAt: at, ...values })
    .onConflictDoUpdate({ target: oauthClients.clientId, set: values })
    .returning();
  return row;
}

export const findClient = (db: Database, clientId: string) =>
  db.query.oauthClients.findFirst({ where: eq(oauthClients.clientId, clientId) });

/**
 * The client an authorization request names: a stored DCR client, or a CIMD client whose cached
 * document is fresh or is fetched and validated now. Null for anything else.
 */
export async function resolveClientForAuthorization(
  db: Database,
  fetch: SafeFetch,
  clientId: string
): Promise<OAuthClient | null> {
  if (!isCimdClientId(clientId)) {
    const row = await findClient(db, clientId);
    return row?.kind === 'dcr' ? row : null;
  }
  if (!isValidCimdUrl(clientId)) return null;
  const cached = await findClient(db, clientId);
  if (cached?.metadataExpiresAt && cached.metadataExpiresAt > now()) return cached;
  return fetchCimd(db, fetch, clientId);
}
