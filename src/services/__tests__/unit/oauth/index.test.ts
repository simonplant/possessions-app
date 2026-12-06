import { cacheSeconds, isValidCimdUrl } from '@/services/oauth/clients';
import { authorizationServerMetadata, protectedResourceMetadata } from '@/services/oauth/metadata';
import { isChallenge, verifierMatches } from '@/services/oauth/pkce';
import { isRegistrableRedirectUri, redirectMatches } from '@/services/oauth/redirect';
import { matchesResource, mcpResource } from '@/services/oauth/resource';

// The OAuth server's pure rules (plan-w4.md, Interface), table by table. The flows through the routes
// and the database are in tests/acceptance/oauth and tests/acceptance/oauth-inproc.

const APP = 'https://inventory.unit.example';
const saved = process.env.NEXT_PUBLIC_APP_URL;
beforeAll(() => {
  process.env.NEXT_PUBLIC_APP_URL = `${APP}/`;
});
afterAll(() => {
  process.env.NEXT_PUBLIC_APP_URL = saved;
});

describe('PKCE S256 (RFC 7636)', () => {
  const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

  test.each([
    ['Appendix B vector', VERIFIER, CHALLENGE, true],
    ['one character changed', `${VERIFIER.slice(0, -1)}j`, CHALLENGE, false],
    ['42 characters', VERIFIER.slice(0, 42), CHALLENGE, false],
    ['a character outside [A-Za-z0-9-._~]', `${VERIFIER.slice(0, -1)}+`, CHALLENGE, false],
    ['129 characters', 'a'.repeat(129), CHALLENGE, false],
  ])('%s', (_label, verifier, challenge, ok) => {
    expect(verifierMatches(verifier, challenge)).toBe(ok);
  });

  test.each([
    [CHALLENGE, true],
    [CHALLENGE.slice(0, 42), false],
    [`${CHALLENGE}A`, false],
    [`${CHALLENGE.slice(0, 42)}=`, false],
  ])('challenge %s well-formed: %s', (challenge, ok) => {
    expect(isChallenge(challenge)).toBe(ok);
  });
});

describe('resource (RFC 8707)', () => {
  test('the canonical resource is APP_URL without its trailing slash, plus /api/mcp', () => {
    expect(mcpResource()).toBe(`${APP}/api/mcp`);
  });

  test.each([
    ['canonical', `${APP}/api/mcp`, true],
    ['one trailing slash', `${APP}/api/mcp/`, true],
    ['uppercase scheme and host', 'HTTPS://INVENTORY.unit.example/api/mcp', true],
    ['the default port', 'https://inventory.unit.example:443/api/mcp', true],
    ['two trailing slashes', `${APP}/api/mcp//`, false],
    ['another port', 'https://inventory.unit.example:8443/api/mcp', false],
    ['http', 'http://inventory.unit.example/api/mcp', false],
    ['path case', `${APP}/API/MCP`, false],
    ['a query', `${APP}/api/mcp?x=1`, false],
    ['an empty query', `${APP}/api/mcp?`, false],
    ['a fragment', `${APP}/api/mcp#f`, false],
    ['userinfo', 'https://u:p@inventory.unit.example/api/mcp', false],
    ['relative', '/api/mcp', false],
    ['the issuer', APP, false],
  ])('%s', (_label, value, ok) => {
    expect(matchesResource(value)).toBe(ok);
  });
});

