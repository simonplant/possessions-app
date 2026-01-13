import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

// Maximum items allowed per bulk operation (prevents memory exhaustion DoS)
const BULK_OPERATION_LIMIT = 1000;

/**
 * GET /api/trackers/proximity
 * Get nearby trackers (recently detected)
 *
 * Query params:
 * - minutes: Time window in minutes (default: 5, max: 60)
 */
export const GET = withAuth(async (request, { userId }) => {
  const bluetoothService = factory.getBluetoothService();
  const url = new URL(request.url);
  const minutesParam = url.searchParams.get('minutes');
  const minutes = minutesParam ? Math.min(Math.max(1, parseInt(minutesParam, 10)), 60) : 5;

  const nearbyTrackers = await bluetoothService.getNearbyTrackers(userId, minutes);

  return NextResponse.json({ data: nearbyTrackers });
});

/**
 * POST /api/trackers/proximity
 * Update tracker proximity from scan results
 *
 * Body:
 * - devices: Array<{ bleDeviceId: string, rssi: number }>
 */
export const POST = withAuth(async (request, { userId }) => {
  const bluetoothService = factory.getBluetoothService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate devices array
  if (!Array.isArray(body.devices)) {
    return ApiError.badRequest('devices must be an array');
  }

  if (body.devices.length > BULK_OPERATION_LIMIT) {
    return ApiError.badRequest(
      `Bulk operations are limited to ${BULK_OPERATION_LIMIT} items per request`
    );
  }

  const devices = body.devices as Array<{ bleDeviceId?: string; rssi?: number }>;

  // Validate each device entry
  const validDevices: Array<{ bleDeviceId: string; rssi: number }> = [];
  for (const device of devices) {
    if (!device.bleDeviceId || typeof device.bleDeviceId !== 'string') {
      return ApiError.badRequest('Each device must have a bleDeviceId string');
    }
    if (device.rssi === undefined || typeof device.rssi !== 'number') {
      return ApiError.badRequest('Each device must have an rssi number');
    }
    if (device.rssi > 0 || device.rssi < -120) {
      return ApiError.badRequest('RSSI must be between -120 and 0 dBm');
    }
    validDevices.push({ bleDeviceId: device.bleDeviceId, rssi: device.rssi });
  }

  // Batch update proximity
  const updatedCount = await bluetoothService.batchUpdateProximity(userId, validDevices);

  return NextResponse.json({
    success: true,
    updatedCount,
    totalDevices: validDevices.length,
  });
});
