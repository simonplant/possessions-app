import { format } from 'node:util';
import { NextRequest } from 'next/server';
import { createElement, type FunctionComponent } from 'react';
import { renderToReadableStream } from 'react-dom/server';
import { APP } from './oauth-inproc';
import { setRequest } from './next-headers-fake';
import { photoForm, type Photo } from './links';
import { pageText } from './web';

/**
 * The W6 token and Settings routes in process (plan-w6.md, Files). `jest.requireActual` with a literal
 * keeps each route in Jest's graph, so Stryker's related-test selection reaches src/services/links and
 * src/domain/captures. Test files that use these mock `next/headers` with tests/support/next-headers-fake.
 */
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<Method, Handler>>;

const ROUTES = {
  capture: () => jest.requireActual<RouteModule>('@/app/api/capture/[token]/route'),
  file: () => jest.requireActual<RouteModule>('@/app/api/v/[token]/files/[fileId]/route'),
  viewLinks: () => jest.requireActual<RouteModule>('@/app/api/view-links/route'),
  viewLink: () => jest.requireActual<RouteModule>('@/app/api/view-links/[id]/route'),
};
export type LinkRoute = keyof typeof ROUTES;

export async function callRoute(
  name: LinkRoute,
  method: Method,
  path: string,
  params: Record<string, string>,
  init: { headers?: Record<string, string>; body?: FormData | string } = {}
): Promise<Response> {
  const req = new NextRequest(new URL(path, APP), { method, headers: init.headers, body: init.body });
  setRequest(req);
  const handler = ROUTES[name]()[method];
  if (!handler) throw new Error(`${name} route exports no ${method}`);
  return handler(req, { params: Promise.resolve(params) });
}

export type Answer = { status: number; body: Record<string, unknown>; text: string };
export async function answer(res: Response): Promise<Answer> {
  const text = await res.text();
  try {
    return { status: res.status, body: JSON.parse(text) as Record<string, unknown>, text };
  } catch {
    return { status: res.status, body: {}, text };
  }
}

/** `POST /api/capture/<token>` with multipart `photo` fields, from the app's own origin. */
export const uploadInproc = async (token: string, photos: Photo[], extra: Record<string, string> = {}) =>
  answer(
    await callRoute('capture', 'POST', `/api/capture/${token}`, { token }, {
      headers: { origin: new URL(APP).origin },
      body: photoForm(photos, extra),
    })
  );

/** `GET /api/v/<token>/files/<fileId>` (`?thumbnail=1` when `thumb`). */
export const fileInproc = async (token: string, fileId: string, thumb = false) =>
  callRoute('file', 'GET', `/api/v/${token}/files/${fileId}${thumb ? '?thumbnail=1' : ''}`, { token, fileId });

// ---- Pages ---------------------------------------------------------------------------------------

/**
 * The W6 screens in process: the page's server component rendered by React's server renderer, with
 * `next/headers` reading the request set here. A test file that renders a screen holding a client
 * component that calls `useRouter` also mocks `next/navigation`'s `useRouter` (no app router in Jest).
 * `notFound()` → 404; `redirect()` → 307 with its target.
 */
type PageModule = { default: unknown };
const PAGES = {
  settings: () => jest.requireActual<PageModule>('@/app/(app)/settings/page'),
  capture: () => jest.requireActual<PageModule>('@/app/capture/[token]/page'),
};
export type Screen = { status: number; html: string; text: string; location: string | null };

export async function renderPage(
  name: keyof typeof PAGES,
  path: string,
  props: Record<string, unknown> = {},
  headers: Record<string, string> = {}
): Promise<Screen> {
  setRequest(new NextRequest(new URL(path, APP), { headers }));
  const errors: unknown[] = [];
  const component = PAGES[name]().default as FunctionComponent<Record<string, unknown>>;
  try {
    const stream = await renderToReadableStream(createElement(component, props), {
      onError: (e) => void errors.push(e),
    });
    await stream.allReady;
    const html = await new Response(stream).text();
    if (errors.length > 0) throw errors[0];
    return { status: 200, html, text: pageText(html), location: null };
  } catch (e) {
    const digest = (e as { digest?: unknown }).digest;
    if (digest === 'NEXT_HTTP_ERROR_FALLBACK;404') return { status: 404, html: '', text: '', location: null };
    if (typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT')) {
      return { status: 307, html: '', text: '', location: digest.split(';')[2] ?? null };
    }
    throw e;
  }
}

/** The Capture screen for `token`, as `/capture/<token>` renders it. */
export const capturePage = (token: string) =>
  renderPage('capture', `/capture/${token}`, { params: Promise.resolve({ token }), searchParams: Promise.resolve({}) });

// ---- Logs ----------------------------------------------------------------------------------------

/** Every line written to console or stdout/stderr while `run` executes (the in-process server log). */
export async function logged<T>(run: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const push = (s: unknown) => void lines.push(...String(s).split('\n').filter((l) => l.length > 0));
  const spies: jest.SpyInstance[] = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    jest.spyOn(console, m).mockImplementation((...a: unknown[]) => push(format(...a)))
  );
  for (const stream of [process.stdout, process.stderr]) {
    spies.push(
      jest.spyOn(stream, 'write').mockImplementation(((chunk: unknown) => {
        push(Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk);
        return true;
      }) as unknown as typeof stream.write)
    );
  }
  try {
    return { result: await run(), lines };
  } finally {
    for (const s of spies) s.mockRestore();
  }
}

// inferred: a successful upload answers 200 or 201.
export const accepted = (status: number) => status === 200 || status === 201;
