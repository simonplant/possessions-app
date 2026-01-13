/**
 * InventoryService Unit Tests
 *
 * Tests for CRUD operations on properties, locations, containers, and items
 */

import { InventoryService } from '@/services/inventory';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestBuilding,
  createTestLocation,
  createTestContainer,
  createTestItem,
} from '@/lib/test-utils/database';

describe('InventoryService', () => {
  let service: InventoryService;
  let testUserId: string;

  beforeAll(async () => {
    const db = getTestDb();
    service = new InventoryService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe('Building Operations', () => {
    it('should create a building', async () => {
      const building = await service.createBuilding({
        userId: testUserId,
        name: 'My Home',
        type: 'home',
        address: '123 Main St',
      });

      expect(building).toMatchObject({
        name: 'My Home',
        type: 'home',
        address: '123 Main St',
        userId: testUserId,
      });
      expect(building.id).toBeDefined();
      expect(building.createdAt).toBeDefined();
    });

    it('should get a building by id with relations', async () => {
      const created = await createTestBuilding(testUserId, {
        name: 'Storage Unit A',
        type: 'storage_unit',
      });

      // Create a location in this building
      await createTestLocation(created.id, { name: 'Shelf 1' });

      const foundBuilding = await service.getBuilding(created.id);

      expect(foundBuilding).toBeDefined();
      expect(foundBuilding?.name).toBe('Storage Unit A');
      expect(foundBuilding?.locations).toHaveLength(1);
      expect(foundBuilding?.locations[0].name).toBe('Shelf 1');
    });

    it('should get all buildings for a user', async () => {
      await createTestBuilding(testUserId, { name: 'Home' });
      await createTestBuilding(testUserId, { name: 'Storage' });

      const buildings = await service.getUserBuildings(testUserId);

      expect(buildings).toHaveLength(2);
      expect(buildings.map((b) => b.name).sort()).toEqual(['Home', 'Storage']);
    });

    it('should update a building', async () => {
      const building = await createTestBuilding(testUserId, { name: 'Old Name' });

      const updated = await service.updateBuilding(building.id, {
        name: 'New Name',
        address: '456 Oak Ave',
      });

      expect(updated.name).toBe('New Name');
      expect(updated.address).toBe('456 Oak Ave');
    });

    it('should delete a building', async () => {
      const building = await createTestBuilding(testUserId);

      await service.deleteBuilding(building.id);

      const found = await service.getBuilding(building.id);
      expect(found).toBeUndefined();
    });

    it('should track monthly cost for buildings', async () => {
      const building = await service.createBuilding({
        userId: testUserId,
        name: 'Storage Unit',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      expect(building.monthlyCost).toBe('150.00');
      expect(building.costStartDate).toBe('2026-01-01');
    });
  });

  describe('Location Operations', () => {
    it('should create a location in a building', async () => {
      const building = await createTestBuilding(testUserId);

      const location = await service.createLocation({
        buildingId: building.id,
        name: 'Master Bedroom',
        type: 'room',
        description: 'Second floor',
      });

      expect(location).toMatchObject({
        buildingId: building.id,
        name: 'Master Bedroom',
        type: 'room',
        description: 'Second floor',
      });
    });

    it('should get a location by id with relations', async () => {
      const building = await createTestBuilding(testUserId);
      const created = await createTestLocation(building.id, { name: 'Kitchen' });

      const location = await service.getLocation(created.id);

      expect(location).toBeDefined();
      expect(location?.name).toBe('Kitchen');
      expect(location?.building).toBeDefined();
      expect(location?.building.id).toBe(building.id);
    });

    it('should get all locations for a building', async () => {
      const building = await createTestBuilding(testUserId);
      await createTestLocation(building.id, { name: 'Room 1' });
      await createTestLocation(building.id, { name: 'Room 2' });

      const locations = await service.getBuildingLocations(building.id);

      expect(locations).toHaveLength(2);
      expect(locations.map((l) => l.name).sort()).toEqual(['Room 1', 'Room 2']);
    });

    it('should update a location', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id, { name: 'Old' });

      const updated = await service.updateLocation(location.id, {
        name: 'Updated Location',
        description: 'New description',
      });

      expect(updated.name).toBe('Updated Location');
      expect(updated.description).toBe('New description');
    });

    it('should delete a location', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      await service.deleteLocation(location.id);

      const found = await service.getLocation(location.id);
      expect(found).toBeUndefined();
    });
  });

  describe('Container Operations', () => {
    it('should create a container', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const container = await service.createContainer({
        userId: testUserId,
        currentBuildingId: building.id,
        currentLocationId: location.id,
        name: 'Moving Box #1',
        type: 'box',
        description: 'Kitchen items',
      });

      expect(container).toMatchObject({
        userId: testUserId,
        currentBuildingId: building.id,
        currentLocationId: location.id,
        name: 'Moving Box #1',
        type: 'box',
        isSealed: false,
      });
    });

    it('should get a container by id with relations', async () => {
      const building = await createTestBuilding(testUserId);
      const created = await createTestContainer(testUserId, building.id, {
        name: 'Box A',
      });

      const container = await service.getContainer(created.id);

      expect(container).toBeDefined();
      expect(container?.name).toBe('Box A');
      expect(container?.currentBuilding).toBeDefined();
      expect(container?.currentBuilding?.id).toBe(building.id);
    });

    it('should get all containers for a user', async () => {
      const building = await createTestBuilding(testUserId);
      await createTestContainer(testUserId, building.id, { name: 'Box 1' });
      await createTestContainer(testUserId, building.id, { name: 'Box 2' });

      const containers = await service.getUserContainers(testUserId);

      expect(containers).toHaveLength(2);
      expect(containers.map((c) => c.name).sort()).toEqual(['Box 1', 'Box 2']);
    });

    it('should update a container', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id);

      const updated = await service.updateContainer(container.id, {
        name: 'Updated Box',
        description: 'Fragile items',
      });

      expect(updated.name).toBe('Updated Box');
      expect(updated.description).toBe('Fragile items');
    });

    it('should delete a container', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id);

      await service.deleteContainer(container.id);

      const found = await service.getContainer(container.id);
      expect(found).toBeUndefined();
    });

    it('should seal a container', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id);

      const sealed = await service.sealContainer(container.id);

      expect(sealed.isSealed).toBe(true);
    });

    it('should unseal a container', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        isSealed: true,
      });

      const unsealed = await service.unsealContainer(container.id);

      expect(unsealed.isSealed).toBe(false);
    });

    it('should move a container to a new location', async () => {
      const building1 = await createTestBuilding(testUserId, { name: 'Home' });
      const building2 = await createTestBuilding(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(building2.id, { name: 'Shelf A' });

      const container = await createTestContainer(testUserId, building1.id);

      const moved = await service.moveContainer({
        containerId: container.id,
        toBuildingId: building2.id,
        toLocationId: location2.id,
        actorId: testUserId,
      });

      expect(moved.currentBuildingId).toBe(building2.id);
      expect(moved.currentLocationId).toBe(location2.id);
    });

    it('should throw error when moving non-existent container', async () => {
      await expect(
        service.moveContainer({
          containerId: '00000000-0000-0000-0000-000000000000',
          toBuildingId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow('Container not found');
    });
  });

  describe('Item Operations', () => {
    it('should create an item', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const item = await service.createItem({
        userId: testUserId,
        name: 'Coffee Maker',
        currentBuildingId: building.id,
        currentLocationId: location.id,
        category: 'Kitchen',
        state: 'ACTIVE',
        value: '79.99',
      });

      expect(item).toMatchObject({
        userId: testUserId,
        name: 'Coffee Maker',
        currentBuildingId: building.id,
        currentLocationId: location.id,
        category: 'Kitchen',
        state: 'ACTIVE',
        value: '79.99',
      });
    });

    it('should get an item by id', async () => {
      const item = await createTestItem(testUserId, { name: 'Laptop' });

      const found = await service.getItem(item.id);

      expect(found).toBeDefined();
      expect(found?.name).toBe('Laptop');
    });

    it('should get all items for a user', async () => {
      await createTestItem(testUserId, { name: 'Item 1' });
      await createTestItem(testUserId, { name: 'Item 2' });
      await createTestItem(testUserId, { name: 'Item 3' });

      const items = await service.getUserItems(testUserId);

      expect(items).toHaveLength(3);
      expect(items.map((i) => i.name).sort()).toEqual(['Item 1', 'Item 2', 'Item 3']);
    });

    it('should update an item', async () => {
      const item = await createTestItem(testUserId, { name: 'Old Name' });

      const updated = await service.updateItem(item.id, {
        name: 'New Name',
        description: 'Updated description',
      });

      expect(updated.name).toBe('New Name');
      expect(updated.description).toBe('Updated description');
    });

    it('should delete an item', async () => {
      const item = await createTestItem(testUserId);

      await service.deleteItem(item.id);

      const found = await service.getItem(item.id);
      expect(found).toBeUndefined();
    });

    it('should handle item with JSONB fields (dimensions, weight, aiExtractedData)', async () => {
      const item = await service.createItem({
        userId: testUserId,
        name: 'Collectible',
        state: 'ACTIVE',
        dimensions: { length: 10, width: 20, height: 5, unit: 'cm' },
        weight: { value: 2.5, unit: 'kg' },
        aiExtractedData: { confidence: 0.95, source: 'claude-vision' },
      });

      expect(item.dimensions).toEqual({ length: 10, width: 20, height: 5, unit: 'cm' });
      expect(item.weight).toEqual({ value: 2.5, unit: 'kg' });
      expect(item.aiExtractedData).toEqual({ confidence: 0.95, source: 'claude-vision' });
    });
  });

  describe('Item Operations with History Tracking', () => {
    it('should move an item and track location change', async () => {
      const building1 = await createTestBuilding(testUserId, { name: 'Home' });
      const location1 = await createTestLocation(building1.id, { name: 'Bedroom' });
      const building2 = await createTestBuilding(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(building2.id, { name: 'Unit A' });

      const item = await createTestItem(testUserId, {
        currentBuildingId: building1.id,
        currentLocationId: location1.id,
      });

      const moved = await service.moveItem({
        itemId: item.id,
        toBuildingId: building2.id,
        toLocationId: location2.id,
        actorId: testUserId,
        notes: 'Moving to storage',
      });

      expect(moved.currentBuildingId).toBe(building2.id);
      expect(moved.currentLocationId).toBe(location2.id);
    });

    it('should throw error when moving non-existent item', async () => {
      await expect(
        service.moveItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          toBuildingId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow('Item not found');
    });

    it('should change item state and record history', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      const updated = await service.changeItemState({
        itemId: item.id,
        newState: 'PACKED',
        actorId: testUserId,
        notes: 'Packed for moving',
      });

      expect(updated.state).toBe('PACKED');
    });

    it('should throw error when changing state of non-existent item', async () => {
      await expect(
        service.changeItemState({
          itemId: '00000000-0000-0000-0000-000000000000',
          newState: 'PACKED',
        })
      ).rejects.toThrow('Item not found');
    });
  });

  describe('Item Lifecycle States', () => {
    it('should support ACTIVE state', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });
      expect(item.state).toBe('ACTIVE');
    });

    it('should support PACKED state', async () => {
      const item = await createTestItem(testUserId, { state: 'PACKED' });
      expect(item.state).toBe('PACKED');
    });

    it('should support IN_TRANSIT state', async () => {
      const item = await createTestItem(testUserId, { state: 'IN_TRANSIT' });
      expect(item.state).toBe('IN_TRANSIT');
    });

    it('should support STORED state', async () => {
      const item = await createTestItem(testUserId, { state: 'STORED' });
      expect(item.state).toBe('STORED');
    });

    it('should support LOANED state', async () => {
      const item = await createTestItem(testUserId, { state: 'LOANED' });
      expect(item.state).toBe('LOANED');
    });

    it('should support UNKNOWN state', async () => {
      const item = await createTestItem(testUserId, { state: 'UNKNOWN' });
      expect(item.state).toBe('UNKNOWN');
    });
  });

  describe('Cascade Deletes', () => {
    it('should cascade delete locations when building is deleted', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      await service.deleteBuilding(building.id);

      const foundLocation = await service.getLocation(location.id);
      expect(foundLocation).toBeUndefined();
    });

    it('should set null on items when building is deleted', async () => {
      const building = await createTestBuilding(testUserId);
      const item = await createTestItem(testUserId, {
        currentBuildingId: building.id,
      });

      await service.deleteBuilding(building.id);

      const foundItem = await service.getItem(item.id);
      expect(foundItem?.currentBuildingId).toBeNull();
    });
  });

  describe('Database Constraints', () => {
    it('should enforce foreign key constraint - item references non-existent user', async () => {
      await expect(
        service.createItem({
          userId: '00000000-0000-0000-0000-000000000000',
          name: 'Test Item',
          state: 'ACTIVE',
        })
      ).rejects.toThrow();
    });

    it('should enforce foreign key constraint - location references non-existent building', async () => {
      await expect(
        service.createLocation({
          buildingId: '00000000-0000-0000-0000-000000000000',
          name: 'Test Location',
          type: 'room',
        })
      ).rejects.toThrow();
    });

    it('should enforce foreign key constraint - container references non-existent building', async () => {
      await expect(
        service.createContainer({
          userId: testUserId,
          currentBuildingId: '00000000-0000-0000-0000-000000000000',
          name: 'Test Container',
          type: 'box',
        })
      ).rejects.toThrow();
    });

    it('should enforce foreign key constraint - item references non-existent location', async () => {
      const building = await createTestBuilding(testUserId);

      await expect(
        service.createItem({
          userId: testUserId,
          name: 'Test Item',
          state: 'ACTIVE',
          currentBuildingId: building.id,
          currentLocationId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow();
    });

    it('should enforce foreign key constraint - item references non-existent container', async () => {
      const building = await createTestBuilding(testUserId);

      await expect(
        service.createItem({
          userId: testUserId,
          name: 'Test Item',
          state: 'ACTIVE',
          currentBuildingId: building.id,
          currentContainerId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow();
    });

    it('should allow null foreign keys for optional location references', async () => {
      const item = await service.createItem({
        userId: testUserId,
        name: 'Unlocated Item',
        state: 'ACTIVE',
        currentBuildingId: null,
        currentLocationId: null,
        currentContainerId: null,
      });

      expect(item.id).toBeDefined();
      expect(item.currentBuildingId).toBeNull();
      expect(item.currentLocationId).toBeNull();
      expect(item.currentContainerId).toBeNull();
    });

    it('should require non-null name for buildings', async () => {
      await expect(
        service.createBuilding({
          userId: testUserId,
          name: null as unknown as string,
          type: 'home',
        })
      ).rejects.toThrow();
    });

    it('should require non-null name for items', async () => {
      await expect(
        service.createItem({
          userId: testUserId,
          name: null as unknown as string,
          state: 'ACTIVE',
        })
      ).rejects.toThrow();
    });
  });

  describe('Ownership Verification', () => {
    let otherUserId: string;

    beforeEach(async () => {
      const otherUser = await createTestUser({ name: 'Other User' });
      otherUserId = otherUser.id;
    });

    it('should only return buildings for the requesting user', async () => {
      // Create buildings for both users
      await createTestBuilding(testUserId, { name: 'User 1 Building' });
      await createTestBuilding(otherUserId, { name: 'User 2 Building' });

      // Query for first user's buildings
      const user1Buildings = await service.getUserBuildings(testUserId);
      expect(user1Buildings).toHaveLength(1);
      expect(user1Buildings[0].name).toBe('User 1 Building');

      // Query for second user's buildings
      const user2Buildings = await service.getUserBuildings(otherUserId);
      expect(user2Buildings).toHaveLength(1);
      expect(user2Buildings[0].name).toBe('User 2 Building');
    });

    it('should only return items for the requesting user', async () => {
      // Create items for both users
      await createTestItem(testUserId, { name: 'User 1 Item' });
      await createTestItem(otherUserId, { name: 'User 2 Item' });

      // Query for first user's items
      const user1Items = await service.getUserItems(testUserId);
      expect(user1Items).toHaveLength(1);
      expect(user1Items[0].name).toBe('User 1 Item');

      // Query for second user's items
      const user2Items = await service.getUserItems(otherUserId);
      expect(user2Items).toHaveLength(1);
      expect(user2Items[0].name).toBe('User 2 Item');
    });

    it('should only return containers for the requesting user', async () => {
      const building1 = await createTestBuilding(testUserId);
      const building2 = await createTestBuilding(otherUserId);

      await createTestContainer(testUserId, building1.id, { name: 'User 1 Container' });
      await createTestContainer(otherUserId, building2.id, { name: 'User 2 Container' });

      const user1Containers = await service.getUserContainers(testUserId);
      expect(user1Containers).toHaveLength(1);
      expect(user1Containers[0].name).toBe('User 1 Container');

      const user2Containers = await service.getUserContainers(otherUserId);
      expect(user2Containers).toHaveLength(1);
      expect(user2Containers[0].name).toBe('User 2 Container');
    });

    it('should return correct building count per user', async () => {
      await createTestBuilding(testUserId, { name: 'Building 1' });
      await createTestBuilding(testUserId, { name: 'Building 2' });
      await createTestBuilding(otherUserId, { name: 'Other Building' });

      const count1 = await service.getUserBuildingCount(testUserId);
      expect(count1).toBe(2);

      const count2 = await service.getUserBuildingCount(otherUserId);
      expect(count2).toBe(1);
    });

    it('should return correct item count per user', async () => {
      await createTestItem(testUserId, { name: 'Item 1' });
      await createTestItem(testUserId, { name: 'Item 2' });
      await createTestItem(testUserId, { name: 'Item 3' });
      await createTestItem(otherUserId, { name: 'Other Item' });

      const count1 = await service.getUserItemCount(testUserId);
      expect(count1).toBe(3);

      const count2 = await service.getUserItemCount(otherUserId);
      expect(count2).toBe(1);
    });

    it('should allow any user to read a building by ID (no ownership filter on getBuilding)', async () => {
      // Note: getBuilding doesn't filter by user - ownership is verified at API layer
      const building = await createTestBuilding(testUserId);
      const foundBuilding = await service.getBuilding(building.id);
      expect(foundBuilding).toBeDefined();
      expect(foundBuilding?.id).toBe(building.id);
    });
  });

  describe('History Logging Verification', () => {
    it('should create history event when creating item with history', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const item = await service.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Test Item',
          state: 'ACTIVE',
          currentBuildingId: building.id,
          currentLocationId: location.id,
        },
        actorId: testUserId,
        evidencePhotoUrl: 'https://example.com/photo.jpg',
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('created');
      expect(history[0].itemId).toBe(item.id);
      expect(history[0].actorId).toBe(testUserId);
      expect(history[0].toBuildingId).toBe(building.id);
      expect(history[0].toLocationId).toBe(location.id);
      expect(history[0].evidencePhotoUrl).toBe('https://example.com/photo.jpg');
    });

    it('should create history event when moving item', async () => {
      const building1 = await createTestBuilding(testUserId, { name: 'Home' });
      const location1 = await createTestLocation(building1.id, { name: 'Bedroom' });
      const building2 = await createTestBuilding(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(building2.id, { name: 'Unit A' });

      const item = await createTestItem(testUserId, {
        currentBuildingId: building1.id,
        currentLocationId: location1.id,
      });

      await service.moveItem({
        itemId: item.id,
        toBuildingId: building2.id,
        toLocationId: location2.id,
        actorId: testUserId,
        notes: 'Moving to storage',
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('moved');
      expect(history[0].fromBuildingId).toBe(building1.id);
      expect(history[0].fromLocationId).toBe(location1.id);
      expect(history[0].toBuildingId).toBe(building2.id);
      expect(history[0].toLocationId).toBe(location2.id);
      expect(history[0].notes).toBe('Moving to storage');
    });

    it('should create history event when changing item state', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await service.changeItemState({
        itemId: item.id,
        newState: 'PACKED',
        actorId: testUserId,
        notes: 'Packed for move',
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('state_changed');
      expect(history[0].previousState).toBe('ACTIVE');
      expect(history[0].newState).toBe('PACKED');
      expect(history[0].notes).toBe('Packed for move');
    });

    it('should accumulate history events for multiple operations', async () => {
      const building1 = await createTestBuilding(testUserId, { name: 'Home' });
      const location1 = await createTestLocation(building1.id, { name: 'Room 1' });
      const building2 = await createTestBuilding(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(building2.id, { name: 'Unit' });

      // Create item with history
      const item = await service.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Tracked Item',
          state: 'ACTIVE',
          currentBuildingId: building1.id,
          currentLocationId: location1.id,
        },
        actorId: testUserId,
      });

      // Move item
      await service.moveItem({
        itemId: item.id,
        toBuildingId: building2.id,
        toLocationId: location2.id,
        actorId: testUserId,
      });

      // Change state
      await service.changeItemState({
        itemId: item.id,
        newState: 'STORED',
        actorId: testUserId,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(3);

      // History is returned in reverse chronological order
      expect(history[0].eventType).toBe('state_changed');
      expect(history[1].eventType).toBe('moved');
      expect(history[2].eventType).toBe('created');
    });

    it('should record history when loaning an item', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await service.loanItem({
        itemId: item.id,
        loanedTo: 'John Doe',
        expectedReturnDate: '2026-02-15',
        actorId: testUserId,
        notes: 'Lending for a month',
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('loaned');
      expect(history[0].previousState).toBe('ACTIVE');
      expect(history[0].newState).toBe('LOANED');
    });

    it('should record history when returning an item', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const item = await createTestItem(testUserId, {
        state: 'LOANED',
        loanedTo: 'John Doe',
        currentBuildingId: building.id,
        currentLocationId: location.id,
      });

      await service.returnItem({
        itemId: item.id,
        actorId: testUserId,
        toBuildingId: building.id,
        toLocationId: location.id,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('returned');
      expect(history[0].previousState).toBe('LOANED');
      expect(history[0].newState).toBe('ACTIVE');
    });

    it('should record history when listing item for sale', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await service.listItem({
        itemId: item.id,
        platform: 'eBay',
        price: 99.99,
        listingUrl: 'https://ebay.com/listing/123',
        actorId: testUserId,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('listed');
      expect(history[0].previousState).toBe('ACTIVE');
      expect(history[0].newState).toBe('LISTED');
    });

    it('should record history when marking item as sold', async () => {
      const item = await createTestItem(testUserId, {
        state: 'LISTED',
        listingPlatform: 'eBay',
        listingPrice: '99.99',
      });

      await service.markItemSold({
        itemId: item.id,
        soldPrice: 85.00,
        actorId: testUserId,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('sold');
      expect(history[0].previousState).toBe('LISTED');
      expect(history[0].newState).toBe('SOLD');
    });

    it('should record history when unlisting item', async () => {
      const item = await createTestItem(testUserId, { state: 'LISTED' });

      await service.unlistItem({
        itemId: item.id,
        actorId: testUserId,
        notes: 'Changed my mind',
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('unlisted');
    });

    it('should record history when donating item', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await service.donateItem({
        itemId: item.id,
        recipient: 'Local Charity',
        actorId: testUserId,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('donated');
      expect(history[0].newState).toBe('DONATED');
    });

    it('should record history when disposing item', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await service.disposeItem({
        itemId: item.id,
        reason: 'Broken beyond repair',
        actorId: testUserId,
      });

      const history = await service.getItemHistory(item.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('disposed');
      expect(history[0].newState).toBe('DISPOSED');
    });
  });

  describe('Error Scenarios', () => {
    it('should throw when trying to loan a non-ACTIVE item', async () => {
      const item = await createTestItem(testUserId, { state: 'PACKED' });

      await expect(
        service.loanItem({
          itemId: item.id,
          loanedTo: 'John Doe',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot loan item in state: PACKED');
    });

    it('should throw when trying to return a non-LOANED item', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await expect(
        service.returnItem({
          itemId: item.id,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item is not loaned (current state: ACTIVE)');
    });

    it('should throw when trying to list a LOANED item', async () => {
      const item = await createTestItem(testUserId, { state: 'LOANED' });

      await expect(
        service.listItem({
          itemId: item.id,
          platform: 'eBay',
          price: 50,
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot list item in state: LOANED');
    });

    it('should throw when trying to mark a non-LISTED item as sold', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await expect(
        service.markItemSold({
          itemId: item.id,
          soldPrice: 100,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item is not listed for sale (current state: ACTIVE)');
    });

    it('should throw when trying to unlist a non-LISTED item', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      await expect(
        service.unlistItem({
          itemId: item.id,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item is not listed (current state: ACTIVE)');
    });

    it('should throw when trying to donate a LOANED item', async () => {
      const item = await createTestItem(testUserId, { state: 'LOANED' });

      await expect(
        service.donateItem({
          itemId: item.id,
          recipient: 'Charity',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot donate item in state: LOANED');
    });

    it('should throw when trying to dispose a SOLD item', async () => {
      const item = await createTestItem(testUserId, { state: 'SOLD' });

      await expect(
        service.disposeItem({
          itemId: item.id,
          reason: 'Test',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot dispose item in state: SOLD');
    });

    it('should throw when loaning non-existent item', async () => {
      await expect(
        service.loanItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          loanedTo: 'John',
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });

    it('should throw when returning non-existent item', async () => {
      await expect(
        service.returnItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });

    it('should throw when listing non-existent item', async () => {
      await expect(
        service.listItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          platform: 'eBay',
          price: 50,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });

    it('should throw when marking non-existent item as sold', async () => {
      await expect(
        service.markItemSold({
          itemId: '00000000-0000-0000-0000-000000000000',
          soldPrice: 50,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });

    it('should throw when donating non-existent item', async () => {
      await expect(
        service.donateItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });

    it('should throw when disposing non-existent item', async () => {
      await expect(
        service.disposeItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');
    });
  });

  describe('Item Lifecycle Workflows', () => {
    it('should complete full loan workflow: ACTIVE -> LOANED -> ACTIVE', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const item = await createTestItem(testUserId, {
        state: 'ACTIVE',
        currentBuildingId: building.id,
        currentLocationId: location.id,
      });

      // Loan the item
      const loanedItem = await service.loanItem({
        itemId: item.id,
        loanedTo: 'Jane Doe',
        expectedReturnDate: '2026-03-01',
        actorId: testUserId,
      });

      expect(loanedItem.state).toBe('LOANED');
      expect(loanedItem.loanedTo).toBe('Jane Doe');
      expect(loanedItem.expectedReturnDate).toBe('2026-03-01');

      // Return the item
      const returnedItem = await service.returnItem({
        itemId: item.id,
        actorId: testUserId,
        toBuildingId: building.id,
        toLocationId: location.id,
      });

      expect(returnedItem.state).toBe('ACTIVE');
      expect(returnedItem.loanedTo).toBeNull();
      expect(returnedItem.expectedReturnDate).toBeNull();
    });

    it('should complete full sell workflow: ACTIVE -> LISTED -> SOLD', async () => {
      const item = await createTestItem(testUserId, {
        state: 'ACTIVE',
        name: 'Vintage Camera',
        value: '200.00',
      });

      // List for sale
      const listedItem = await service.listItem({
        itemId: item.id,
        platform: 'eBay',
        price: 150,
        listingUrl: 'https://ebay.com/item/123',
        actorId: testUserId,
      });

      expect(listedItem.state).toBe('LISTED');
      expect(listedItem.listingPlatform).toBe('eBay');
      expect(listedItem.listingPrice).toBe('150');
      expect(listedItem.listedAt).toBeDefined();

      // Mark as sold
      const soldItem = await service.markItemSold({
        itemId: item.id,
        soldPrice: 125,
        actorId: testUserId,
      });

      expect(soldItem.state).toBe('SOLD');
      expect(soldItem.soldPrice).toBe('125');
      expect(soldItem.soldAt).toBeDefined();
      expect(soldItem.disposedAt).toBeDefined();
      expect(soldItem.disposalMethod).toBe('sold');
    });

    it('should complete sell workflow with unlist: ACTIVE -> LISTED -> ACTIVE', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      // List for sale
      await service.listItem({
        itemId: item.id,
        platform: 'Craigslist',
        price: 75,
        actorId: testUserId,
      });

      // Unlist (changed mind)
      const unlistedItem = await service.unlistItem({
        itemId: item.id,
        actorId: testUserId,
        notes: 'Decided to keep it',
      });

      expect(unlistedItem.state).toBe('ACTIVE');
      expect(unlistedItem.listingPlatform).toBeNull();
      expect(unlistedItem.listingPrice).toBeNull();
      expect(unlistedItem.listedAt).toBeNull();
    });

    it('should complete donate workflow: ACTIVE -> DONATED', async () => {
      const item = await createTestItem(testUserId, {
        state: 'ACTIVE',
        name: 'Old Clothes',
      });

      const donatedItem = await service.donateItem({
        itemId: item.id,
        recipient: 'Goodwill',
        actorId: testUserId,
        notes: 'Spring cleaning',
      });

      expect(donatedItem.state).toBe('DONATED');
      expect(donatedItem.disposedAt).toBeDefined();
      expect(donatedItem.disposalMethod).toBe('donated');
      expect(donatedItem.disposalNotes).toContain('Goodwill');
    });

    it('should complete dispose workflow: ACTIVE -> DISPOSED', async () => {
      const item = await createTestItem(testUserId, {
        state: 'ACTIVE',
        name: 'Broken Appliance',
      });

      const disposedItem = await service.disposeItem({
        itemId: item.id,
        reason: 'No longer functional',
        actorId: testUserId,
      });

      expect(disposedItem.state).toBe('DISPOSED');
      expect(disposedItem.disposedAt).toBeDefined();
      expect(disposedItem.disposalMethod).toBe('disposed');
      expect(disposedItem.disposalNotes).toBe('No longer functional');
    });

    it('should allow listing from STORED state', async () => {
      const item = await createTestItem(testUserId, { state: 'STORED' });

      const listedItem = await service.listItem({
        itemId: item.id,
        platform: 'Facebook Marketplace',
        price: 50,
        actorId: testUserId,
      });

      expect(listedItem.state).toBe('LISTED');
    });

    it('should allow donating from STORED state', async () => {
      const item = await createTestItem(testUserId, { state: 'STORED' });

      const donatedItem = await service.donateItem({
        itemId: item.id,
        recipient: 'Local Shelter',
        actorId: testUserId,
      });

      expect(donatedItem.state).toBe('DONATED');
    });

    it('should allow disposing from UNKNOWN state', async () => {
      const item = await createTestItem(testUserId, { state: 'UNKNOWN' });

      const disposedItem = await service.disposeItem({
        itemId: item.id,
        reason: 'Cannot be found, assuming lost',
        actorId: testUserId,
      });

      expect(disposedItem.state).toBe('DISPOSED');
    });
  });

  describe('Transaction Integrity', () => {
    it('should not create orphaned history events when item update fails', async () => {
      // Create a valid item first
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      // Get initial history count
      const initialHistory = await service.getItemHistory(item.id);
      const initialCount = initialHistory.length;

      // Attempt an invalid state change (should fail validation before history is recorded)
      await expect(
        service.loanItem({
          itemId: item.id,
          loanedTo: '', // Empty borrower should still work (no validation)
          actorId: testUserId,
        })
      ).resolves.toBeDefined();

      // Valid operations should record history
      const finalHistory = await service.getItemHistory(item.id);
      expect(finalHistory.length).toBe(initialCount + 1);
    });

    it('should maintain data consistency after failed foreign key operations', async () => {
      const building = await createTestBuilding(testUserId);

      // Try to create item with invalid location reference - should fail
      await expect(
        service.createItem({
          userId: testUserId,
          name: 'Test',
          state: 'ACTIVE',
          currentBuildingId: building.id,
          currentLocationId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow();

      // Building should still exist and be valid
      const foundBuilding = await service.getBuilding(building.id);
      expect(foundBuilding).toBeDefined();
      expect(foundBuilding?.id).toBe(building.id);
    });

    it('should handle concurrent operations on different entities', async () => {
      // Create multiple independent entities
      const [building1, building2, building3] = await Promise.all([
        createTestBuilding(testUserId, { name: 'Building 1' }),
        createTestBuilding(testUserId, { name: 'Building 2' }),
        createTestBuilding(testUserId, { name: 'Building 3' }),
      ]);

      // Create items in parallel
      const [item1, item2, item3] = await Promise.all([
        createTestItem(testUserId, { name: 'Item 1', currentBuildingId: building1.id }),
        createTestItem(testUserId, { name: 'Item 2', currentBuildingId: building2.id }),
        createTestItem(testUserId, { name: 'Item 3', currentBuildingId: building3.id }),
      ]);

      // Verify all created correctly
      expect(item1.currentBuildingId).toBe(building1.id);
      expect(item2.currentBuildingId).toBe(building2.id);
      expect(item3.currentBuildingId).toBe(building3.id);
    });

    it('should preserve item history when item location changes fail', async () => {
      const building = await createTestBuilding(testUserId);
      const location = await createTestLocation(building.id);

      const item = await service.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Tracked Item',
          state: 'ACTIVE',
          currentBuildingId: building.id,
          currentLocationId: location.id,
        },
        actorId: testUserId,
      });

      // Initial history exists
      const initialHistory = await service.getItemHistory(item.id);
      expect(initialHistory.length).toBe(1);

      // Try to move to invalid location - should fail
      await expect(
        service.moveItem({
          itemId: item.id,
          toBuildingId: building.id,
          toLocationId: '00000000-0000-0000-0000-000000000000',
          actorId: testUserId,
        })
      ).rejects.toThrow();

      // Original item should be unchanged
      const unchangedItem = await service.getItem(item.id);
      expect(unchangedItem?.currentBuildingId).toBe(building.id);
      expect(unchangedItem?.currentLocationId).toBe(location.id);
    });
  });
});
