import { extractWWWAuthenticateParams } from '@modelcontextprotocol/client';
import { baseUrl } from '../../support/client';
import { rawMcp } from '../../support/mcp';
import { discoverOAuthServerInfo, freshIp, issuer, resource } from '../../support/oauth';

// R11 (plan-w4.md, Interface → Discovery): both protected-resource paths and the authorization-server
// document equal the Interface's JSON, served signed out, with `Access-Control-Allow-Origin: *` and
// `Cache-Control: no-store`; the 401 challenge's resource_metadata fetches the PRM; the SDK accepts the
// server; openid-configuration is 404.

const prm = () => ({
  resource: resource(),
  authorization_servers: [issuer()],
  scopes_supported: ['inventory:read', 'inventory:write'],
  bearer_methods_supported: ['header'],
  resource_name: 'Possessions',
});

const asMetadata = () => ({
  issuer: issuer(),
  authorization_endpoint: `${issuer()}/api/oauth/authorize`,
  token_endpoint: `${issuer()}/api/oauth/token`,
  registration_endpoint: `${issuer()}/api/oauth/register`,
  revocation_endpoint: `${issuer()}/api/oauth/revoke`,
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
  revocation_endpoint_auth_methods_supported: ['none'],
  scopes_supported: ['inventory:read', 'inventory:write'],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
});

// Plain fetch with no cookie: signed out.
const get = (path: string, init: RequestInit = {}) =>
  fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: { 'x-forwarded-for': freshIp(), ...(init.headers ?? {}) },
    redirect: 'manual',
  });

const DOCS: Array<[string, string, () => Record<string, unknown>]> = [
  ['PRM at the root', '/.well-known/oauth-protected-resource', prm],
  ['PRM path-inserted for /api/mcp (RFC 9728)', '/.well-known/oauth-protected-resource/api/mcp', prm],
  ['AS metadata (RFC 8414)', '/.well-known/oauth-authorization-server', asMetadata],
];

describe('R11 discovery documents', () => {
  test.each(DOCS)('R11 %s: 200 signed out, exact JSON, CORS *, no-store', async (label, path, doc) => {
    const res = await get(path);
    const body = res.status === 200 ? await res.json() : await res.text();
    expect({
      label,
      status: res.status,
      cors: res.headers.get('access-control-allow-origin'),
      cache: res.headers.get('cache-control'),
      body,
    }).toEqual({ label, status: 200, cors: '*', cache: 'no-store', body: doc() });
  });

  // plan-w4.md, Interface: "Discovery, registration, token and revocation answer CORS … and OPTIONS 204".
  test.each(DOCS)('R11 %s: OPTIONS preflight → 204 with CORS *', async (label, path) => {
    const res = await get(path, {
      method: 'OPTIONS',
      headers: { origin: 'https://claude.ai', 'access-control-request-method': 'GET' },
    });
    expect({ label, status: res.status, cors: res.headers.get('access-control-allow-origin') }).toEqual({
      label,
      status: 204,
      cors: '*',
    });
  });

  test('R11 /.well-known/openid-configuration → 404', async () => {
    expect((await get('/.well-known/openid-configuration')).status).toBe(404);
  });

  test('R11 the 401 challenge resource_metadata fetches the PRM, whose resource is the MCP URL', async () => {
    const unauth = await rawMcp({});
    expect(unauth.status).toBe(401);
    const { resourceMetadataUrl, scope } = extractWWWAuthenticateParams(unauth);
    expect({ url: resourceMetadataUrl?.href, scope }).toEqual({
      url: `${issuer()}/.well-known/oauth-protected-resource`,
      scope: 'inventory:read inventory:write',
    });
    const res = await fetch(resourceMetadataUrl as URL);
    expect({ status: res.status, body: await res.json() }).toEqual({ status: 200, body: prm() });
  });

  test("R11 the MCP client SDK's discoverOAuthServerInfo accepts the server", async () => {
    const info = await discoverOAuthServerInfo(new URL(`${issuer()}/api/mcp`));
    expect({
      authorizationServerUrl: new URL(info.authorizationServerUrl).href,
      resource: info.resourceMetadata?.resource,
      issuer: info.authorizationServerMetadata?.issuer,
      cimd: (info.authorizationServerMetadata as Record<string, unknown> | undefined)
        ?.client_id_metadata_document_supported,
    }).toEqual({
      authorizationServerUrl: new URL(issuer()).href,
      resource: resource(),
      issuer: issuer(),
      cimd: true,
    });
  });
});
