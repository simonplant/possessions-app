/**
 * GET /api/tile/trackers
 * Get all Tile trackers for user
 *
 * POST /api/tile/trackers
 * Create a new Tile tracker from a discovered device
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/tile/trackers
 * Get all Tile trackers for the current user
 *
 * Query params:
 * - itemId: Filter by linked item
 * - containerId: Filter by linked container
 */
export const GET = withAuth(async (request, { userId }) => {
  const tileService = factory.getTileService();
  const url = new URL(request.url);
  const itemId = url.searchParams.get('itemId');
  const containerId = url.searchParams.get('containerId');

  let trackers;
  if (itemId) {
    trackers = await tileService.getTrackersForItem(userId, itemId);
  } else if (containerId) {
    trackers = await tileService.getTrackersForContainer(userId, containerId);
  } else {
    trackers = await tileService.getTileTrackers(userId);
  }

  return NextResponse.json({ data: trackers });
});

/**
 * POST /api/tile/trackers
 * Create a new Tile tracker
 *
 * Body:
 * - tileId: string (required) - Tile device ID from discovery
 * - name: string (required) - User-friendly name
 * - bleAddress: string (required) - Bluetooth MAC address
 * - itemId?: string - Link to item
 * - containerId?: string - Link to container
 * - notes?: string
 */
export const POST = withAuth(async (request, { userId }) => {
  const tileService = factory.getTileService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.tileId || typeof body.tileId !== 'string') {
    return ApiError.badRequest('Tile ID is required');
  }
  if (!body.name || typeof body.name !== 'string') {
    return ApiError.badRequest('Name is required');
  }
  if (!body.bleAddress || typeof body.bleAddress !== 'string') {
    return ApiError.badRequest('Bluetooth address is required');
  }

  // Validate that not linking to both item and container
  if (body.itemId && body.containerId) {
    return ApiError.badRequest('Tracker can only be linked to an item OR a container, not both');
  }

  try {
    const tracker = await tileService.createTracker(userId, {
      tileId: body.tileId,
      name: body.name,
      bleAddress: body.bleAddress,
      itemId: body.itemId as string | undefined,
      containerId: body.containerId as string | undefined,
      notes: body.notes as string | undefined,
    });

    return NextResponse.json({ data: tracker }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already')) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
});
