/**
 * GET /api/auth/is-oauth
 *
 * Checks if the authenticated user is using OAuth (no password set)
 * Used to determine if password is required for account deletion
 */

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';

/**
 * GET /api/auth/is-oauth
 * Returns whether the user is OAuth-only (no password set)
 */
export const GET = withAuth(async (_request, { userId }) => {
  const factory = ServiceFactory.getInstance();
  const deletionService = factory.getAccountDeletionService();

  const isOAuth = await deletionService.isOAuthUser(userId);

  return NextResponse.json({ isOAuth });
});
