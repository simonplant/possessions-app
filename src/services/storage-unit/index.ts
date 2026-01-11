import { eq, and } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { buildings, locations, items, BuildingType } from '@/db/schema';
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
      .insert(buildings)
      .values({
        userId: params.userId,
        name: params.name,
        type: BuildingType.STORAGE_UNIT,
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
    const storageUnit = await this.db.query.buildings.findFirst({
      where: and(eq(buildings.id, id), eq(buildings.userId, userId)),
      with: {
        locations: true,
        containers: true,
        items: true,
      },
    });

    if (!storageUnit || storageUnit.type !== BuildingType.STORAGE_UNIT) {
      return null;
    }

    return storageUnit;
  }

  /**
   * Get all storage units for a user
   */
  async getUserStorageUnits(userId: string) {
    return await this.db.query.buildings.findMany({
      where: and(eq(buildings.userId, userId), eq(buildings.type, BuildingType.STORAGE_UNIT)),
      with: {
        locations: true,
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
      .update(buildings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(buildings.id, id))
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

    await this.db.delete(buildings).where(eq(buildings.id, id));
    return { success: true };
  }

  // ========================================
  // Zone Management (Locations within storage units)
  // ========================================

  /**
   * Create a zone within a storage unit
   * Zones are specialized locations for storage units (shelves, rows, sections)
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
      .insert(locations)
      .values({
        buildingId: params.storageUnitId,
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

    return await this.db.query.locations.findMany({
      where: eq(locations.buildingId, storageUnitId),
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
    // Get the zone and verify ownership via parent building
    const zone = await this.db.query.locations.findFirst({
      where: eq(locations.id, zoneId),
      with: {
        building: true,
      },
    });

    if (!zone || zone.building?.userId !== userId) {
      throw new Error('Zone not found');
    }

    const [updated] = await this.db
      .update(locations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(locations.id, zoneId))
      .returning();

    return updated;
  }

  /**
   * Delete a zone (if empty)
   */
  async deleteZone(zoneId: string, userId: string) {
    const zone = await this.db.query.locations.findFirst({
      where: eq(locations.id, zoneId),
      with: {
        building: true,
        items: true,
        containers: true,
      },
    });

    if (!zone || zone.building?.userId !== userId) {
      throw new Error('Zone not found');
    }

    if (zone.items && zone.items.length > 0) {
      throw new Error(`Cannot delete zone with ${zone.items.length} item(s)`);
    }
    if (zone.containers && zone.containers.length > 0) {
      throw new Error(`Cannot delete zone with ${zone.containers.length} container(s)`);
    }

    await this.db.delete(locations).where(eq(locations.id, zoneId));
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
      fromBuildingId: item.currentBuildingId || undefined,
      fromLocationId: item.currentLocationId || undefined,
      fromContainerId: item.currentContainerId || undefined,
      toBuildingId: params.storageUnitId,
      toLocationId: params.zoneId,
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
        currentBuildingId: params.storageUnitId,
        currentLocationId: params.zoneId || null,
        currentContainerId: params.containerId || null,
        state: 'STORED',
        updatedAt: new Date(),
      })
      .where(eq(items.id, params.itemId))
      .returning();

    return updated;
  }

  /**
   * Retrieve item from storage unit
   * Changes item state to ACTIVE and moves to destination
   */
  async retrieveItem(params: {
    itemId: string;
    toBuildingId: string;
    toLocationId?: string;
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
      fromBuildingId: item.currentBuildingId || undefined,
      fromLocationId: item.currentLocationId || undefined,
      fromContainerId: item.currentContainerId || undefined,
      toBuildingId: params.toBuildingId,
      toLocationId: params.toLocationId,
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
        currentBuildingId: params.toBuildingId,
        currentLocationId: params.toLocationId || null,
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
      storageUnit.items?.filter((i) => !i.currentLocationId).length || 0;
    const unzonedContainerCount =
      storageUnit.containers?.filter((c) => !c.currentLocationId).length || 0;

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
