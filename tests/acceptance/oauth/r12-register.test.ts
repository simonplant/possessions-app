import { withTestSql } from '../../support/sql';
import { freshIp, postRegister } from '../../support/oauth';

// R12 Dynamic Client Registration (RFC 7591; plan-w4.md, Interface → Clients → DCR): public clients
// only; 201 with the registered metadata; 400 invalid_redirect_uri / invalid_client_metadata with no row.

const clientCount = () =>
  withTestSql(async (sql) => Number((await sql`select count(*)::int as n from oauth_clients`)[0].n));

/** An https redirect URI of exactly `n` ASCII characters. */
const uriOf = (n: number) => {
  const head = 'https://agent.example/cb';
  return `${head}${'u'.repeat(n - head.length)}`;
};
/** A valid registration serialized to exactly `n` ASCII characters; the padding is an ignored field. */
const bodyOf = (n: number) => {
  const base = JSON.stringify({ redirect_uris: ['https://agent.example/cb'], pad: '' });
  return JSON.stringify({ redirect_uris: ['https://agent.example/cb'], pad: 'p'.repeat(n - base.length) });
};

test('R12 the size fixtures are the sizes they claim', () => {
  expect([uriOf(2048).length, uriOf(2049).length, bodyOf(16384).length, bodyOf(16385).length]).toEqual([
    2048, 2049, 16384, 16385,
  ]);
});

describe('R12 DCR accepts', () => {
  test('R12 201 with client_id dcr_<22>, issued_at, the metadata, no-store and CORS *', async () => {
    const before = Math.floor(Date.now() / 1000);
    const res = await postRegister(freshIp(), {
      client_name: 'My Agent',
      redirect_uris: ['http://127.0.0.1:8123/cb', 'https://agent.example/cb'],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      logo_uri: 'https://agent.example/logo.png',
      scope: 'inventory:read',
    });
    const after = Math.ceil(Date.now() / 1000);
    const b = res.body;
    expect({
      status: res.status,
      clientId: /^dcr_[A-Za-z0-9_-]{22}$/.test(String(b.client_id)),
      issuedAt: typeof b.client_id_issued_at === 'number' && b.client_id_issued_at >= before && b.client_id_issued_at <= after,
      rest: {
        client_name: b.client_name,
        redirect_uris: b.redirect_uris,
        grant_types: b.grant_types,
        response_types: b.response_types,
        token_endpoint_auth_method: b.token_endpoint_auth_method,
      },
      cache: res.headers.get('cache-control'),
      cors: res.headers.get('access-control-allow-origin'),
    }).toEqual({
      status: 201,
      clientId: true,
      issuedAt: true,
      rest: {
        client_name: 'My Agent',
        redirect_uris: ['http://127.0.0.1:8123/cb', 'https://agent.example/cb'],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      cache: 'no-store',
      cors: '*',
    });
  });

  const NAMES: Array<[string, Record<string, unknown>, string]> = [
    ['no client_name → the first redirect URI’s host', { redirect_uris: ['https://agent.example/cb'] }, 'agent.example'],
    ['a 150-character name is capped at 100', { client_name: 'N'.repeat(150), redirect_uris: ['https://agent.example/cb'] }, 'N'.repeat(100)],
    ['control and bidi characters are stripped', { client_name: 'Good\u0007 ‮agent', redirect_uris: ['https://agent.example/cb'] }, 'Good agent'],
  ];
  test.each(NAMES)('R12 R21 %s', async (label, body, name) => {
    const res = await postRegister(freshIp(), body);
    expect({ label, status: res.status, name: res.body.client_name }).toEqual({ label, status: 201, name });
  });

  test.each([
    ['localhost with a port', 'http://localhost:8080/cb'],
    ['127.0.0.1 without a port', 'http://127.0.0.1/cb'],
    ['https with a port and query', 'https://agent.example:8443/cb?x=1'],
    ['of exactly 2048 characters', uriOf(2048)],
  ])('R12 redirect URI %s is accepted', async (label, uri) => {
    const res = await postRegister(freshIp(), { redirect_uris: [uri] });
    expect({ label, status: res.status }).toEqual({ label, status: 201 });
  });

  // inferred: "a 16 KB body" bounds at 16384 characters inclusive, as the redirect URI bound is.
  test('R12 a body of exactly 16384 characters is accepted', async () => {
    const res = await postRegister(freshIp(), bodyOf(16384));
    expect(res.status).toBe(201);
  });
});

describe('R12 DCR refuses, creating nothing', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `https://agent.example/cb${i}`);
  const REFUSED: Array<[string, unknown, string]> = [
    ['redirect_uris missing', { client_name: 'x' }, 'invalid_redirect_uri'],
    ['redirect_uris empty', { redirect_uris: [] }, 'invalid_redirect_uri'],
    ['eleven redirect URIs', { redirect_uris: [...ten, 'https://agent.example/cb10'] }, 'invalid_redirect_uri'],
    ['a javascript: URI', { redirect_uris: ['javascript:alert(1)'] }, 'invalid_redirect_uri'],
    ['http to a non-loopback host', { redirect_uris: ['http://agent.example/cb'] }, 'invalid_redirect_uri'],
    ['http to a private address', { redirect_uris: ['http://192.168.1.2/cb'] }, 'invalid_redirect_uri'],
    ['a URI with a fragment', { redirect_uris: ['https://agent.example/cb#f'] }, 'invalid_redirect_uri'],
    ['a relative URI', { redirect_uris: ['/cb'] }, 'invalid_redirect_uri'],
    ['a custom scheme', { redirect_uris: ['com.example.app:/cb'] }, 'invalid_redirect_uri'],
    ['client_secret_basic', { redirect_uris: ['https://agent.example/cb'], token_endpoint_auth_method: 'client_secret_basic' }, 'invalid_client_metadata'],
    ['client_secret_post', { redirect_uris: ['https://agent.example/cb'], token_endpoint_auth_method: 'client_secret_post' }, 'invalid_client_metadata'],
    ['private_key_jwt', { redirect_uris: ['https://agent.example/cb'], token_endpoint_auth_method: 'private_key_jwt' }, 'invalid_client_metadata'],
    ['grant_types with client_credentials', { redirect_uris: ['https://agent.example/cb'], grant_types: ['client_credentials'] }, 'invalid_client_metadata'],
    ['response_types with token', { redirect_uris: ['https://agent.example/cb'], response_types: ['token'] }, 'invalid_client_metadata'],
    ['a body that is not JSON', 'not json', 'invalid_client_metadata'],
    // plan-w4.md, Risks → Open registration: 2048-character redirect URIs, a 16 KB body.
    ['a 2049-character redirect URI', { redirect_uris: [uriOf(2049)] }, 'invalid_redirect_uri'],
    ['a redirect URI with an interior NUL', { redirect_uris: ['https://a.example/c\u0000b'] }, 'invalid_redirect_uri'],
    ['a 16385-character body', bodyOf(16385), 'invalid_client_metadata'],
  ];
  test.each(REFUSED)('R12 %s → 400 %s', async (label, body, error) => {
    const before = await clientCount();
    const res = await postRegister(freshIp(), body);
    expect({
      label,
      status: res.status,
      error: res.body.error,
      description: typeof res.body.error_description,
      cache: res.headers.get('cache-control'),
    }).toEqual({ label, status: 400, error, description: 'string', cache: 'no-store' });
    expect(await clientCount()).toBe(before);
  });
});
