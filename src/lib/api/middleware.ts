import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { Session } from 'next-auth';
import { logError } from '@/lib/error-logger';
import { DomainError } from '@/domain/errors';
import { appUrl } from '@/mcp/present';

/** Session authentication, the CSRF Origin check and error mapping for the web app's JSON routes. */

type AuthenticatedContext = {
  session: Session;
  userId: string;
};

type AuthenticatedHandler<T = unknown> = (
  request: NextRequest,
  context: AuthenticatedContext,
  params?: T
) => Promise<NextResponse>;

export const ApiError = {
  unauthorized: () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),

  forbidden: (message: string) =>
    NextResponse.json({ error: message, code: 'FORBIDDEN' }, { status: 403 }),

  notFound: (resource = 'Resource') =>
    NextResponse.json({ error: `${resource} not found` }, { status: 404 }),

  badRequest: (message = 'Bad request', fields?: string[]) =>
    NextResponse.json({ error: message, ...(fields && { fields }) }, { status: 400 }),

  internal: (message = 'Internal server error') =>
    NextResponse.json({ error: message }, { status: 500 }),
};

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * The origin the client addressed: scheme plus its Host header. A request built in process has no Host; its
 * own URL then serves, read unnormalised (`request.url` and `nextUrl` rewrite 127.0.0.1 to localhost).
 */
function addressedOrigin(request: NextRequest): string {
  const raw = new URL(rawUrl(request));
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || raw.protocol.slice(0, -1);
  return `${proto}://${request.headers.get('host') ?? raw.host}`;
}

function rawUrl(request: NextRequest): string {
  try {
    return Object.getOwnPropertyDescriptor(Request.prototype, 'url')!.get!.call(request) as string;
  } catch {
    return request.url;
  }
}

/** R13 CSRF: a state-changing request whose Origin is present and not the app's. */
export function foreignOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (SAFE_METHODS.includes(request.method) || origin === null) return false;
  // The app's configured origin, or the origin the browser addressed (a cross-site page cannot set Host).
  return origin !== new URL(appUrl()).origin && origin !== addressedOrigin(request);
}

/**
 * A route handler for the signed-in user: 403 FORBIDDEN for a foreign Origin on a write (R13), 401
 * without a session, a thrown DomainError as 400/404/409, anything else logged and 500.
 */
export function withAuth<T = unknown>(
  handler: AuthenticatedHandler<T>
): (request: NextRequest, context?: { params?: Promise<T> }) => Promise<NextResponse> {
  return async (request: NextRequest, context?: { params?: Promise<T> }) => {
    if (foreignOrigin(request)) return ApiError.forbidden('cross-origin request refused');
    let userId: string | undefined;
    try {
      const session = await auth();
      if (!session?.user?.id) return ApiError.unauthorized();
      userId = session.user.id;
      const params = context?.params ? await context.params : undefined;
      return await handler(request, { session, userId }, params);
    } catch (error) {
      if (error instanceof DomainError) return domainErrorResponse(error);
      logError(error, {
        userId,
        userAction: `API ${request.method}`,
        route: request.nextUrl.pathname,
        environment: 'server',
        metadata: { method: request.method, path: request.nextUrl.pathname },
      });
      return ApiError.internal();
    }
  };
}

const DOMAIN_STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, CONFLICT: 409 } as const;

/** A DomainError as `{ error, code, field? }` with 400, 404 or 409. */
export function domainErrorResponse(error: DomainError): NextResponse {
  return NextResponse.json(
    { error: error.message, code: error.code, ...(error.field && { field: error.field }) },
    { status: DOMAIN_STATUS[error.code] }
  );
}

/** The request body as JSON, or a 400 response. */
export async function parseJsonBody<T>(
  request: NextRequest
): Promise<{ success: true; data: T } | { success: false; response: NextResponse }> {
  try {
    const data = await request.json();
    return { success: true, data: data as T };
  } catch {
    return { success: false, response: ApiError.badRequest('Invalid JSON body') };
  }
}

export { isValidUUID } from '@/lib/uuid-validation';
