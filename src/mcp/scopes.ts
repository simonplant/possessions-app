import type { ApiKeyScope } from '@/services/api-key';
import { appUrl } from './present';

export const READ_SCOPE = 'inventory:read';
export const WRITE_SCOPE = 'inventory:write';
export type Scope = typeof READ_SCOPE | typeof WRITE_SCOPE;
const ALL = `${READ_SCOPE} ${WRITE_SCOPE}`;

/** R2a: a `read` key reads; `write` and `read_write` keys read and write. */
export const scopesForKey = (scope: ApiKeyScope): Scope[] =>
  scope === 'read' ? [READ_SCOPE] : [READ_SCOPE, WRITE_SCOPE];

export const resourceMetadataUrl = () => `${appUrl()}/.well-known/oauth-protected-resource`;

/** R1: the 401 challenge. */
export const unauthorizedChallenge = () =>
  `Bearer resource_metadata="${resourceMetadataUrl()}", scope="${ALL}"`;

/** R2a: `_meta["mcp/www_authenticate"]` on a write refused for scope. */
export const insufficientScopeChallenge = () =>
  `Bearer error="insufficient_scope", scope="${ALL}", resource_metadata="${resourceMetadataUrl()}"`;
