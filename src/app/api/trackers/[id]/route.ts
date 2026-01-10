import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { TrackerType } from '@/db/schema/trackers';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

/**
 * GET /api/trackers/[id]
 * Get a specific tracker by ID
 */
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const bluetoothService = factory.getBluetoothService();

  const tracker = await bluetoothService.getTracker(userId, params!.id);

  if (!tracker) {
    return ApiError.notFound('Tracker');
  }

  return NextResponse.json({ data: tracker });
});

/**
 * PUT /api/trackers/[id]
 * Update a tracker
 *
 * Body:
 * - name?: string
 * - type?: TrackerType
 * - itemId?: string | null
 * - containerId?: string | null
 * - notes?: string | null
 */
export const PUT = withAuth<RouteParams>(async (request, { userId }, params) => {
  const bluetoothService = factory.getBluetoothService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate tracker type if provided
  if (body.type !== undefined) {
    const validTypes = Object.values(TrackerType);
    if (!validTypes.includes(body.type as TrackerType)) {
      return ApiError.badRequest(`Invalid tracker type. Must be one of: ${validTypes.join(', ')}`);
    }
  }

  // Validate that not linking to both item and container
  if (body.itemId && body.containerId) {
    return ApiError.badRequest('Tracker can only be linked to an item OR a container, not both');
  }

  const tracker = await bluetoothService.updateTracker(userId, params!.id, {
    name: body.name as string | undefined,
    type: body.type as TrackerType | undefined,
    itemId: body.itemId as string | null | undefined,
    containerId: body.containerId as string | null | undefined,
    notes: body.notes as string | null | undefined,
  });

  if (!tracker) {
    return ApiError.notFound('Tracker');
  }

  return NextResponse.json({ data: tracker });
});

/**
 * DELETE /api/trackers/[id]
 * Delete a tracker
 */
export const DELETE = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const bluetoothService = factory.getBluetoothService();

  const deleted = await bluetoothService.deleteTracker(userId, params!.id);

  if (!deleted) {
    return ApiError.notFound('Tracker');
  }

  return NextResponse.json({ success: true });
});
