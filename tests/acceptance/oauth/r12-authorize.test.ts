import { Session } from '../../support/client';
import {
  LOOPBACK_REDIRECT,
  WEB_REDIRECT,
  authorizeParams,
  authorizePath,
  callback,
  freshIp,
  issProblem,
  issuer,
  pkce,
  registerClient,
  resource,
  type AuthorizeParams,
  type Registered,
} from '../../support/oauth';

// R12 authorization endpoint (plan-w4.md, Interface → Authorization; Tests → PKCE, redirects, iss,
// resource): an unknown client or an unmatched redirect_uri is a 400 HTML page with no Location; every
// later failure redirects to redirect_uri with `error`, the sent `state` and `iss` = issuer, which the
// SDK's validateAuthorizationResponseIssuer accepts. No session is needed to authorize.

let loopback: Registered;
let web: Registered;
const browser = new Session();

beforeAll(async () => {
  const ip = freshIp();
  loopback = await registerClient(ip, { redirect_uris: [LOOPBACK_REDIRECT] });
  web = await registerClient(ip, { redirect_uris: [WEB_REDIRECT] });
});

const authorize = (params: AuthorizeParams | Array<[string, string]>) =>
  browser.fetch(authorizePath(params));
const valid = (overrides: AuthorizeParams = {}, client: Registered = loopback) =>
  authorizeParams(client, pkce().challenge, overrides);

const ERRORS: Array<[label: string, overrides: AuthorizeParams, error: string]> = [
  ['response_type=token', { response_type: 'token' }, 'unsupported_response_type'],
  ['response_type missing', { response_type: undefined }, 'unsupported_response_type'],
  ['code_challenge_method=plain', { code_challenge_method: 'plain' }, 'invalid_request'],
  ['code_challenge_method missing', { code_challenge_method: undefined }, 'invalid_request'],
  ['code_challenge missing', { code_challenge: undefined }, 'invalid_request'],
  ['code_challenge of 42 characters', { code_challenge: 'A'.repeat(42) }, 'invalid_request'],
  ['code_challenge of 44 characters', { code_challenge: 'A'.repeat(44) }, 'invalid_request'],
  ['code_challenge with a non-base64url character', { code_challenge: `${'A'.repeat(42)}+` }, 'invalid_request'],
  ['resource missing', { resource: undefined }, 'invalid_target'],
  ['resource of another server', { resource: 'https://other.example/api/mcp' }, 'invalid_target'],
  ['resource of another path', { resource: `${issuer()}/api/other` }, 'invalid_target'],
  ['resource with a query', { resource: `${issuer()}/api/mcp?x=1` }, 'invalid_target'],
  ['resource with a fragment', { resource: `${issuer()}/api/mcp#f` }, 'invalid_target'],
  ['resource not a URL', { resource: 'api/mcp' }, 'invalid_target'],
  ['scope with no known value', { scope: 'offline_access profile' }, 'invalid_scope'],
];

describe('R12 errors after the redirect URI is trusted redirect with error, state and iss', () => {
  test.each(ERRORS)('R12 %s → %s', async (label, overrides, error) => {
    const params = valid(overrides);
    const res = await authorize(params);
    const { target, query } = callback(res);
    // inferred: error redirects use 302, as the success redirect does, and set no __Host- cookie
    // (the cookie belongs to a stored request, which only success creates).
    expect({
      label,
      status: res.status,
      target,
      error: query.get('error'),
      state: query.get('state'),
      iss: query.get('iss'),
      issCheck: issProblem(query.get('iss')),
      code: query.get('code'),
      cookie: res.headers.getSetCookie().some((c) => c.startsWith('__Host-possessions-oauth=')),
    }).toEqual({
      label,
      status: 302,
      target: LOOPBACK_REDIRECT,
      error,
      state: params.state,
      iss: issuer(),
      issCheck: null,
      code: null,
      cookie: false,
    });
  });

  test('R12 an error redirect without a sent state carries no state, and still iss', async () => {
    const res = await authorize(valid({ state: undefined, code_challenge_method: 'plain' }));
    const { query } = callback(res);
    expect({ error: query.get('error'), state: query.has('state'), iss: query.get('iss') }).toEqual({
      error: 'invalid_request',
      state: false,
      iss: issuer(),
    });
  });

  // inferred: a repeated parameter other than client_id/redirect_uri is reported by redirect.
  test('R12 a repeated parameter → invalid_request with iss', async () => {
    const params = valid();
    const pairs = Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined);
    const res = await authorize([...pairs, ['scope', 'inventory:read']]);
    const { query } = callback(res);
    expect({ status: res.status, error: query.get('error'), iss: query.get('iss') }).toEqual({
      status: 302,
      error: 'invalid_request',
      iss: issuer(),
    });
  });
});

