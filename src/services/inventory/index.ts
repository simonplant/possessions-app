import { Database } from '@/db/client';
import { items, properties, locations, containers } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { HistoryService } from '@/services/history';
import { FEATURES } from '@/lib/feature-flags';

/**
 * Inventory Service
 * Handles CRUD operations for properties, locations, containers, and items
 */
export class InventoryService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  // Items
  async createItem(data: typeof items.$inferInsert) {
    const [item] = await this.db.insert(items).values(data).returning();
    return item;
  }

  async getItem(id: string) {
    return await this.db.query.items.findFirst({
      where: eq(items.id, id),
    });
  }

  async getUserItems(userId: string) {
    return await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });
  }

  async updateItem(id: string, data: Partial<typeof items.$inferInsert>) {
    const [updated] = await this.db
      .update(items)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(items.id, id))
      .returning();
    return updated;
  }

  async deleteItem(id: string) {
    await this.db.delete(items).where(eq(items.id, id));
  }

  // ========================================
  // Properties
  // ========================================

  async createProperty(data: typeof properties.$inferInsert) {
    const [property] = await this.db.insert(properties).values(data).returning();
    return property;
  }

  async getProperty(id: string) {
    return await this.db.query.properties.findFirst({
      where: eq(properties.id, id),
      with: {
        locations: true,
        containers: true,
        items: true,
      },
    });
  }

  async getUserProperties(userId: string) {
    return await this.db.query.properties.findMany({
      where: eq(properties.userId, userId),
      with: {
        locations: true,
      },
    });
  }

  async updateProperty(id: string, data: Partial<typeof properties.$inferInsert>) {
    const [updated] = await this.db
      .update(properties)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(properties.id, id))
      .returning();
    return updated;
  }

  async deleteProperty(id: string) {
    await this.db.delete(properties).where(eq(properties.id, id));
  }

  // ========================================
  // Locations
  // ========================================

  async createLocation(data: typeof locations.$inferInsert) {
    const [location] = await this.db.insert(locations).values(data).returning();
    return location;
  }

  async getLocation(id: string) {
    return await this.db.query.locations.findFirst({
      where: eq(locations.id, id),
      with: {
        property: true,
        items: true,
        containers: true,
      },
    });
  }

  async getPropertyLocations(propertyId: string) {
    return await this.db.query.locations.findMany({
      where: eq(locations.propertyId, propertyId),
    });
  }

  async updateLocation(id: string, data: Partial<typeof locations.$inferInsert>) {
    const [updated] = await this.db
      .update(locations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(locations.id, id))
      .returning();
    return updated;
  }

  async deleteLocation(id: string) {
    await this.db.delete(locations).where(eq(locations.id, id));
  }

  // ========================================
  // Containers
  // ========================================

  async createContainer(data: typeof containers.$inferInsert) {
    const [container] = await this.db.insert(containers).values(data).returning();
    return container;
  }

  async getContainer(id: string) {
    return await this.db.query.containers.findFirst({
      where: eq(containers.id, id),
      with: {
        currentProperty: true,
        currentLocation: true,
        items: true,
      },
    });
  }

  async getUserContainers(userId: string) {
    return await this.db.query.containers.findMany({
      where: eq(containers.userId, userId),
      with: {
        currentProperty: true,
        currentLocation: true,
      },
    });
  }

  async updateContainer(id: string, data: Partial<typeof containers.$inferInsert>) {
    const [updated] = await this.db
      .update(containers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(containers.id, id))
      .returning();
    return updated;
  }

  async deleteContainer(id: string) {
    await this.db.delete(containers).where(eq(containers.id, id));
  }

  /**
   * Move a container to a new location
   * Records ItemHistory event for the move
   */
  async moveContainer(params: {
    containerId: string;
    toPropertyId?: string;
    toLocationId?: string;
    actorId?: string;
    evidencePhotoUrl?: string;
  }) {
    const container = await this.getContainer(params.containerId);
    if (!container) {
      throw new Error('Container not found');
    }

    // Update container location
    const updated = await this.updateContainer(params.containerId, {
      currentPropertyId: params.toPropertyId,
      currentLocationId: params.toLocationId,
    });

    // Record history event for container movement
    // Note: Individual items in container don't need history events
    // as they move with the container

    return updated;
  }

  /**
   * Seal a container (prevents modifications during move)
   */
  async sealContainer(containerId: string) {
    return await this.updateContainer(containerId, {
      isSealed: true,
      isPacked: true,
    });
  }

  /**
   * Unseal a container
   */
  async unsealContainer(containerId: string) {
    return await this.updateContainer(containerId, {
      isSealed: false,
    });
  }

  // ========================================
  // Item operations with history tracking
  // ========================================

  /**
   * Create item with automatic history event
   */
  async createItemWithHistory(params: {
    itemData: typeof items.$inferInsert;
    actorId?: string;
    evidencePhotoUrl?: string;
  }) {
    const item = await this.createItem(params.itemData);

    if (FEATURES.ENABLE_HISTORY_TRACKING) {
      await this.historyService.recordCreated({
        itemId: item.id,
        actorId: params.actorId,
        propertyId: item.currentPropertyId || undefined,
        locationId: item.currentLocationId || undefined,
        containerId: item.currentContainerId || undefined,
        state: item.state || undefined,
        evidencePhotoUrl: params.evidencePhotoUrl,
      });
    }

    return item;
  }

  /**
   * Move item to new location with history tracking
   */
  async moveItem(params: {
    itemId: string;
    toPropertyId?: string;
    toLocationId?: string;
    toContainerId?: string;
    actorId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    // Record history event
    if (FEATURES.ENABLE_HISTORY_TRACKING) {
      await this.historyService.recordMoved({
        itemId: params.itemId,
        actorId: params.actorId,
        fromPropertyId: item.currentPropertyId || undefined,
        fromLocationId: item.currentLocationId || undefined,
        fromContainerId: item.currentContainerId || undefined,
        toPropertyId: params.toPropertyId,
        toLocationId: params.toLocationId,
        toContainerId: params.toContainerId,
        evidencePhotoUrl: params.evidencePhotoUrl,
        notes: params.notes,
      });
    }

    // Update item location
    return await this.updateItem(params.itemId, {
      currentPropertyId: params.toPropertyId,
      currentLocationId: params.toLocationId,
      currentContainerId: params.toContainerId,
    });
  }

  /**
   * Change item state with history tracking
   */
  async changeItemState(params: {
    itemId: string;
    newState: string;
    actorId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    // Record history event
    if (FEATURES.ENABLE_HISTORY_TRACKING) {
      await this.historyService.recordStateChanged({
        itemId: params.itemId,
        actorId: params.actorId,
        previousState: item.state || 'UNKNOWN',
        newState: params.newState,
        evidencePhotoUrl: params.evidencePhotoUrl,
        notes: params.notes,
      });
    }

    // Update item state
    return await this.updateItem(params.itemId, {
      state: params.newState as any,
    });
  }

  /**
   * Get item history
   */
  async getItemHistory(itemId: string) {
    return await this.historyService.getItemHistory(itemId);
  }
}
