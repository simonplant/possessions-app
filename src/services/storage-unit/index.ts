import { eq, and } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { locations, areas, items, containers, LocationType } from '@/db/schema';
import { HistoryService } from '@/services/history';

/**
 * StorageUnitService
 *
 * Handles storage unit specific operations including:
 * - Creating storage units with facility info
 * - Managing zones within storage units
 * - Storage-specific workflows (deposit, retrieve)
 * - Storage unit dashboard data
 *
 * A3-001: Storage unit location - Create and manage storage units
 */
export class StorageUnitService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Create a new storage unit
   */
  async createStorageUnit(params: {
    userId: string;
    name: string;
    facilityName?: string;
    unitNumber?: string;
    address?: string;
    accessCode?: string;
    notes?: string;
    monthlyCost?: string;
    costStartDate?: string;
  }) {
    const [storageUnit] = await this.db
      .insert(locations)
      .values({
        userId: params.userId,
        name: params.name,
        type: LocationType.STORAGE_UNIT,
        facilityName: params.facilityName,
        unitNumber: params.unitNumber,
        address: params.address,
        accessCode: params.accessCode,
        notes: params.notes,
        monthlyCost: params.monthlyCost,
        costStartDate: params.costStartDate,
      })
      .returning();

    return storageUnit;
  }

  /**
   * Get storage unit by ID with all related data
   */
  async getStorageUnit(id: string, userId: string) {
    const storageUnit = await this.db.query.locations.findFirst({
      where: and(eq(locations.id, id), eq(locations.userId, userId)),
      with: {
        areas: true,
        containers: true,
        items: true,
      },
    });

    if (!storageUnit || storageUnit.type !== LocationType.STORAGE_UNIT) {
      return null;
    }

    return storageUnit;
  }

  /**
   * Get all storage units for a user
   */
  async getUserStorageUnits(userId: string) {
    return await this.db.query.locations.findMany({
      where: and(eq(locations.userId, userId), eq(locations.type, LocationType.STORAGE_UNIT)),
      with: {
        areas: true,
      },
    });
  }

  /**
   * Update storage unit
   */
  async updateStorageUnit(
    id: string,
    userId: string,
    data: {
      name?: string;
      facilityName?: string;
      unitNumber?: string;
      address?: string;
      accessCode?: string;
      notes?: string;
      monthlyCost?: string;
      costStartDate?: string;
    }
  ) {
    const existing = await this.getStorageUnit(id, userId);
    if (!existing) {
      throw new Error('Storage unit not found');
    }

    const [updated] = await this.db
      .update(locations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(locations.id, id))
      .returning();

    return updated;
  }

  /**
   * Delete storage unit (if empty)
   */
  async deleteStorageUnit(id: string, userId: string) {
    const storageUnit = await this.getStorageUnit(id, userId);
    if (!storageUnit) {
      throw new Error('Storage unit not found');
    }

    // Check for items and containers
    if (storageUnit.items && storageUnit.items.length > 0) {
      throw new Error(`Cannot delete storage unit with ${storageUnit.items.length} item(s)`);
    }
    if (storageUnit.containers && storageUnit.containers.length > 0) {
      throw new Error(
        `Cannot delete storage unit with ${storageUnit.containers.length} container(s)`
      );
    }

    await this.db.delete(locations).where(eq(locations.id, id));
    return { success: true };
  }

  // ========================================
  // Zone Management (Areas within storage units)
  // ========================================

  /**
   * Create a zone within a storage unit
   * Zones are specialized areas for storage units (shelves, rows, sections)
   */
  async createZone(params: {
    storageUnitId: string;
    userId: string;
    name: string;
    type?: 'shelf' | 'row' | 'section' | 'zone' | 'other';
    description?: string;
    floor?: string;
  }) {
    // Verify storage unit exists and belongs to user
    const storageUnit = await this.getStorageUnit(params.storageUnitId, params.userId);
    if (!storageUnit) {
      throw new Error('Storage unit not found');
    }

    const [zone] = await this.db
      .insert(areas)
      .values({
        locationId: params.storageUnitId,
        name: params.name,
        type: params.type || 'zone',
        description: params.description,
        floor: params.floor,
      })
      .returning();

    return zone;
  }

  /**
   * Get all zones in a storage unit
   */
  async getStorageUnitZones(storageUnitId: string, userId: string) {
    // Verify ownership
    const storageUnit = await this.getStorageUnit(storageUnitId, userId);
    if (!storageUnit) {
      throw new Error('Storage unit not found');
    }

    return await this.db.query.areas.findMany({
      where: eq(areas.locationId, storageUnitId),
      with: {
        containers: true,
        items: true,
      },
    });
  }

  /**
   * Update a zone
   */
  async updateZone(
    zoneId: string,
    userId: string,
    data: {
      name?: string;
      type?: string;
      description?: string;
      floor?: string;
    }
  ) {
    // Get the zone and verify ownership via parent location
    const zone = await this.db.query.areas.findFirst({
      where: eq(areas.id, zoneId),
      with: {
        location: true,
      },
    });

    if (!zone || zone.location?.userId !== userId) {
      throw new Error('Zone not found');
    }

    const [updated] = await this.db
      .update(areas)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(areas.id, zoneId))
      .returning();

    return updated;
  }

  /**
   * Delete a zone (if empty)
   */
  async deleteZone(zoneId: string, userId: string) {
    const zone = await this.db.query.areas.findFirst({
      where: eq(areas.id, zoneId),
      with: {
        location: true,
        items: true,
        containers: true,
      },
    });

    if (!zone || zone.location?.userId !== userId) {
      throw new Error('Zone not found');
    }

    if (zone.items && zone.items.length > 0) {
      throw new Error(`Cannot delete zone with ${zone.items.length} item(s)`);
    }
    if (zone.containers && zone.containers.length > 0) {
      throw new Error(`Cannot delete zone with ${zone.containers.length} container(s)`);
    }

    await this.db.delete(areas).where(eq(areas.id, zoneId));
    return { success: true };
  }

  // ========================================
  // Storage Workflows (Deposit/Retrieve)
  // ========================================

  /**
   * Deposit item into storage unit
   * Changes item state to STORED and moves to storage unit location
   */
  async depositItem(params: {
    itemId: string;
    storageUnitId: string;
    zoneId?: string;
    containerId?: string;
    actorId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }) {
    // Get item
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, params.itemId),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    // Record history event
    await this.historyService.recordEvent({
      itemId: params.itemId,
      eventType: 'moved',
      actorId: params.actorId,
      fromLocationId: item.currentLocationId || undefined,
      fromAreaId: item.currentAreaId || undefined,
      fromContainerId: item.currentContainerId || undefined,
      toLocationId: params.storageUnitId,
      toAreaId: params.zoneId,
      toContainerId: params.containerId,
      previousState: item.state || 'ACTIVE',
      newState: 'STORED',
      evidencePhotoUrl: params.evidencePhotoUrl,
      metadata: { workflow: 'deposit' },
      notes: params.notes,
    });

    // Update item
    const [updated] = await this.db
      .update(items)
      .set({
        currentLocationId: params.storageUnitId,
        currentAreaId: params.zoneId || null,
        currentContainerId: params.containerId || null,
        state: 'STORED',
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    return updated;
  }

  /**
   * Deposit multiple containers into a storage unit
   * G2-001: Deposit workflow - Track what went in and where placed
   *
   * This method:
   * 1. Moves each container to the storage unit (and optional zone)
   * 2. Updates all items in those containers to STORED state
   * 3. Records history events for each item with deposit timestamp
   */
  async depositContainers(params: {
    storageUnitId: string;
    containers: Array<{ containerId: string; zoneId?: string }>;
    actorId: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<{
    totalContainers: number;
    totalItemsUpdated: number;
    deposited: Array<{
      containerId: string;
      containerName: string;
      zoneId?: string;
      itemCount: number;
    }>;
    depositedAt: string;
  }> {
    const depositedAt = new Date();
    const deposited: Array<{
      containerId: string;
      containerName: string;
      zoneId?: string;
      itemCount: number;
    }> = [];
    let totalItemsUpdated = 0;

    for (const assignment of params.containers) {
      // Get container with its items
      const container = await this.db.query.containers.findFirst({
        where: eq(containers.id, assignment.containerId),
        with: {
          items: true,
        },
      });

      if (!container) {
        throw new Error(`Container ${assignment.containerId} not found`);
      }

      const containerItems = container.items || [];

      // Update container location
      await this.db
        .update(containers)
        .set({
          currentLocationId: params.storageUnitId,
          currentAreaId: assignment.zoneId || null,
          updatedAt: depositedAt,
        })
        .where(eq(containers.id, assignment.containerId));

      // Update all items in container to STORED state
      for (const item of containerItems) {
        // Record history event for each item
        await this.historyService.recordEvent({
          itemId: item.id,
          eventType: 'moved',
          actorId: params.actorId,
          fromLocationId: item.currentLocationId || undefined,
          fromAreaId: item.currentAreaId || undefined,
          fromContainerId: item.currentContainerId || undefined,
          toLocationId: params.storageUnitId,
          toAreaId: assignment.zoneId,
          toContainerId: assignment.containerId,
          previousState: item.state || 'ACTIVE',
          newState: 'STORED',
          evidencePhotoUrl: params.evidencePhotoUrl,
          metadata: {
            workflow: 'deposit',
            containerName: container.name,
            batchDeposit: true,
          },
          notes: params.notes,
        });

        // Update item
        await this.db
          .update(items)
          .set({
            currentLocationId: params.storageUnitId,
            currentAreaId: assignment.zoneId || null,
            state: 'STORED',
            updatedAt: depositedAt,
          })
          .where(eq(items.id, item.id));

        totalItemsUpdated++;
      }

      deposited.push({
        containerId: assignment.containerId,
        containerName: container.name,
        zoneId: assignment.zoneId,
        itemCount: containerItems.length,
      });
    }

    return {
      totalContainers: deposited.length,
      totalItemsUpdated,
      deposited,
      depositedAt: depositedAt.toISOString(),
    };
  }

  /**
   * Retrieve item from storage unit
   * Changes item state to ACTIVE and moves to destination
   */
  async retrieveItem(params: {
    itemId: string;
    toLocationId: string;
    toAreaId?: string;
    actorId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }) {
    // Get item
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, params.itemId),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'STORED') {
      throw new Error('Item is not in storage');
    }

    // Record history event
    await this.historyService.recordEvent({
      itemId: params.itemId,
      eventType: 'moved',
      actorId: params.actorId,
      fromLocationId: item.currentLocationId || undefined,
      fromAreaId: item.currentAreaId || undefined,
      fromContainerId: item.currentContainerId || undefined,
      toLocationId: params.toLocationId,
      toAreaId: params.toAreaId,
      previousState: 'STORED',
      newState: 'ACTIVE',
      evidencePhotoUrl: params.evidencePhotoUrl,
      metadata: { workflow: 'retrieve' },
      notes: params.notes,
    });

    // Update item
    const [updated] = await this.db
      .update(items)
      .set({
        currentLocationId: params.toLocationId,
        currentAreaId: params.toAreaId || null,
        currentContainerId: null,
        state: 'ACTIVE',
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    return updated;
  }

  // ========================================
  // Dashboard Data
  // ========================================

  /**
   * Get storage unit dashboard data
   * Returns summary info for displaying in storage unit detail view
   */
  async getStorageUnitDashboard(storageUnitId: string, userId: string) {
    const storageUnit = await this.getStorageUnit(storageUnitId, userId);
    if (!storageUnit) {
      throw new Error('Storage unit not found');
    }

    // Get zones with their contents
    const zones = await this.getStorageUnitZones(storageUnitId, userId);

    // Calculate stats
    const totalItems = storageUnit.items?.length || 0;
    const totalContainers = storageUnit.containers?.length || 0;
    const totalZones = zones.length;

    // Calculate items by zone
    const itemsByZone = zones.map((zone) => ({
      zoneId: zone.id,
      zoneName: zone.name,
      zoneType: zone.type,
      itemCount: zone.items?.length || 0,
      containerCount: zone.containers?.length || 0,
    }));

    // Items not in any zone (directly in storage unit)
    const unzonedItemCount =
      storageUnit.items?.filter((i) => !i.currentAreaId).length || 0;
    const unzonedContainerCount =
      storageUnit.containers?.filter((c) => !c.currentAreaId).length || 0;

    return {
      storageUnit: {
        id: storageUnit.id,
        name: storageUnit.name,
        facilityName: storageUnit.facilityName,
        unitNumber: storageUnit.unitNumber,
        address: storageUnit.address,
        monthlyCost: storageUnit.monthlyCost,
        costStartDate: storageUnit.costStartDate,
      },
      stats: {
        totalItems,
        totalContainers,
        totalZones,
        unzonedItemCount,
        unzonedContainerCount,
      },
      zones: itemsByZone,
    };
  }
}
