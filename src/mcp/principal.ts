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

/** A live `pos_` API key's principal; null for anything else (unknown, revoked, expired, `oat_`). */
export async function principalFromApiKey(token: string): Promise<Principal | null> {
  if (!token.startsWith('pos_')) return null;
  const r = await ServiceFactory.getInstance().getApiKeyService().validateKey(token);
  if (!r.valid || !r.userId || !r.scope || !r.keyId) return null;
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
