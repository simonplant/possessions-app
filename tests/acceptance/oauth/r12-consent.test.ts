import { Session } from '../../support/client';
import { insufficientScope } from '../../support/mcp';
import { withTestSql } from '../../support/sql';
import {
  LOOPBACK_REDIRECT,
  OAUTH_COOKIE,
  TokenAgent,
  WEB_REDIRECT,
  authorizeParams,
  callback,
  connected,
  consentPage,
  formBody,
  freshIp,
  grantsOf,
  isWriteBox,
  issProblem,
  issuer,
  parseForm,
  pkce,
  postDecision,
  registerClient,
  sha256hex,
  startAuthorization,
  type Pending,
  type Registered,
} from '../../support/oauth';

// R12 + R13 sign-in and consent (plan-w4.md, Interface → Consent page, Decision; Tests → consent).

let loopback: Registered;
let web: Registered;

beforeAll(async () => {
  const ip = freshIp();
  loopback = await registerClient(ip, { client_name: `Loop ${crypto.randomUUID().slice(0, 6)}`, redirect_uris: [LOOPBACK_REDIRECT] });
  web = await registerClient(ip, { client_name: `Web ${crypto.randomUUID().slice(0, 6)}`, redirect_uris: [WEB_REDIRECT] });
});

const start = (browser: Session, client: Registered, overrides = {}) =>
  startAuthorization(browser, authorizeParams(client, pkce().challenge, overrides));

const csp = (res: Response) =>
  Object.fromEntries(
    (res.headers.get('content-security-policy') ?? '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => [d.split(/\s+/)[0], d.split(/\s+/).slice(1)])
  ) as Record<string, string[]>;

// inferred: the loopback warning names "your own computer" (plan: "a program on the user's own
// computer and any local program can claim that address").
const LOOPBACK_WARNING = /own computer/i;

describe('R12 R13 the consent page', () => {
  test.each([
    ['loopback', () => loopback, '127.0.0.1:53123', 'http://127.0.0.1:53123', true],
    ['web', () => web, 'client.example', 'https://client.example', false],
  ] as const)(
    'R12 R13 %s client: name, account, provenance, redirect host, scopes, warning only for loopback',
    async (_kind, client, host, origin, warns) => {
      const browser = await Session.newUser();
      const p = await start(browser, client());
      const page = await consentPage(browser, p);
      expect(page.res.status).toBe(200);
      expect({
        wants: page.text.includes(`${client().client_name} wants to access your inventory`),
        email: page.text.includes(browser.email),
        provenance: page.text.includes('self-registered; Possessions has not verified this name'),
        host: page.text.includes(host),
        read: page.text.includes('inventory:read'),
        write: page.text.includes('inventory:write'),
        warning: LOOPBACK_WARNING.test(page.text),
      }).toEqual({ wants: true, email: true, provenance: true, host: true, read: true, write: true, warning: warns });

      const policy = csp(page.res);
      expect({
        frameAncestors: policy['frame-ancestors'],
        formAction: [...(policy['form-action'] ?? [])].sort(),
        xfo: page.res.headers.get('x-frame-options'),
        cache: page.res.headers.get('cache-control'),
        referrer: page.res.headers.get('referrer-policy'),
      }).toEqual({
        frameAncestors: ["'none'"],
        formAction: ["'self'", origin].sort(),
        xfo: 'DENY',
        cache: 'no-store',
        referrer: 'no-referrer',
      });
    }
  );

  test('R12 the form posts request and the cookie’s csrf to the decision route, with approve and deny', async () => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback);
    const form = parseForm((await consentPage(browser, p)).html);
    const hidden = Object.fromEntries(
      form.fields.filter((f) => f.type === 'hidden').map((f) => [f.name, f.value])
    );
    expect({
      method: form.method,
      action: new URL(form.action, issuer()).pathname,
      request: hidden.request,
      csrf: hidden.csrf,
      buttons: form.fields
        .filter((f) => f.tag === 'button' && f.name === 'decision')
        .map((f) => f.value)
        .sort(),
      writeTicked: form.fields.filter(isWriteBox).map((f) => f.checked),
    }).toEqual({
      method: 'post',
      action: '/api/oauth/authorize/decision',
      request: p.handle,
      csrf: p.csrfCookie,
      buttons: ['approve', 'deny'],
      writeTicked: [true],
    });
  });

  test('R12 write requested only as read → the write box is not ticked', async () => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback, { scope: 'inventory:read' });
    const form = parseForm((await consentPage(browser, p)).html);
    expect(form.fields.filter(isWriteBox).filter((f) => f.checked)).toEqual([]);
  });

  test('R12 authorize sets the __Host- cookie: Secure, HttpOnly, SameSite=Lax, Path=/, Max-Age=600', async () => {
    const browser = new Session();
    const p = await start(browser, loopback);
    const [pair, ...attrs] = p.setCookie.split(';').map((s) => s.trim());
    expect({
      name: pair.slice(0, pair.indexOf('=')),
      value: /^[A-Za-z0-9_-]{43}$/.test(p.csrfCookie),
      attrs: attrs.map((a) => a.toLowerCase()).sort(),
      handle: /^[A-Za-z0-9_-]{43}$/.test(p.handle),
    }).toEqual({
      name: OAUTH_COOKIE,
      value: true,
      attrs: ['httponly', 'max-age=600', 'path=/', 'samesite=lax', 'secure'],
      handle: true,
    });
  });

  test('R12 an unknown request → error page with no form, under the global CSP', async () => {
    const browser = await Session.newUser();
    const page = await consentPage(browser, { consentPath: '/oauth/consent?request=not-a-handle' });
    expect({
      decision: /name="decision"/.test(page.html),
      formAction: csp(page.res)['form-action'],
    }).toEqual({ decision: false, formAction: ["'self'"] });
  });
});

