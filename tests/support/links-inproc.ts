import { NextRequest } from 'next/server';
import { APP } from './oauth-inproc';
import { setRequest } from './next-headers-fake';
import { photoForm, type Photo } from './links';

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

/** `GET /api/v/<token>/files/<fileId>`. */
export const fileInproc = async (token: string, fileId: string) =>
  callRoute('file', 'GET', `/api/v/${token}/files/${fileId}`, { token, fileId });

// inferred: a successful upload answers 200 or 201.
export const accepted = (status: number) => status === 200 || status === 201;
