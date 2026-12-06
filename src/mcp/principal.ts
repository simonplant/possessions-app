import type { AuthInfo } from '@modelcontextprotocol/server';
import { ServiceFactory } from '@/lib/service-factory';
import type { Actor } from '@/domain/types';
import { scopesForKey, type Scope } from './scopes';

/** Who an MCP request acts for (R1). */
export type Principal = {
  userId: string;
  principalId: string;
  clientName: string;
  scopes: Scope[];
};

/** The token of an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null): string | null {
  const m = /^Bearer[ ]+(\S+)[ ]*$/i.exec(header ?? '');
  return m ? m[1] : null;
}

/** A live `oat_` access token's principal, keyed on its grant so it survives rotation; else null. */
export async function principalFromAccessToken(token: string): Promise<Principal | null> {
  const g = await ServiceFactory.getInstance().getOAuthService().validateAccessToken(token);
  if (!g) return null;
  return {
    userId: g.userId,
    principalId: `grant:${g.grantId}`,
    clientName: g.clientName,
    // decide() writes only these two values.
    scopes: g.scopes as Scope[],
  };
}

/** R1: `pos_` API keys and `oat_` access tokens; null for anything else. */
export function principalFromToken(token: string): Promise<Principal | null> {
  if (token.startsWith('oat_')) return principalFromAccessToken(token);
  return principalFromApiKey(token);
}

/** A live `pos_` API key's principal; null for anything else (unknown, revoked, expired, `oat_`). */
export async function principalFromApiKey(token: string): Promise<Principal | null> {
  const r = await ServiceFactory.getInstance().getApiKeyService().validateKey(token);
  if (!r.valid || !r.userId || !r.scope || !r.keyId) return null;
  await ServiceFactory.getInstance().getApiKeyService().recordUsage(r.keyId);
  return {
    userId: r.userId,
    principalId: `key:${r.keyId}`,
    clientName: r.name || 'API key',
    scopes: scopesForKey(r.scope),
  };
}

export const toAuthInfo = (token: string, p: Principal): AuthInfo => ({
  token,
  clientId: p.principalId,
  scopes: p.scopes,
  extra: { principal: p },
});

export function principalFromAuthInfo(info: AuthInfo | undefined): Principal | null {
  const p = info?.extra?.principal as Principal | undefined;
  return p ?? null;
}

/** R3: MCP writes are agent writes. */
export const agentActor = (p: Principal): Actor => ({
  userId: p.userId,
  actorType: 'agent',
  principalId: p.principalId,
  clientName: p.clientName,
});
