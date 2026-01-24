/**
 * POST /api/tile/trackers/proximity
 * Update Tile tracker proximity from local BLE scan
 */

import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

const factory = ServiceFactory.getInstance();

/**
 * POST /api/tile/trackers/proximity
 * Update Tile tracker proximity based on BLE scan results
 *
 * Body:
 * - devices: Array<{ bleDeviceId: string; rssi: number }>
 *
 * This allows the app to update proximity data based on
 * local Bluetooth scans, independent of Tile cloud data.
 */
export const POST = withAuth(async (request, { userId }) => {
  const tileService = factory.getTileService();
  const parsed = await parseJsonBody<Record<string, unknown>>(request);
  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate devices array
  if (!Array.isArray(body.devices)) {
    return ApiError.badRequest('devices must be an array');
  }

  // Limit to prevent abuse
  if (body.devices.length > 1000) {
    return ApiError.badRequest('Maximum 1000 devices per request');
  }

  // Validate each device
  for (const device of body.devices) {
    if (typeof device !== 'object' || device === null) {
      return ApiError.badRequest('Each device must be an object');
    }
    if (typeof device.bleDeviceId !== 'string') {
      return ApiError.badRequest('Each device must have a bleDeviceId string');
    }
    if (typeof device.rssi !== 'number' || device.rssi < -120 || device.rssi > 0) {
      return ApiError.badRequest('Each device must have an rssi number between -120 and 0');
    }
  }

  // Update proximity for each device
  let updatedCount = 0;
  for (const device of body.devices as Array<{ bleDeviceId: string; rssi: number }>) {
    const result = await tileService.updateProximityFromScan(
      userId,
      device.bleDeviceId,
      device.rssi
    );
    if (result) updatedCount++;
  }

  return NextResponse.json({
    success: true,
    updatedCount,
    totalDevices: body.devices.length,
  });
});
