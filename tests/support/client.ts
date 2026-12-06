/** HTTP client for e2e tests: signs up and signs in through the real Auth.js routes, keeping cookies. */
export const baseUrl = () => {
  const url = process.env.E2E_BASE_URL;
  if (!url) throw new Error('E2E_BASE_URL unset: run through jest.e2e.config.mjs');
  return url;
};

/** The password every `Session.signUp` account is created with. */
export const PASSWORD = 'Corr3ct-Horse-Battery-Staple!';

export class Session {
  private cookies = new Map<string, string>();
  /** The signed-in account's email, once `signUp` ran. */
  email = '';
  // Every session connects from 127.0.0.1; a per-session forwarded address keeps each user in its own
  // rate-limit bucket, as distinct browsers would be.
  private readonly clientIp = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

  private store(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
  }

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('x-forwarded-for', this.clientIp);
    if (this.cookies.size) {
      headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    }
    const res = await fetch(`${baseUrl()}${path}`, { ...init, headers, redirect: 'manual' });
    this.store(res);
    return res;
  }

  json(path: string, method: string, body: unknown) {
    return this.fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** Sets a cookie as a browser holding it would send it. */
  setCookie(name: string, value: string) {
    this.cookies.set(name, value);
  }

  /** The forwarded address this session sends. */
  get ip(): string {
    return this.clientIp;
  }

  /**
   * Creates an account and signs this session in, keeping the cookies it already holds. With
   * `callbackUrl`, the credentials form posts it as Auth.js does; returns the sign-in response.
   */
  async signUp(callbackUrl?: string): Promise<{ email: string; login: Response }> {
    const email = `e2e-${crypto.randomUUID()}@example.test`;
    const password = PASSWORD;
    const signup = await this.json('/api/auth/signup', 'POST', { email, password, name: 'E2E' });
    if (signup.status !== 201) throw new Error(`signup ${signup.status}: ${await signup.text()}`);
    const login = await this.signIn(email, callbackUrl);
    return { email, login };
  }

  /** Signs this session in to an existing account (three `/api/auth/*` requests). */
  async signIn(email: string, callbackUrl?: string): Promise<Response> {
    const password = PASSWORD;
    const csrf = (await (await this.fetch('/api/auth/csrf')).json()) as { csrfToken: string };
    const login = await this.fetch('/api/auth/callback/credentials', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        csrfToken: csrf.csrfToken,
        email,
        password,
        ...(callbackUrl ? { callbackUrl } : {}),
      }),
    });
    if (login.status !== 302) throw new Error(`login ${login.status}`);
    const me = (await (await this.fetch('/api/auth/session')).json()) as {
      user?: { email?: string };
    };
    if (me.user?.email !== email) throw new Error('login did not establish a session');
    this.email = email;
    return login;
  }

  /** A second browser replaying this session's cookies as they are now, from its own address. */
  copy(): Session {
    const s = new Session();
    for (const [k, v] of this.cookies) s.cookies.set(k, v);
    s.email = this.email;
    return s;
  }

  /** Creates a fresh account and signs in. */
  static async newUser(): Promise<Session> {
    const s = new Session();
    await s.signUp();
    return s;
  }
}

export const fakeAnthropic = {
  async reply(text: string) {
    await fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/replies`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  },
  async requests(): Promise<Array<Record<string, unknown>>> {
    return (await fetch(`${process.env.FAKE_ANTHROPIC_URL}/__fake/requests`)).json();
  },
};
