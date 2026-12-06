import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError, logWarning } from '@/lib/error-logger';

/** Auth.js session cookies, chunked or not, with and without the secure prefix. */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

/**
 * POST /api/auth/delete-account `{ confirmation: 'DELETE', password }` (password omitted for
 * OAuth-only accounts): deletes the account and all its data, then ends the session.
 */
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{ confirmation?: unknown; password?: unknown }>(request);
  if (!parsed.success) return parsed.response;
  const { confirmation, password } = parsed.data ?? {};
  if (confirmation !== 'DELETE') return ApiError.badRequest('Type DELETE to confirm');

  const deletion = ServiceFactory.getInstance().getAccountDeletionService();
  if (!(await deletion.isOAuthUser(userId))) {
    if (typeof password !== 'string' || !password) {
      return ApiError.badRequest('Password is required to delete account');
    }
    const verification = await deletion.verifyPassword(userId, password);
    if (!verification.success) {
      return NextResponse.json(
        { error: verification.error || 'Invalid password' },
        { status: 401 }
      );
    }
  }

  logWarning('Account deletion initiated', {
    userId,
    userAction: 'deleteAccount',
    route: '/api/auth/delete-account',
  });
  const result = await deletion.deleteAllUserData(userId);
  if (!result.success) {
    logError(new Error(result.error || 'Account deletion failed'), {
      userId,
      userAction: 'deleteAccount',
      route: '/api/auth/delete-account',
      environment: 'server',
    });
    return ApiError.internal('Failed to delete account. Please try again or contact support.');
  }

  const response = NextResponse.json({ data: { deletedAt: result.deletedAt.toISOString() } });
  for (const { name } of request.cookies.getAll()) {
    if (SESSION_COOKIE.test(name)) {
      response.cookies.set(name, '', {
        path: '/',
        maxAge: 0,
        httpOnly: true,
        sameSite: 'lax',
        secure: name.startsWith('__Secure-'),
      });
    }
  }
  return response;
});
