import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { TrackerType } from '@/db/schema/trackers';

const factory = ServiceFactory.getInstance();

/**
 * GET /api/trackers
 * Get all trackers for the current user
 *
 * Query params:
 * - itemId: Filter by linked item
 * - containerId: Filter by linked container
 */
export const GET = withAuth(async (request, { userId }) => {
  const bluetoothService = factory.getBluetoothService();
  const url = new URL(request.url);
  const itemId = url.searchParams.get('itemId');
  const containerId = url.searchParams.get('containerId');

  let trackers;
  if (itemId) {
    trackers = await bluetoothService.getTrackersForItem(userId, itemId);
  } else if (containerId) {
    trackers = await bluetoothService.getTrackersForContainer(userId, containerId);
  } else {
    trackers = await bluetoothService.getTrackers(userId);
  }

  return NextResponse.json({ data: trackers });
});

/**
 * POST /api/trackers
 * Create a new tracker
 *
 * Body:
 * - name: string (required)
 * - type: TrackerType (required)
 * - bleDeviceId: string (required)
 * - manufacturerId?: string
 * - itemId?: string
 * - containerId?: string
 * - notes?: string
 */
export const POST = withAuth(async (request, { userId }) => {
  const bluetoothService = factory.getBluetoothService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.name || typeof body.name !== 'string') {
    return ApiError.badRequest('Name is required');
  }
  if (!body.bleDeviceId || typeof body.bleDeviceId !== 'string') {
    return ApiError.badRequest('BLE device ID is required');
  }
  if (!body.type || typeof body.type !== 'string') {
    return ApiError.badRequest('Tracker type is required');
  }

  // Validate tracker type
  const validTypes = Object.values(TrackerType);
  if (!validTypes.includes(body.type as TrackerType)) {
    return ApiError.badRequest(`Invalid tracker type. Must be one of: ${validTypes.join(', ')}`);
  }

  // Validate that not linking to both item and container
  if (body.itemId && body.containerId) {
    return ApiError.badRequest('Tracker can only be linked to an item OR a container, not both');
  }

  try {
    const tracker = await bluetoothService.createTracker(userId, {
      name: body.name,
      type: body.type as TrackerType,
      bleDeviceId: body.bleDeviceId,
      manufacturerId: body.manufacturerId as string | undefined,
      itemId: body.itemId as string | undefined,
      containerId: body.containerId as string | undefined,
      notes: body.notes as string | undefined,
    });

    return NextResponse.json({ data: tracker }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
});
