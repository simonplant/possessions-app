/**
 * `next/headers` for route handlers dispatched in process (no Next request scope): `headers()` and
 * `cookies()` read the request set with `setRequest`; `cookies().set/delete` are recorded in `written`.
 * A test file installs it with
 *   jest.mock('next/headers', () => jest.requireActual('../../support/next-headers-fake'));
 */
const actual = jest.requireActual<Record<string, unknown>>('next/headers');

let current = new Headers();

export type WrittenCookie = { name: string; value: string; options: Record<string, unknown> };
export const written: WrittenCookie[] = [];

export function setRequest(req: Request) {
  current = new Headers(req.headers);
  written.length = 0;
}

export const draftMode = actual.draftMode;

export async function headers() {
  return current;
}

export async function cookies() {
  const pairs = (current.get('cookie') ?? '')
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)] as const);
  const record = (name: string, value: string, options: Record<string, unknown> = {}) =>
    void written.push({ name, value, options });
  return {
    get: (name: string) => {
      const hit = pairs.find(([k]) => k === name);
      return hit ? { name, value: hit[1] } : undefined;
    },
    getAll: () => pairs.map(([name, value]) => ({ name, value })),
    has: (name: string) => pairs.some(([k]) => k === name),
    set: (
      a: string | { name: string; value: string; [k: string]: unknown },
      value?: string,
      options?: Record<string, unknown>
    ) => (typeof a === 'string' ? record(a, value ?? '', options) : record(a.name, a.value, a)),
    delete: (name: string) => record(name, '', { maxAge: 0 }),
  };
}
