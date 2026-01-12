/**
 * DELETE /api/auth/delete-account
 *
 * K4-001: Account deletion - Delete all data
 *
 * Permanently deletes user account and all associated data.
 * Requires password confirmation for credentials-based accounts.
 */

import { NextResponse } from 'next/server';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError, logWarning } from '@/lib/error-logger';

interface DeleteAccountRequest {
  password?: string;
}

/**
 * DELETE /api/auth/delete-account
 * Permanently deletes user account and all data
 */
export const DELETE = withAuth(async (request, { userId, session }) => {
  const factory = ServiceFactory.getInstance();
  const deletionService = factory.getAccountDeletionService();

  try {
    // Parse request body for password
    const parsed = await parseJsonBody<DeleteAccountRequest>(request);
    const password = parsed.success ? parsed.data.password : undefined;

    // Check if user is OAuth-only or credentials-based
    const isOAuth = await deletionService.isOAuthUser(userId);

    // For credentials-based accounts, password is required
    if (!isOAuth) {
      if (!password) {
        return ApiError.badRequest('Password is required to delete account');
      }

      // Verify password
      const verification = await deletionService.verifyPassword(userId, password);
      if (!verification.success) {
        return NextResponse.json(
          { error: verification.error || 'Invalid password' },
          { status: 401 }
        );
      }
    }

    // Log the deletion action with actor and timestamp
    logWarning('Account deletion initiated', {
      userId,
      userAction: 'deleteAccount',
      route: '/api/auth/delete-account',
      metadata: { actor: session.user?.email || userId },
    });

    // Delete all user data
    const result = await deletionService.deleteAllUserData(userId);

    if (!result.success) {
      logError(new Error(result.error || 'Account deletion failed'), {
        userId,
        userAction: 'deleteAccount',
        route: '/api/auth/delete-account',
        environment: 'server',
      });

      return ApiError.internal('Failed to delete account. Please try again or contact support.');
    }

    // Log successful deletion
    logWarning('Account deleted successfully', {
      userId,
      userAction: 'deleteAccount',
      route: '/api/auth/delete-account',
      metadata: {
        actor: session.user?.email || userId,
        deletedAt: result.deletedAt.toISOString(),
        tablesCleared: result.tablesCleared,
        stripeCustomerDeleted: result.stripeCustomerDeleted,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Account deleted successfully',
      deletedAt: result.deletedAt.toISOString(),
    });
  } catch (error) {
    logError(error, {
      userId,
      userAction: 'deleteAccount',
      route: '/api/auth/delete-account',
      environment: 'server',
    });

    return ApiError.internal('An error occurred while deleting your account');
  }
});
