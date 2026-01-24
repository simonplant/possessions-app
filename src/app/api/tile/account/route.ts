/**
 * GET /api/tile/account
 * Get Tile account linking status
 *
 * DELETE /api/tile/account
 * Unlink Tile account
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/tile/account
 * Get current Tile account linking status
 */
export const GET = withAuth(async (_request, { userId }) => {
  const tileService = factory.getTileService();
  const status = await tileService.getAccountStatus(userId);

  return NextResponse.json({ data: status });
});

/**
 * DELETE /api/tile/account
 * Unlink Tile account from user
 */
export const DELETE = withAuth(async (_request, { userId }) => {
  const tileService = factory.getTileService();
  const success = await tileService.unlinkAccount(userId);

  if (!success) {
    return NextResponse.json({ error: 'Failed to unlink Tile account' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
});
