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
});
