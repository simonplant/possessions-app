import { extractWWWAuthenticateParams } from '@modelcontextprotocol/client';
import { Session, baseUrl } from '../../support/client';
import { challenge, mcpUrl, rawMcp, type ChangeOut } from '../../support/mcp';
import {
  LOOPBACK_REDIRECT,
  SCOPES,
  TestProvider,
  TokenAgent,
  approve,
  callback,
  consentPage,
  exchange,
  formBody,
  freshIp,
  issProblem,
  issuer,
  mcpWith,
  parseForm,
  postDecision,
  refresh,
  resource,
  revokeRequest,
  sdkAuth,
  type Tokens,
} from '../../support/oauth';

// R12 full flow, R1, R3 (plan-w4.md, Tests → "R12 full flow"): the MCP client SDK is the OAuth client
// (auth() with a test OAuthClientProvider, DCR); the browser is a Session that starts signed out. Steps
// share state and run in order.

const ip = freshIp();
const sdkFetch = (url: string | URL, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  headers.set('x-forwarded-for', ip);
  return fetch(url, { ...init, headers });
};
const name = `Flow client ${crypto.randomUUID().slice(0, 8)}`;
const provider = new TestProvider(name);
const browser = new Session();
let resourceMetadataUrl: URL | undefined;
let consentPath = '';
let code = '';
let iss = '';
let first: Tokens;
let second: Tokens;

const sortedScopes = (s: string | undefined) => (s ?? '').split(' ').filter(Boolean).sort();
const TOKEN = /^oat_[A-Za-z0-9_-]{43}$/;
const REFRESH = /^ort_[A-Za-z0-9_-]{43}$/;

const status401 = async (token: string) => {
  const res = await mcpWith(token);
  return { status: res.status, challenge: res.headers.get('www-authenticate') };
};

