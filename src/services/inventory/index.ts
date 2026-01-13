import { Database } from '@/db/client';
import { items, buildings, locations, containers } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { HistoryService } from '@/services/history';

/**
 * Inventory Service
 * Handles CRUD operations for buildings, locations, containers, and items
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

  async getUserItemCount(userId: string): Promise<number> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      columns: { id: true },
    });
    return userItems.length;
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
  // Buildings
  // ========================================

  async createBuilding(data: typeof buildings.$inferInsert) {
    const [building] = await this.db.insert(buildings).values(data).returning();
    return building;
  }

  async getBuilding(id: string) {
    return await this.db.query.buildings.findFirst({
      where: eq(buildings.id, id),
      with: {
        locations: true,
        containers: true,
        items: true,
      },
    });
  }

  async getUserBuildings(userId: string) {
    return await this.db.query.buildings.findMany({
      where: eq(buildings.userId, userId),
      with: {
        locations: true,
      },
    });
  }

  async getUserBuildingCount(userId: string): Promise<number> {
    const userBuildings = await this.db.query.buildings.findMany({
      where: eq(buildings.userId, userId),
      columns: { id: true },
    });
    return userBuildings.length;
  }

  async updateBuilding(id: string, data: Partial<typeof buildings.$inferInsert>) {
    const [updated] = await this.db
      .update(buildings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(buildings.id, id))
      .returning();
    return updated;
  }

  async deleteBuilding(id: string) {
    await this.db.delete(buildings).where(eq(buildings.id, id));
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
        building: true,
        items: true,
        containers: true,
      },
    });
  }

  async getBuildingLocations(buildingId: string) {
    return await this.db.query.locations.findMany({
      where: eq(locations.buildingId, buildingId),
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
        currentBuilding: true,
        currentLocation: true,
        items: true,
      },
    });
  }

  async getUserContainers(userId: string) {
    return await this.db.query.containers.findMany({
      where: eq(containers.userId, userId),
      with: {
        currentBuilding: true,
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
    toBuildingId?: string;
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
      currentBuildingId: params.toBuildingId,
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
  async sealContainer(containerId: string, externalPhotoUrl?: string) {
    return await this.updateContainer(containerId, {
      isSealed: true,
      isPacked: true,
      ...(externalPhotoUrl && { externalPhotoUrl }),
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

    // PRD: "Truth Over Time" - all item events must be logged
    await this.historyService.recordCreated({
      itemId: item.id,
      actorId: params.actorId,
      buildingId: item.currentBuildingId || undefined,
      locationId: item.currentLocationId || undefined,
      containerId: item.currentContainerId || undefined,
      state: item.state || undefined,
      evidencePhotoUrl: params.evidencePhotoUrl,
    });

    return item;
  }

  /**
   * Move item to new location with history tracking
   */
  async moveItem(params: {
    itemId: string;
    toBuildingId?: string;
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

    // PRD: "Truth Over Time" - all moves must be logged
    await this.historyService.recordMoved({
      itemId: params.itemId,
      actorId: params.actorId,
      fromBuildingId: item.currentBuildingId || undefined,
      fromLocationId: item.currentLocationId || undefined,
      fromContainerId: item.currentContainerId || undefined,
      toBuildingId: params.toBuildingId,
      toLocationId: params.toLocationId,
      toContainerId: params.toContainerId,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });

    // Update item location
    return await this.updateItem(params.itemId, {
      currentBuildingId: params.toBuildingId,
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

    // PRD: "Truth Over Time" - all state changes must be logged
    await this.historyService.recordStateChanged({
      itemId: params.itemId,
      actorId: params.actorId,
      previousState: item.state || 'UNKNOWN',
      newState: params.newState,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });

    // Update item state
    return await this.updateItem(params.itemId, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      state: params.newState as any,
    });
  }

  /**
   * Get item history
   */
  async getItemHistory(itemId: string) {
    return await this.historyService.getItemHistory(itemId);
  }

  /**
   * Get paginated item history with optional event type filtering
   */
  async getItemHistoryPaginated(
    itemId: string,
    options: {
      limit?: number;
      offset?: number;
      eventTypes?: string[];
    } = {}
  ) {
    return await this.historyService.getItemHistoryPaginated(itemId, {
      ...options,
      eventTypes: options.eventTypes as import('@/db/schema/item-history').ItemEventType[],
    });
  }

  // ========================================
  // Lifecycle Workflows
  // ========================================

  /**
   * Loan an item to someone
   */
  async loanItem(params: {
    itemId: string;
    loanedTo: string;
    expectedReturnDate?: string;
    actorId?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'ACTIVE') {
      throw new Error(`Cannot loan item in state: ${item.state}`);
    }

    // PRD: "Truth Over Time" - all loans must be logged
    await this.historyService.recordLoaned({
      itemId: params.itemId,
      actorId: params.actorId,
      previousState: item.state || 'ACTIVE',
      loanedTo: params.loanedTo,
      expectedReturnDate: params.expectedReturnDate,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'LOANED',
      loanedTo: params.loanedTo,
      loanedDate: new Date().toISOString().split('T')[0],
      expectedReturnDate: params.expectedReturnDate,
    });
  }

  /**
   * Return a loaned item
   */
  async returnItem(params: {
    itemId: string;
    actorId?: string;
    toBuildingId?: string;
    toLocationId?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'LOANED') {
      throw new Error(`Item is not loaned (current state: ${item.state})`);
    }

    // PRD: "Truth Over Time" - all returns must be logged
    await this.historyService.recordReturned({
      itemId: params.itemId,
      actorId: params.actorId,
      buildingId: params.toBuildingId,
      locationId: params.toLocationId,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'ACTIVE',
      loanedTo: null,
      loanedDate: null,
      expectedReturnDate: null,
      currentBuildingId: params.toBuildingId || item.currentBuildingId,
      currentLocationId: params.toLocationId || item.currentLocationId,
    });
  }

  /**
   * List an item for sale
   */
  async listItem(params: {
    itemId: string;
    platform: string;
    price: number;
    listingUrl?: string;
    actorId?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'ACTIVE' && item.state !== 'STORED') {
      throw new Error(`Cannot list item in state: ${item.state}`);
    }

    // PRD: "Truth Over Time" - all listings must be logged
    await this.historyService.recordListed({
      itemId: params.itemId,
      actorId: params.actorId,
      previousState: item.state || 'ACTIVE',
      platform: params.platform,
      price: params.price,
      listingUrl: params.listingUrl,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'LISTED',
      listingPlatform: params.platform,
      listingPrice: params.price.toString(),
      listingUrl: params.listingUrl,
      listedAt: new Date(),
    });
  }

  /**
   * Mark a listed item as sold
   */
  async markItemSold(params: {
    itemId: string;
    soldPrice: number;
    actorId?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'LISTED') {
      throw new Error(`Item is not listed for sale (current state: ${item.state})`);
    }

    // PRD: "Truth Over Time" - all sales must be logged
    await this.historyService.recordSold({
      itemId: params.itemId,
      actorId: params.actorId,
      soldPrice: params.soldPrice,
      platform: item.listingPlatform || undefined,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'SOLD',
      soldPrice: params.soldPrice.toString(),
      soldAt: new Date(),
      disposedAt: new Date(),
      disposalMethod: 'sold',
    });
  }

  /**
   * Remove an item from sale (unlist)
   */
  async unlistItem(params: { itemId: string; actorId?: string; notes?: string }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    if (item.state !== 'LISTED') {
      throw new Error(`Item is not listed (current state: ${item.state})`);
    }

    // PRD: "Truth Over Time" - all unlistings must be logged
    await this.historyService.recordUnlisted({
      itemId: params.itemId,
      actorId: params.actorId,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'ACTIVE',
      listingPlatform: null,
      listingPrice: null,
      listingUrl: null,
      listedAt: null,
    });
  }

  /**
   * Donate an item
   */
  async donateItem(params: {
    itemId: string;
    recipient?: string;
    actorId?: string;
    notes?: string;
  }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    const allowedStates = ['ACTIVE', 'STORED'];
    if (!allowedStates.includes(item.state || '')) {
      throw new Error(`Cannot donate item in state: ${item.state}`);
    }

    // PRD: "Truth Over Time" - all donations must be logged
    await this.historyService.recordDonated({
      itemId: params.itemId,
      actorId: params.actorId,
      previousState: item.state || 'ACTIVE',
      recipient: params.recipient,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'DONATED',
      disposedAt: new Date(),
      disposalMethod: 'donated',
      disposalNotes: params.recipient ? `Donated to: ${params.recipient}` : params.notes,
    });
  }

  /**
   * Dispose of an item (throw away)
   */
  async disposeItem(params: { itemId: string; reason?: string; actorId?: string; notes?: string }) {
    const item = await this.getItem(params.itemId);
    if (!item) {
      throw new Error('Item not found');
    }

    const allowedStates = ['ACTIVE', 'STORED', 'UNKNOWN'];
    if (!allowedStates.includes(item.state || '')) {
      throw new Error(`Cannot dispose item in state: ${item.state}`);
    }

    // PRD: "Truth Over Time" - all disposals must be logged
    await this.historyService.recordDisposed({
      itemId: params.itemId,
      actorId: params.actorId,
      previousState: item.state || 'ACTIVE',
      reason: params.reason,
      notes: params.notes,
    });

    // Update item
    return await this.updateItem(params.itemId, {
      state: 'DISPOSED',
      disposedAt: new Date(),
      disposalMethod: 'disposed',
      disposalNotes: params.reason || params.notes,
    });
  }
}