describe('redirect URIs', () => {
  test.each([
    ['https', 'https://agent.example/cb', true],
    ['https with port and query', 'https://agent.example:8443/cb?x=1', true],
    ['http loopback 127.0.0.1', 'http://127.0.0.1/cb', true],
    ['http localhost with port', 'http://localhost:8080/cb', true],
    ['http to another host', 'http://agent.example/cb', false],
    ['http to [::1]', 'http://[::1]/cb', false],
    ['a fragment', 'https://agent.example/cb#f', false],
    ['an empty fragment', 'https://agent.example/cb#', false],
    ['userinfo', 'https://u@agent.example/cb', false],
    ['relative', '/cb', false],
    ['javascript:', 'javascript:alert(1)', false],
    ['custom scheme', 'com.example.app:/cb', false],
  ])('registrable: %s', (_label, uri, ok) => {
    expect(isRegistrableRedirectUri(uri)).toBe(ok);
  });

  test.each([
    ['identical', 'https://a.example/cb', 'https://a.example/cb', true],
    ['loopback, any port', 'http://127.0.0.1:9/cb', 'http://127.0.0.1:53123/cb', true],
    ['loopback, registered without port', 'http://localhost:61000/cb', 'http://localhost/cb', true],
    ['loopback, request without port', 'http://127.0.0.1/cb', 'http://127.0.0.1:8080/cb', true],
    ['loopback query kept equal', 'http://127.0.0.1:1/cb?a=1', 'http://127.0.0.1/cb?a=1', true],
    ['loopback, other path', 'http://127.0.0.1:9/other', 'http://127.0.0.1/cb', false],
    ['loopback, query added', 'http://127.0.0.1:9/cb?x=1', 'http://127.0.0.1/cb', false],
    ['localhost for 127.0.0.1', 'http://localhost:9/cb', 'http://127.0.0.1/cb', false],
    ['https for http loopback', 'https://127.0.0.1:9/cb', 'http://127.0.0.1/cb', false],
    ['loopback port out of range', 'http://127.0.0.1:99999/cb', 'http://127.0.0.1/cb', false],
    ['non-loopback, port added', 'https://a.example:8443/cb', 'https://a.example/cb', false],
    ['non-loopback, trailing slash', 'https://a.example/cb/', 'https://a.example/cb', false],
  ])('match: %s', (_label, requested, registered, ok) => {
    expect(redirectMatches(requested, registered)).toBe(ok);
  });
});

describe('Client ID Metadata Document URLs', () => {
  test.each([
    ['https with a path', 'https://files.example/oauth/c.json', true],
    ['with a query', 'https://files.example/c.json?v=1', true],
    ['http', 'http://files.example/c.json', false],
    ['no path', 'https://files.example', false],
    ['root path', 'https://files.example/', false],
    ['root path with a query', 'https://files.example/?x=1', false],
    ['a fragment', 'https://files.example/c.json#f', false],
    ['userinfo', 'https://u:p@files.example/c.json', false],
    ['a . segment', 'https://files.example/oauth/./c.json', false],
    ['a .. segment', 'https://files.example/oauth/../c.json', false],
    ['an encoded .. segment', 'https://files.example/oauth/%2E%2e/c.json', false],
    ['dots inside a name', 'https://files.example/oauth/c..json', true],
    ['unparseable', 'https://[/c.json', false],
  ])('%s', (_label, url, ok) => {
    expect(isValidCimdUrl(url)).toBe(ok);
  });

  test.each([
    ['max-age=3600', 3600],
    ['public, max-age=600', 600],
    ['max-age=10', 300],
    ['max-age=1000000', 86_400],
    [null, 300],
    ['public', 300],
    ['no-store', 0],
    ['max-age=600, no-store', 0],
    ['NO-STORE', 0],
  ])('Cache-Control %s → %i s', (header, seconds) => {
    expect(cacheSeconds(header)).toBe(seconds);
  });
});

describe('discovery documents (R11)', () => {
  test('protected resource metadata (RFC 9728)', () => {
    expect(protectedResourceMetadata()).toEqual({
      resource: `${APP}/api/mcp`,
      authorization_servers: [APP],
      scopes_supported: ['inventory:read', 'inventory:write'],
      bearer_methods_supported: ['header'],
      resource_name: 'Possessions',
    });
  });

  test('authorization server metadata (RFC 8414)', () => {
    expect(authorizationServerMetadata()).toEqual({
      issuer: APP,
      authorization_endpoint: `${APP}/api/oauth/authorize`,
      token_endpoint: `${APP}/api/oauth/token`,
      registration_endpoint: `${APP}/api/oauth/register`,
      revocation_endpoint: `${APP}/api/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['inventory:read', 'inventory:write'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    });
  });
});