describe('R12 accepted requests → 302 to the consent page', () => {
  const OK: Array<[string, () => AuthorizeParams]> = [
    ['all scopes', () => valid()],
    ['scope absent (both)', () => valid({ scope: undefined })],
    ['scope with unknown values alongside a known one', () => valid({ scope: 'offline_access inventory:read' })],
    ['state absent', () => valid({ state: undefined })],
    ['resource with one trailing slash', () => valid({ resource: `${resource()}/` })],
    ['resource with an uppercase scheme', () => valid({ resource: resource().replace(/^http/, 'HTTP') })],
    ['the RFC 7636 Appendix B challenge', () => valid({ code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' })],
    ['loopback redirect on another port', () => valid({ redirect_uri: 'http://127.0.0.1:9/callback' })],
    ['loopback redirect with no port', () => valid({ redirect_uri: 'http://127.0.0.1/callback' })],
    ['a non-loopback redirect, exact', () => valid({}, web)],
  ];
  test.each(OK)('R12 %s', async (label, params) => {
    const res = await authorize(params());
    const loc = new URL(res.headers.get('location') ?? 'x:', issuer());
    expect({ label, status: res.status, path: loc.pathname, request: loc.searchParams.has('request') }).toEqual({
      label,
      status: 302,
      path: '/oauth/consent',
      request: true,
    });
  });
});

describe('R12 an untrusted client or redirect URI → 400 HTML page, never a redirect', () => {
  const PAGES: Array<[string, () => AuthorizeParams | Array<[string, string]>]> = [
    ['unknown DCR client_id', () => valid({ client_id: `dcr_${'x'.repeat(22)}` })],
    ['client_id missing', () => valid({ client_id: undefined })],
    ['redirect_uri missing', () => valid({ redirect_uri: undefined })],
    ['redirect_uri never registered', () => valid({ redirect_uri: 'https://attacker.example/cb' })],
    ['loopback redirect with a changed path', () => valid({ redirect_uri: 'http://127.0.0.1:53123/callback/x' })],
    ['loopback redirect with a query added', () => valid({ redirect_uri: 'http://127.0.0.1:53123/callback?x=1' })],
    ['localhost for a 127.0.0.1 registration', () => valid({ redirect_uri: 'http://localhost:53123/callback' })],
    ['https for an http loopback registration', () => valid({ redirect_uri: 'https://127.0.0.1:53123/callback' })],
    ['non-loopback redirect with a changed path', () => valid({ redirect_uri: `${WEB_REDIRECT}/x` }, web)],
    ['non-loopback redirect with a port added', () => valid({ redirect_uri: 'https://client.example:8443/oauth/callback' }, web)],
    ['another client’s redirect URI', () => valid({ redirect_uri: WEB_REDIRECT })],
    ['CIMD client_id at a loopback address', () => valid({ client_id: 'https://127.0.0.1/c.json' })],
    ['CIMD client_id over http', () => valid({ client_id: 'http://files.example/c.json' })],
    ['CIMD client_id with no path', () => valid({ client_id: 'https://files.example/' })],
    // inferred: a repeated redirect_uri cannot be trusted, so it is reported on the page.
    [
      'redirect_uri repeated',
      () => {
        const pairs = Object.entries(valid()).filter((e): e is [string, string] => e[1] !== undefined);
        return [...pairs, ['redirect_uri', LOOPBACK_REDIRECT]];
      },
    ],
  ];
  test.each(PAGES)('R12 %s', async (label, params) => {
    const res = await authorize(params());
    expect({
      label,
      status: res.status,
      location: res.headers.get('location'),
      html: (res.headers.get('content-type') ?? '').startsWith('text/html'),
    }).toEqual({ label, status: 400, location: null, html: true });
  });
});

describe('R12 R21 a query parameter containing NUL → 400 HTML page, never a redirect or a 500', () => {
  // Its own browser: the OAuth limit is per IP and the suites above already spend most of a minute's.
  const nulBrowser = new Session();
  const NUL: Array<[string, () => AuthorizeParams]> = [
    ['state=%00', () => valid({ state: '\u0000' })],
    ['client_id=%00', () => valid({ client_id: '\u0000' })],
    ['client_id with a NUL appended', () => valid({ client_id: `${loopback.client_id}\u0000` })],
    ['redirect_uri with a NUL appended', () => valid({ redirect_uri: `${LOOPBACK_REDIRECT}\u0000` })],
    ['response_type with a NUL appended', () => valid({ response_type: 'code\u0000' })],
    ['code_challenge with a NUL appended', () => valid({ code_challenge: `${pkce().challenge}\u0000` })],
    ['code_challenge_method with a NUL appended', () => valid({ code_challenge_method: 'S256\u0000' })],
    ['resource with a NUL appended', () => valid({ resource: `${resource()}\u0000` })],
    ['scope with a NUL appended', () => valid({ scope: 'inventory:read\u0000' })],
  ];
  test.each(NUL)('R12 R21 %s', async (label, params) => {
    const path = authorizePath(params());
    const res = await nulBrowser.fetch(path);
    expect({
      label,
      encoded: path.includes('%00'),
      status: res.status,
      location: res.headers.get('location'),
      html: (res.headers.get('content-type') ?? '').startsWith('text/html'),
    }).toEqual({ label, encoded: true, status: 400, location: null, html: true });
  });
});
