import { Session, baseUrl } from '../../support/client';

// R13 sign-in (plan-w4.md, Interface → Consent page: "the sign-in page accepts only a callbackUrl starting
// with one /"). The sign-in page renders client-side (its server HTML carries no form and no redirect), so
// these tests drive the leg a fetch can reach: the credentials sign-in posting `callbackUrl`, as the
// page's form does, and the redirect the server answers with. Off-origin is judged as a browser resolves
// the Location (WHATWG parsing drops tab and newline, so `/\t/evil.com` becomes `//evil.com`).

/** Signs up a fresh account, then posts the credentials sign-in with `callbackUrl`; the raw response. */
async function signInWith(callbackUrl: string): Promise<Response> {
  const s = new Session();
  const email = `e2e-${crypto.randomUUID()}@example.test`;
  const password = 'Corr3ct-Horse-Battery-Staple!';
  const signup = await s.json('/api/auth/signup', 'POST', { email, password, name: 'E2E' });
  if (signup.status !== 201) throw new Error(`signup ${signup.status}: ${await signup.text()}`);
  const csrf = (await (await s.fetch('/api/auth/csrf')).json()) as { csrfToken: string };
  return s.fetch('/api/auth/callback/credentials', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, callbackUrl }),
  });
}

// inferred: Auth.js names this server `localhost` in its redirects while the tests address it as
// 127.0.0.1 (observed: Location http://localhost:3100/…); both are this server on its port.
const app = new URL(baseUrl());
const onThisServer = (loc: string) => {
  const u = new URL(loc, baseUrl());
  return u.protocol === app.protocol && u.port === app.port && ['127.0.0.1', 'localhost'].includes(u.hostname);
};

describe('R13 a hostile callbackUrl never leaves the origin', () => {
  test.each([
    ['tab: /\\t/evil.com', '/\t/evil.com'],
    ['newline: /\\n/evil.com', '/\n/evil.com'],
    ['absolute: https://evil.com', 'https://evil.com'],
    ['protocol-relative: //evil.com', '//evil.com'],
  ])('R13 %s', async (label, callbackUrl) => {
    const login = await signInWith(callbackUrl);
    const loc = login.headers.get('location') ?? '';
    expect({ label, redirect: login.status >= 300 && login.status < 400, onThisServer: onThisServer(loc) }).toEqual({
      label,
      redirect: true,
      onThisServer: true,
    });
  });
});

test('R13 a same-origin callbackUrl is kept with its query', async () => {
  const login = await signInWith('/oauth/consent?request=x');
  const loc = login.headers.get('location') ?? '';
  const back = new URL(loc, baseUrl());
  expect({ status: login.status, onThisServer: onThisServer(loc), path: `${back.pathname}${back.search}` }).toEqual({
    status: 302,
    onThisServer: true,
    path: '/oauth/consent?request=x',
  });
});