describe('R12 full flow', () => {
  test('R1 R11 R12 401 → the SDK discovers from the challenge, registers through DCR and builds an S256 authorization URL for the resource', async () => {
    const unauth = await rawMcp({});
    expect({ status: unauth.status, challenge: unauth.headers.get('www-authenticate') }).toEqual({
      status: 401,
      challenge: challenge(),
    });
    resourceMetadataUrl = extractWWWAuthenticateParams(unauth).resourceMetadataUrl;
    const result = await sdkAuth(provider, {
      serverUrl: mcpUrl(),
      resourceMetadataUrl,
      scope: SCOPES,
      fetchFn: sdkFetch,
    });
    const url = provider.authorizationUrl;
    expect({
      result,
      clientId: /^dcr_[A-Za-z0-9_-]{22}$/.test(provider.info?.client_id ?? ''),
      endpoint: url ? `${url.origin}${url.pathname}` : undefined,
      method: url?.searchParams.get('code_challenge_method'),
      resource: url?.searchParams.get('resource'),
    }).toEqual({
      result: 'REDIRECT',
      clientId: true,
      endpoint: `${issuer()}/api/oauth/authorize`,
      method: 'S256',
      resource: resource(),
    });
  });

  test('R12 R13 signed out: authorize → consent page → sign-in that keeps the query in callbackUrl', async () => {
    const url = provider.authorizationUrl as URL;
    const authorize = await browser.fetch(`${url.pathname}${url.search}`);
    const loc = new URL(authorize.headers.get('location') ?? '', baseUrl());
    expect({ status: authorize.status, path: loc.pathname, hasRequest: loc.searchParams.has('request') }).toEqual({
      status: 302,
      path: '/oauth/consent',
      hasRequest: true,
    });
    consentPath = `${loc.pathname}${loc.search}`;

    const signedOut = await browser.fetch(consentPath);
    const signin = new URL(signedOut.headers.get('location') ?? '', baseUrl());
    expect({
      redirect: signedOut.status >= 300 && signedOut.status < 400,
      path: signin.pathname,
      callbackUrl: signin.searchParams.get('callbackUrl'),
    }).toEqual({ redirect: true, path: '/auth/signin', callbackUrl: consentPath });

    // inferred: signing in with that callbackUrl returns the browser to it, query included.
    const { login } = await browser.signUp(consentPath);
    const back = new URL(login.headers.get('location') ?? '', baseUrl());
    expect(`${back.pathname}${back.search}`).toBe(consentPath);
  });

  test('R12 approve → 303 to the redirect URI with code, the sent state and iss = issuer', async () => {
    const page = await consentPage(browser, { consentPath });
    expect(page.res.status).toBe(200);
    const res = await postDecision(browser, formBody(parseForm(page.html), 'approve'));
    const { target, query } = callback(res);
    code = query.get('code') ?? '';
    iss = query.get('iss') ?? '';
    expect({
      status: res.status,
      target,
      code: /^oac_[A-Za-z0-9_-]{43}$/.test(code),
      state: query.get('state'),
      iss,
      issCheck: issProblem(iss),
    }).toEqual({
      status: 303,
      target: LOOPBACK_REDIRECT,
      code: true,
      state: provider.sentState,
      iss: issuer(),
      issCheck: null,
    });
  });

  test('R12 the SDK exchanges the code (with iss) for oat_/ort_ tokens carrying both scopes', async () => {
    const result = await sdkAuth(provider, {
      serverUrl: mcpUrl(),
      resourceMetadataUrl,
      authorizationCode: code,
      iss,
      fetchFn: sdkFetch,
    });
    first = provider.saved as unknown as Tokens;
    expect({
      result,
      access: TOKEN.test(first?.access_token ?? ''),
      refresh: REFRESH.test(first?.refresh_token ?? ''),
      type: first?.token_type?.toLowerCase(),
      expiresIn: first?.expires_in,
      scopes: sortedScopes(first?.scope),
    }).toEqual({
      result: 'AUTHORIZED',
      access: true,
      refresh: true,
      type: 'bearer',
      expiresIn: 3600,
      scopes: ['inventory:read', 'inventory:write'],
    });
  });

  test('R1 R3 tools/list and a write; get_history shows principalId grant:<id> and the registered clientName', async () => {
    const agent = await TokenAgent.connect(first.access_token);
    expect((await agent.listTools()).length).toBe(20);
    const { items } = await agent.ok<{ items: Array<{ id: string }> }>('add_items', {
      items: [{ name: `OAuth item ${crypto.randomUUID()}` }],
    });
    const { changes } = await agent.ok<{ changes: ChangeOut[] }>('get_history', { itemId: items[0].id });
    await agent.close();

    const grants = (await (await browser.fetch('/api/oauth/grants')).json()) as {
      data: Array<{ id: string; clientId: string; clientName: string }>;
    };
    expect(grants.data).toHaveLength(1);
    const grant = grants.data[0];
    expect({ clientId: grant.clientId, clientName: grant.clientName }).toEqual({
      clientId: provider.info?.client_id,
      clientName: name,
    });
    expect(
      changes.map((c) => ({ actorType: c.actorType, principalId: c.principalId, clientName: c.clientName }))
    ).toEqual([{ actorType: 'agent', principalId: `grant:${grant.id}`, clientName: name }]);
  });

  test('R12 refresh returns a new pair; the new access token works', async () => {
    const res = await refresh(ip, provider.info?.client_id ?? '', first.refresh_token);
    second = res.body as unknown as Tokens;
    expect({
      status: res.status,
      access: TOKEN.test(second.access_token ?? ''),
      refresh: REFRESH.test(second.refresh_token ?? ''),
      newAccess: second.access_token !== first.access_token,
      newRefresh: second.refresh_token !== first.refresh_token,
    }).toEqual({ status: 200, access: true, refresh: true, newAccess: true, newRefresh: true });
    expect((await mcpWith(second.access_token)).status).toBe(200);
  });

  test('R12 the rotated refresh token again → invalid_grant; the grant is revoked: new access 401, new refresh invalid_grant', async () => {
    const reuse = await refresh(ip, provider.info?.client_id ?? '', first.refresh_token);
    expect({ status: reuse.status, error: reuse.body.error }).toEqual({ status: 400, error: 'invalid_grant' });
    expect(await status401(second.access_token)).toEqual({ status: 401, challenge: challenge() });
    const after = await refresh(ip, provider.info?.client_id ?? '', second.refresh_token);
    expect({ status: after.status, error: after.body.error }).toEqual({ status: 400, error: 'invalid_grant' });
  });

  test('R12 a fresh flow for the same client, then revoking its access token: its refresh → invalid_grant, MCP → 401', async () => {
    const clientId = provider.info?.client_id ?? '';
    const approved = await approve(browser, { client_id: clientId, redirect_uris: [LOOPBACK_REDIRECT] });
    const res = await exchange(ip, clientId, approved);
    expect(res.status).toBe(200);
    const t = res.body as unknown as Tokens;
    expect((await mcpWith(t.access_token)).status).toBe(200);

    const revoked = await revokeRequest(ip, { token: t.access_token, client_id: clientId });
    expect(revoked.status).toBe(200);
    const r = await refresh(ip, clientId, t.refresh_token);
    expect({ status: r.status, error: r.body.error }).toEqual({ status: 400, error: 'invalid_grant' });
    expect(await status401(t.access_token)).toEqual({ status: 401, challenge: challenge() });
  });
});
