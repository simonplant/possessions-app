import type { Database } from '@/db/client';
import type { SafeFetch } from '@/lib/safe-fetch';
import {
  authorizeRequest,
  decide,
  pendingRequest,
  type AuthorizeOutcome,
  type DecisionInput,
  type DecisionOutcome,
  type PendingRequest,
} from './authorize';
import { findClient, registerDcrClient, type RegisteredClient } from './clients';
import { OAuthError } from './errors';
import {
  exchangeCode,
  listGrants,
  prune,
  refreshTokens,
  revokeToken,
  revokeUserGrant,
  validateAccessToken,
  type AccessGrant,
  type GrantOut,
  type TokenOutcome,
  type TokenResponse,
} from './tokens';

export { OAUTH_COOKIE } from './authorize';
export { OAuthError } from './errors';

export type OAuthServiceDeps = { db: Database; fetch: SafeFetch; random?: () => number };

const PRUNE_ODDS = 0.01;
const GRANT_TYPES = ['authorization_code', 'refresh_token'];

/** R23: one line per token call and decision; IDs and outcomes, never a secret. */
function logLine(event: string, fields: Record<string, string>) {
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v}`);
  console.info(`oauth ${event} ${parts.join(' ')}`);
}

function repeated(form: URLSearchParams): boolean {
  return [...new Set(form.keys())].some((k) => form.getAll(k).length > 1);
}

function required(form: URLSearchParams, name: string): string {
  const value = form.get(name);
  if (!value) throw new OAuthError('invalid_request', `${name} is required`);
  return value;
}

/** The authorization server (R11, R12): the routes are thin adapters over this. */
export class OAuthService {
  private readonly db: Database;
  private readonly fetch: SafeFetch;
  private readonly random: () => number;

  constructor(deps: OAuthServiceDeps) {
    this.db = deps.db;
    this.fetch = deps.fetch;
    this.random = deps.random ?? Math.random;
  }

  register(meta: unknown): Promise<RegisteredClient> {
    return registerDcrClient(this.db, meta);
  }

  authorize(query: URLSearchParams): Promise<AuthorizeOutcome> {
    return authorizeRequest(this.db, this.fetch, query);
  }

  pendingRequest(handle: string): Promise<PendingRequest | null> {
    return pendingRequest(this.db, handle);
  }

  /** A decision refused before the service sees it (foreign Origin, csrf mismatch). */
  async refused(handle: string): Promise<void> {
    const pending = handle ? await pendingRequest(this.db, handle) : null;
    logLine('decision', { client: pending?.clientId ?? '-', grant: '-', outcome: 'refused' });
  }

  async decide(input: DecisionInput): Promise<DecisionOutcome | null> {
    const outcome = await decide(this.db, input);
    logLine('decision', {
      client: outcome?.clientId ?? '-',
      grant: outcome?.grantId ?? '-',
      outcome: outcome === null ? 'refused' : input.approve ? 'approved' : 'denied',
    });
    return outcome;
  }

  /** `POST /api/oauth/token` with a form body; throws OAuthError. */
  async token(form: URLSearchParams): Promise<TokenResponse> {
    const line = { client: '-', grant: '-', grant_type: '-', outcome: 'issued' };
    try {
      if (repeated(form)) throw new OAuthError('invalid_request', 'a parameter is repeated');
      if ([...form.values()].some((v) => v.includes('\0')))
        throw new OAuthError('invalid_request', 'a parameter contains a NUL character');
      const grantType = required(form, 'grant_type');
      if (!GRANT_TYPES.includes(grantType)) {
        throw new OAuthError(
          'unsupported_grant_type',
          'grant_type must be authorization_code or refresh_token'
        );
      }
      line.grant_type = grantType;
      const client = await findClient(this.db, required(form, 'client_id'));
      if (!client) throw new OAuthError('invalid_client', 'the client is unknown', 401);
      line.client = client.clientId;
      if (this.random() < PRUNE_ODDS) await prune(this.db);
      const resource = form.get('resource');
      const outcome: TokenOutcome =
        grantType === 'authorization_code'
          ? await exchangeCode(this.db, {
              clientId: client.clientId,
              code: required(form, 'code'),
              verifier: required(form, 'code_verifier'),
              redirectUri: form.get('redirect_uri'),
              resource,
            })
          : await refreshTokens(this.db, {
              clientId: client.clientId,
              refreshToken: required(form, 'refresh_token'),
              resource,
            });
      line.grant = outcome.grantId ?? '-';
      if (!outcome.ok) throw outcome.error;
      return outcome.body;
    } catch (e) {
      line.outcome = e instanceof OAuthError ? e.error : 'server_error';
      throw e;
    } finally {
      logLine('token', line);
    }
  }

  /** `POST /api/oauth/revoke` with a form body; throws OAuthError. */
  async revoke(form: URLSearchParams): Promise<void> {
    await revokeToken(this.db, required(form, 'token'), form.get('client_id'));
  }

  validateAccessToken(token: string): Promise<AccessGrant | null> {
    return validateAccessToken(this.db, token);
  }

  listGrants(userId: string): Promise<GrantOut[]> {
    return listGrants(this.db, userId);
  }

  revokeUserGrant(userId: string, grantId: string): Promise<boolean> {
    return revokeUserGrant(this.db, userId, grantId);
  }
}
