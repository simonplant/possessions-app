import { NextRequest, NextResponse } from 'next/server';
import { withAuth, ApiError } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import { z } from 'zod';

/**
 * Sync Conflicts API
 * L2-001: Sync conflict resolution - Handle merge conflicts
 *
 * POST /api/sync/conflicts - Resolve a sync conflict
 * Applies the chosen version to the database.
 */

const resolveConflictSchema = z.object({
  entityType: z.enum(['item', 'container', 'location', 'building']),
  entityId: z.string().uuid(),
  resolution: z.enum(['local', 'cloud']),
  localVersion: z.record(z.string(), z.unknown()),
  cloudVersion: z.record(z.string(), z.unknown()),
  localTimestamp: z.string().datetime(),
  cloudTimestamp: z.string().datetime(),
});

export const POST = withAuth(async (request: NextRequest, { userId }) => {
  try {
    const body = await request.json();
    const parsed = resolveConflictSchema.safeParse(body);

    if (!parsed.success) {
      const errorFields = parsed.error.issues.map((issue) => issue.path.join('.'));
      return ApiError.badRequest('Invalid request body', errorFields);
    }

    const { entityType, entityId, resolution, localVersion, cloudVersion, localTimestamp, cloudTimestamp } = parsed.data;

    const factory = ServiceFactory.getInstance();
    const inventoryService = factory.getInventoryService();

    // Get the chosen version
    const chosenVersion = resolution === 'local' ? localVersion : cloudVersion;

    // Apply the resolution based on entity type
    switch (entityType) {
      case 'item': {
        // Update the item with the chosen version
        const updateData: Record<string, unknown> = {};
        const allowedFields = ['name', 'description', 'category', 'state', 'quantity', 'estimatedValue', 'notes'];
        for (const field of allowedFields) {
          if (field in chosenVersion) {
            updateData[field] = chosenVersion[field];
          }
        }

        if (Object.keys(updateData).length > 0) {
          await inventoryService.updateItem(entityId, updateData);
        }
        break;
      }

      case 'container': {
        const updateData: Record<string, unknown> = {};
        const allowedFields = ['name', 'description', 'containerType', 'isSealed'];
        for (const field of allowedFields) {
          if (field in chosenVersion) {
            updateData[field] = chosenVersion[field];
          }
        }

        if (Object.keys(updateData).length > 0) {
          await inventoryService.updateContainer(entityId, updateData);
        }
        break;
      }

      case 'location': {
        const updateData: Record<string, unknown> = {};
        const allowedFields = ['name', 'description', 'locationType'];
        for (const field of allowedFields) {
          if (field in chosenVersion) {
            updateData[field] = chosenVersion[field];
          }
        }

        if (Object.keys(updateData).length > 0) {
          await inventoryService.updateLocation(entityId, updateData);
        }
        break;
      }

      case 'building': {
        const updateData: Record<string, unknown> = {};
        const allowedFields = ['name', 'address', 'type'];
        for (const field of allowedFields) {
          if (field in chosenVersion) {
            updateData[field] = chosenVersion[field];
          }
        }

        if (Object.keys(updateData).length > 0) {
          await inventoryService.updateBuilding(entityId, updateData);
        }
        break;
      }
    }

    // For items, we can also log this as a history event
    if (entityType === 'item') {
      try {
        const historyService = factory.getHistoryService();
        await historyService.recordEvent({
          itemId: entityId,
          eventType: 'updated',
          actorId: userId,
          metadata: {
            source: 'conflict_resolution',
            resolution,
            localTimestamp,
            cloudTimestamp,
          },
        });
      } catch {
        // Log but don't fail - the update succeeded
        console.warn('Failed to record conflict resolution in history');
      }
    }

    return NextResponse.json({
      success: true,
      message: `Conflict resolved using ${resolution} version`,
      entityType,
      entityId,
      resolution,
    });
  } catch (error) {
    logError(error, {
      userId,
      route: '/api/sync/conflicts',
      userAction: 'resolveConflict',
    });
    return ApiError.internal('Failed to resolve conflict');
  }
});
