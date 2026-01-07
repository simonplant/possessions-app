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
  createTestProperty,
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

  describe('Property Operations', () => {
    it('should create a property', async () => {
      const property = await service.createProperty({
        userId: testUserId,
        name: 'My Home',
        type: 'home',
        address: '123 Main St',
      });

      expect(property).toMatchObject({
        name: 'My Home',
        type: 'home',
        address: '123 Main St',
        userId: testUserId,
      });
      expect(property.id).toBeDefined();
      expect(property.createdAt).toBeDefined();
    });

    it('should get a property by id with relations', async () => {
      const created = await createTestProperty(testUserId, {
        name: 'Storage Unit A',
        type: 'storage_unit',
      });

      // Create a location in this property
      await createTestLocation(created.id, { name: 'Shelf 1' });

      const property = await service.getProperty(created.id);

      expect(property).toBeDefined();
      expect(property?.name).toBe('Storage Unit A');
      expect(property?.locations).toHaveLength(1);
      expect(property?.locations[0].name).toBe('Shelf 1');
    });

    it('should get all properties for a user', async () => {
      await createTestProperty(testUserId, { name: 'Home' });
      await createTestProperty(testUserId, { name: 'Storage' });

      const properties = await service.getUserProperties(testUserId);

      expect(properties).toHaveLength(2);
      expect(properties.map((p) => p.name).sort()).toEqual(['Home', 'Storage']);
    });

    it('should update a property', async () => {
      const property = await createTestProperty(testUserId, { name: 'Old Name' });

      const updated = await service.updateProperty(property.id, {
        name: 'New Name',
        address: '456 Oak Ave',
      });

      expect(updated.name).toBe('New Name');
      expect(updated.address).toBe('456 Oak Ave');
    });

    it('should delete a property', async () => {
      const property = await createTestProperty(testUserId);

      await service.deleteProperty(property.id);

      const found = await service.getProperty(property.id);
      expect(found).toBeUndefined();
    });

    it('should track monthly cost for properties', async () => {
      const property = await service.createProperty({
        userId: testUserId,
        name: 'Storage Unit',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      expect(property.monthlyCost).toBe('150.00');
      expect(property.costStartDate).toBe('2026-01-01');
    });
  });

  describe('Location Operations', () => {
    it('should create a location in a property', async () => {
      const property = await createTestProperty(testUserId);

      const location = await service.createLocation({
        propertyId: property.id,
        name: 'Master Bedroom',
        type: 'room',
        description: 'Second floor',
      });

      expect(location).toMatchObject({
        propertyId: property.id,
        name: 'Master Bedroom',
        type: 'room',
        description: 'Second floor',
      });
    });

    it('should get a location by id with relations', async () => {
      const property = await createTestProperty(testUserId);
      const created = await createTestLocation(property.id, { name: 'Kitchen' });

      const location = await service.getLocation(created.id);

      expect(location).toBeDefined();
      expect(location?.name).toBe('Kitchen');
      expect(location?.property).toBeDefined();
      expect(location?.property.id).toBe(property.id);
    });

    it('should get all locations for a property', async () => {
      const property = await createTestProperty(testUserId);
      await createTestLocation(property.id, { name: 'Room 1' });
      await createTestLocation(property.id, { name: 'Room 2' });

      const locations = await service.getPropertyLocations(property.id);

      expect(locations).toHaveLength(2);
      expect(locations.map((l) => l.name).sort()).toEqual(['Room 1', 'Room 2']);
    });

    it('should update a location', async () => {
      const property = await createTestProperty(testUserId);
      const location = await createTestLocation(property.id, { name: 'Old' });

      const updated = await service.updateLocation(location.id, {
        name: 'Updated Location',
        description: 'New description',
      });

      expect(updated.name).toBe('Updated Location');
      expect(updated.description).toBe('New description');
    });

    it('should delete a location', async () => {
      const property = await createTestProperty(testUserId);
      const location = await createTestLocation(property.id);

      await service.deleteLocation(location.id);

      const found = await service.getLocation(location.id);
      expect(found).toBeUndefined();
    });
  });

  describe('Container Operations', () => {
    it('should create a container', async () => {
      const property = await createTestProperty(testUserId);
      const location = await createTestLocation(property.id);

      const container = await service.createContainer({
        userId: testUserId,
        currentPropertyId: property.id,
        currentLocationId: location.id,
        name: 'Moving Box #1',
        type: 'box',
        description: 'Kitchen items',
      });

      expect(container).toMatchObject({
        userId: testUserId,
        currentPropertyId: property.id,
        currentLocationId: location.id,
        name: 'Moving Box #1',
        type: 'box',
        isSealed: false,
      });
    });

    it('should get a container by id with relations', async () => {
      const property = await createTestProperty(testUserId);
      const created = await createTestContainer(testUserId, property.id, {
        name: 'Box A',
      });

      const container = await service.getContainer(created.id);

      expect(container).toBeDefined();
      expect(container?.name).toBe('Box A');
      expect(container?.currentProperty).toBeDefined();
      expect(container?.currentProperty?.id).toBe(property.id);
    });

    it('should get all containers for a user', async () => {
      const property = await createTestProperty(testUserId);
      await createTestContainer(testUserId, property.id, { name: 'Box 1' });
      await createTestContainer(testUserId, property.id, { name: 'Box 2' });

      const containers = await service.getUserContainers(testUserId);

      expect(containers).toHaveLength(2);
      expect(containers.map((c) => c.name).sort()).toEqual(['Box 1', 'Box 2']);
    });

    it('should update a container', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id);

      const updated = await service.updateContainer(container.id, {
        name: 'Updated Box',
        description: 'Fragile items',
      });

      expect(updated.name).toBe('Updated Box');
      expect(updated.description).toBe('Fragile items');
    });

    it('should delete a container', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id);

      await service.deleteContainer(container.id);

      const found = await service.getContainer(container.id);
      expect(found).toBeUndefined();
    });

    it('should seal a container', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id);

      const sealed = await service.sealContainer(container.id);

      expect(sealed.isSealed).toBe(true);
    });

    it('should unseal a container', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id, {
        isSealed: true,
      });

      const unsealed = await service.unsealContainer(container.id);

      expect(unsealed.isSealed).toBe(false);
    });

    it('should move a container to a new location', async () => {
      const property1 = await createTestProperty(testUserId, { name: 'Home' });
      const property2 = await createTestProperty(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(property2.id, { name: 'Shelf A' });

      const container = await createTestContainer(testUserId, property1.id);

      const moved = await service.moveContainer({
        containerId: container.id,
        toPropertyId: property2.id,
        toLocationId: location2.id,
        actorId: testUserId,
      });

      expect(moved.currentPropertyId).toBe(property2.id);
      expect(moved.currentLocationId).toBe(location2.id);
    });

    it('should throw error when moving non-existent container', async () => {
      await expect(
        service.moveContainer({
          containerId: '00000000-0000-0000-0000-000000000000',
          toPropertyId: '00000000-0000-0000-0000-000000000000',
        })
      ).rejects.toThrow('Container not found');
    });
  });

  describe('Item Operations', () => {
    it('should create an item', async () => {
      const property = await createTestProperty(testUserId);
      const location = await createTestLocation(property.id);

      const item = await service.createItem({
        userId: testUserId,
        name: 'Coffee Maker',
        currentPropertyId: property.id,
        currentLocationId: location.id,
        category: 'Kitchen',
        state: 'ACTIVE',
        value: '79.99',
      });

      expect(item).toMatchObject({
        userId: testUserId,
        name: 'Coffee Maker',
        currentPropertyId: property.id,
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
      const property1 = await createTestProperty(testUserId, { name: 'Home' });
      const location1 = await createTestLocation(property1.id, { name: 'Bedroom' });
      const property2 = await createTestProperty(testUserId, { name: 'Storage' });
      const location2 = await createTestLocation(property2.id, { name: 'Unit A' });

      const item = await createTestItem(testUserId, {
        currentPropertyId: property1.id,
        currentLocationId: location1.id,
      });

      const moved = await service.moveItem({
        itemId: item.id,
        toPropertyId: property2.id,
        toLocationId: location2.id,
        actorId: testUserId,
        notes: 'Moving to storage',
      });

      expect(moved.currentPropertyId).toBe(property2.id);
      expect(moved.currentLocationId).toBe(location2.id);
    });

    it('should throw error when moving non-existent item', async () => {
      await expect(
        service.moveItem({
          itemId: '00000000-0000-0000-0000-000000000000',
          toPropertyId: '00000000-0000-0000-0000-000000000000',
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
    it('should cascade delete locations when property is deleted', async () => {
      const property = await createTestProperty(testUserId);
      const location = await createTestLocation(property.id);

      await service.deleteProperty(property.id);

      const foundLocation = await service.getLocation(location.id);
      expect(foundLocation).toBeUndefined();
    });

    it('should set null on items when property is deleted', async () => {
      const property = await createTestProperty(testUserId);
      const item = await createTestItem(testUserId, {
        currentPropertyId: property.id,
      });

      await service.deleteProperty(property.id);

      const foundItem = await service.getItem(item.id);
      expect(foundItem?.currentPropertyId).toBeNull();
    });
  });
});
