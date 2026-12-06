import type { OAuthMetadata, OAuthProtectedResourceMetadata } from '@modelcontextprotocol/server';
import { appUrl } from '@/mcp/present';
import { READ_SCOPE, WRITE_SCOPE } from '@/mcp/scopes';
import { mcpResource } from './resource';

export const SCOPES_SUPPORTED = [READ_SCOPE, WRITE_SCOPE];

/** RFC 9728, served at the root and path-inserted for /api/mcp. */
export const protectedResourceMetadata = (): OAuthProtectedResourceMetadata => ({
  resource: mcpResource(),
  authorization_servers: [appUrl()],
  scopes_supported: SCOPES_SUPPORTED,
  bearer_methods_supported: ['header'],
  resource_name: 'Possessions',
});

/** RFC 8414. Refresh tokens are always issued, so `offline_access` is not offered. */
export const authorizationServerMetadata = (): OAuthMetadata => ({
  issuer: appUrl(),
  authorization_endpoint: `${appUrl()}/api/oauth/authorize`,
  token_endpoint: `${appUrl()}/api/oauth/token`,
  registration_endpoint: `${appUrl()}/api/oauth/register`,
  revocation_endpoint: `${appUrl()}/api/oauth/revoke`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
  revocation_endpoint_auth_methods_supported: ['none'],
  scopes_supported: SCOPES_SUPPORTED,
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
});
