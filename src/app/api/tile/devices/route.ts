/**
 * GET /api/tile/devices
 * Discover Tile devices from user's linked Tile account
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/tile/devices
 * Get all Tile devices from user's linked Tile account
 *
 * Returns empty array if Tile account is not linked
 */
export const GET = withAuth(async (_request, { userId }) => {
  const tileService = factory.getTileService();
  const devices = await tileService.discoverDevices(userId);

  return NextResponse.json({ data: devices });
});