describe('R12 the decision', () => {
  type Refusal = [
    label: string,
    setup: (b: Session, p: Pending) => Promise<{ body: URLSearchParams; headers?: Record<string, string> }>,
  ];
  const bodyOf = async (b: Session, p: Pending, override: Record<string, string | undefined> = {}) =>
    formBody(parseForm((await consentPage(b, p)).html), 'approve', { override });

  const REFUSALS: Refusal[] = [
    ['no csrf field', async (b, p) => ({ body: await bodyOf(b, p, { csrf: undefined }) })],
    [
      'a csrf from another browser’s flow',
      async (b, p) => {
        const other = await Session.newUser();
        const theirs = await start(other, loopback);
        return { body: await bodyOf(b, p, { csrf: theirs.csrfCookie }) };
      },
    ],
    [
      'a foreign Origin',
      async (b, p) => ({ body: await bodyOf(b, p), headers: { origin: 'https://evil.example' } }),
    ],
    [
      'an expired request (row edit)',
      async (b, p) => {
        const body = await bodyOf(b, p);
        await withTestSql(
          (sql) => sql`update oauth_authorization_requests set expires_at = now() - interval '1 minute'
                       where handle_hash = ${sha256hex(p.handle)}`
        );
        return { body };
      },
    ],
    [
      'an older flow of the same browser (its cookie was replaced)',
      async (b, p) => {
        const body = await bodyOf(b, p);
        await start(b, loopback);
        return { body };
      },
    ],
  ];

  test.each(REFUSALS)('R12 %s → 400 page, no code, no grant', async (label, setup) => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback);
    const { body, headers } = await setup(browser, p);
    const res = await postDecision(browser, body, headers);
    expect({
      label,
      status: res.status,
      location: res.headers.get('location'),
      html: (res.headers.get('content-type') ?? '').startsWith('text/html'),
    }).toEqual({ label, status: 400, location: null, html: true });
    expect(await grantsOf(browser.email)).toEqual([]);
  });

  test('R12 a replayed decision (same csrf cookie, same body) → 400; one grant only', async () => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback);
    const body = await bodyOf(browser, p);
    const first = await postDecision(browser, body);
    expect(first.status).toBe(303);
    browser.setCookie(OAUTH_COOKIE, p.csrfCookie);
    const replay = await postDecision(browser, body);
    expect({ status: replay.status, location: replay.headers.get('location') }).toEqual({
      status: 400,
      location: null,
    });
    expect((await grantsOf(browser.email)).length).toBe(1);
  });

  test('R12 signed out at the decision → 401, nothing issued', async () => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback);
    const body = await bodyOf(browser, p);
    const stranger = new Session();
    stranger.setCookie(OAUTH_COOKIE, p.csrfCookie);
    const res = await postDecision(stranger, body);
    expect({ status: res.status, location: res.headers.get('location') }).toEqual({
      status: 401,
      location: null,
    });
    expect(await grantsOf(browser.email)).toEqual([]);
  });

  test('R12 deny → 303 to the redirect URI with access_denied, state and iss; no grant', async () => {
    const browser = await Session.newUser();
    const p = await start(browser, loopback);
    const form = parseForm((await consentPage(browser, p)).html);
    const res = await postDecision(browser, formBody(form, 'deny'));
    const { target, query } = callback(res);
    expect({
      status: res.status,
      target,
      error: query.get('error'),
      state: query.get('state'),
      iss: query.get('iss'),
      issCheck: issProblem(query.get('iss')),
      code: query.get('code'),
    }).toEqual({
      status: 303,
      target: LOOPBACK_REDIRECT,
      error: 'access_denied',
      state: p.params.state,
      iss: issuer(),
      issCheck: null,
      code: null,
    });
    expect(await grantsOf(browser.email)).toEqual([]);
  });

  test('R12 R2a write unticked → scope inventory:read; reads work; a write → FORBIDDEN with the insufficient_scope challenge', async () => {
    const browser = await Session.newUser();
    const { tokens } = await connected(browser, { untickWrite: true });
    expect(tokens.scope).toBe('inventory:read');
    const agent = await TokenAgent.connect(tokens.access_token);
    await agent.ok('inventory_summary', {});
    const e = await agent.err('add_items', { items: [{ name: 'Not allowed' }] });
    await agent.close();
    expect({
      code: e.code,
      names: e.message.includes('inventory:write'),
      challenge: e.raw._meta?.['mcp/www_authenticate'],
    }).toEqual({ code: 'FORBIDDEN', names: true, challenge: insufficientScope() });
    expect((await grantsOf(browser.email)).map((g) => g.scopes)).toEqual([['inventory:read']]);
  });
});
