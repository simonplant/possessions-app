/**
 * Items API Integration Tests
 *
 * Real-world testing of item tracking and state management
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

describe('Items API Integration', () => {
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

  describe('Item Creation and Basic Operations', () => {
    it('should create item with complete details', async () => {
      const home = await createTestProperty(testUserId, { name: 'Home' });
      const livingRoom = await createTestLocation(home.id, { name: 'Living Room' });

      const item = await service.createItem({
        userId: testUserId,
        name: 'Samsung 65" TV',
        description: 'QLED 4K Smart TV',
        category: 'Electronics',
        subCategory: 'Television',
        currentPropertyId: home.id,
        currentLocationId: livingRoom.id,
        state: 'ACTIVE',
        quantity: '1',
        value: '1299.99',
        purchaseDate: '2024-11-15',
        purchasePrice: '1299.99',
      });

      expect(item.name).toBe('Samsung 65" TV');
      expect(item.category).toBe('Electronics');
      expect(item.value).toBe('1299.99');
      expect(item.state).toBe('ACTIVE');
    });

    it('should create multiple items in same location', async () => {
      const home = await createTestProperty(testUserId);
      const kitchen = await createTestLocation(home.id, { name: 'Kitchen' });

      const item1 = await createTestItem(testUserId, {
        name: 'Coffee Maker',
        currentPropertyId: home.id,
        currentLocationId: kitchen.id,
        category: 'Kitchen',
      });

      const item2 = await createTestItem(testUserId, {
        name: 'Blender',
        currentPropertyId: home.id,
        currentLocationId: kitchen.id,
        category: 'Kitchen',
      });

      const item3 = await createTestItem(testUserId, {
        name: 'Toaster',
        currentPropertyId: home.id,
        currentLocationId: kitchen.id,
        category: 'Kitchen',
      });

      const allItems = await service.getUserItems(testUserId);
      expect(allItems).toHaveLength(3);
      expect(allItems.every((i) => i.currentLocationId === kitchen.id)).toBe(true);
    });
  });

  describe('Item Movement Between Locations', () => {
    it('should move item from one room to another', async () => {
      const home = await createTestProperty(testUserId);
      const bedroom = await createTestLocation(home.id, { name: 'Bedroom' });
      const office = await createTestLocation(home.id, { name: 'Office' });

      const item = await createTestItem(testUserId, {
        name: 'Laptop',
        currentPropertyId: home.id,
        currentLocationId: bedroom.id,
      });

      // Move laptop to office
      const moved = await service.moveItem({
        itemId: item.id,
        toLocationId: office.id,
        actorId: testUserId,
        notes: 'Setting up home office',
      });

      expect(moved.currentLocationId).toBe(office.id);
    });

    it('should move item from home to storage unit', async () => {
      const home = await createTestProperty(testUserId, { name: 'Home', type: 'home' });
      const storage = await createTestProperty(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });
      const storageShelf = await createTestLocation(storage.id, { name: 'Shelf A' });

      const item = await createTestItem(testUserId, {
        name: 'Winter Clothes',
        currentPropertyId: home.id,
      });

      // Move to storage
      const moved = await service.moveItem({
        itemId: item.id,
        toPropertyId: storage.id,
        toLocationId: storageShelf.id,
        actorId: testUserId,
        notes: 'Storing for summer',
      });

      expect(moved.currentPropertyId).toBe(storage.id);
      expect(moved.currentLocationId).toBe(storageShelf.id);
    });

    it('should move item into a container', async () => {
      const home = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, home.id, { name: 'Moving Box' });

      const item = await createTestItem(testUserId, {
        name: 'Books',
        currentPropertyId: home.id,
        state: 'ACTIVE',
      });

      // Pack item into container
      const packed = await service.moveItem({
        itemId: item.id,
        toContainerId: container.id,
        actorId: testUserId,
      });

      expect(packed.currentContainerId).toBe(container.id);
    });
  });

  describe('Item State Management', () => {
    it('should change item from ACTIVE to PACKED', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      const packed = await service.changeItemState({
        itemId: item.id,
        newState: 'PACKED',
        actorId: testUserId,
        notes: 'Packed in Box #5',
      });

      expect(packed.state).toBe('PACKED');
    });

    it('should change item from PACKED to IN_TRANSIT', async () => {
      const item = await createTestItem(testUserId, { state: 'PACKED' });

      const inTransit = await service.changeItemState({
        itemId: item.id,
        newState: 'IN_TRANSIT',
        actorId: testUserId,
        notes: 'Loaded on moving truck',
      });

      expect(inTransit.state).toBe('IN_TRANSIT');
    });

    it('should change item from IN_TRANSIT to ACTIVE after delivery', async () => {
      const item = await createTestItem(testUserId, { state: 'IN_TRANSIT' });

      const delivered = await service.changeItemState({
        itemId: item.id,
        newState: 'ACTIVE',
        actorId: testUserId,
        notes: 'Delivered and unpacked',
      });

      expect(delivered.state).toBe('ACTIVE');
    });

    it('should handle LOANED state for items', async () => {
      const item = await service.createItem({
        userId: testUserId,
        name: 'Power Drill',
        state: 'ACTIVE',
      });

      // Update to loaned state with details
      const loaned = await service.updateItem(item.id, {
        state: 'LOANED',
        loanedTo: 'John Smith',
        loanedDate: '2026-01-05',
        expectedReturnDate: '2026-01-20',
      });

      expect(loaned.state).toBe('LOANED');
      expect(loaned.loanedTo).toBe('John Smith');
      expect(loaned.expectedReturnDate).toBe('2026-01-20');
    });

    it('should handle UNKNOWN state when item cannot be found', async () => {
      const item = await createTestItem(testUserId, { state: 'ACTIVE' });

      const unknown = await service.changeItemState({
        itemId: item.id,
        newState: 'UNKNOWN',
        actorId: testUserId,
        notes: 'Cannot locate this item',
      });

      expect(unknown.state).toBe('UNKNOWN');
    });
  });

  describe('Item Categories and Organization', () => {
    it('should organize items by category', async () => {
      await createTestItem(testUserId, { name: 'TV', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Laptop', category: 'Electronics' });
      await createTestItem(testUserId, { name: 'Couch', category: 'Furniture' });
      await createTestItem(testUserId, { name: 'Dining Table', category: 'Furniture' });
      await createTestItem(testUserId, { name: 'Winter Jacket', category: 'Clothing' });

      const allItems = await service.getUserItems(testUserId);
      const electronics = allItems.filter((i) => i.category === 'Electronics');
      const furniture = allItems.filter((i) => i.category === 'Furniture');
      const clothing = allItems.filter((i) => i.category === 'Clothing');

      expect(electronics).toHaveLength(2);
      expect(furniture).toHaveLength(2);
      expect(clothing).toHaveLength(1);
    });

    it('should support subcategories for detailed organization', async () => {
      await service.createItem({
        userId: testUserId,
        name: 'LED TV',
        state: 'ACTIVE',
        category: 'Electronics',
        subCategory: 'Television',
      });

      await service.createItem({
        userId: testUserId,
        name: 'MacBook Pro',
        state: 'ACTIVE',
        category: 'Electronics',
        subCategory: 'Computer',
      });

      await service.createItem({
        userId: testUserId,
        name: 'iPhone',
        state: 'ACTIVE',
        category: 'Electronics',
        subCategory: 'Mobile Device',
      });

      const items = await service.getUserItems(testUserId);
      expect(items.every((i) => i.category === 'Electronics')).toBe(true);
      expect(items.map((i) => i.subCategory).sort()).toEqual([
        'Computer',
        'Mobile Device',
        'Television',
      ]);
    });
  });

  describe('Item Financial Tracking', () => {
    it('should track purchase price and current value', async () => {
      const item = await service.createItem({
        userId: testUserId,
        name: 'Laptop',
        state: 'ACTIVE',
        purchaseDate: '2023-06-15',
        purchasePrice: '1500.00',
        currentValue: '800.00',
      });

      expect(item.purchasePrice).toBe('1500.00');
      expect(item.currentValue).toBe('800.00');

      // Calculate depreciation
      const depreciation = parseFloat(item.purchasePrice!) - parseFloat(item.currentValue!);
      expect(depreciation).toBe(700.0);
    });

    it('should calculate total value of all items', async () => {
      await createTestItem(testUserId, { name: 'TV', value: '1200.00' });
      await createTestItem(testUserId, { name: 'Sofa', value: '800.00' });
      await createTestItem(testUserId, { name: 'Bed', value: '1500.00' });
      await createTestItem(testUserId, { name: 'Desk', value: '350.00' });

      const items = await service.getUserItems(testUserId);
      const totalValue = items.reduce((sum, item) => {
        return sum + parseFloat(item.value || '0');
      }, 0);

      expect(totalValue).toBe(3850.0);
    });
  });

  describe('Realistic Item Workflows', () => {
    it('should track item throughout entire moving process', async () => {
      // Setup
      const oldHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const oldBedroom = await createTestLocation(oldHome.id, { name: 'Bedroom' });
      const newHome = await createTestProperty(testUserId, { name: 'New Home' });
      const newBedroom = await createTestLocation(newHome.id, { name: 'Bedroom' });
      const movingBox = await createTestContainer(testUserId, oldHome.id, { name: 'Box #3' });

      // 1. Item starts ACTIVE in old bedroom
      const item = await service.createItem({
        userId: testUserId,
        name: 'Bedside Lamp',
        state: 'ACTIVE',
        currentPropertyId: oldHome.id,
        currentLocationId: oldBedroom.id,
        value: '45.00',
      });

      expect(item.state).toBe('ACTIVE');

      // 2. Pack into box
      const packed = await service.moveItem({
        itemId: item.id,
        toContainerId: movingBox.id,
        actorId: testUserId,
      });

      await service.changeItemState({
        itemId: item.id,
        newState: 'PACKED',
        actorId: testUserId,
      });

      const packedItem = await service.getItem(item.id);
      expect(packedItem?.state).toBe('PACKED');
      expect(packedItem?.currentContainerId).toBe(movingBox.id);

      // 3. Set to IN_TRANSIT during move
      await service.changeItemState({
        itemId: item.id,
        newState: 'IN_TRANSIT',
        actorId: testUserId,
      });

      // 4. Arrive at new home - remove from container by updating directly
      await service.updateItem(item.id, {
        currentPropertyId: newHome.id,
        currentLocationId: newBedroom.id,
        currentContainerId: null, // Explicitly set to null to remove from container
      });

      // 5. Unpack - back to ACTIVE
      await service.changeItemState({
        itemId: item.id,
        newState: 'ACTIVE',
        actorId: testUserId,
      });

      const finalItem = await service.getItem(item.id);
      expect(finalItem?.state).toBe('ACTIVE');
      expect(finalItem?.currentPropertyId).toBe(newHome.id);
      expect(finalItem?.currentLocationId).toBe(newBedroom.id);
      expect(finalItem?.currentContainerId).toBeNull();
    });

    it('should handle seasonal item rotation between home and storage', async () => {
      const home = await createTestProperty(testUserId, { name: 'Home' });
      const homeCloset = await createTestLocation(home.id, { name: 'Closet' });
      const storage = await createTestProperty(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });
      const storageShelf = await createTestLocation(storage.id, { name: 'Shelf B' });

      // Winter: Store summer items
      const summerItem = await service.createItem({
        userId: testUserId,
        name: 'Summer Clothes Bin',
        state: 'ACTIVE',
        currentPropertyId: home.id,
        currentLocationId: homeCloset.id,
      });

      // Move to storage for winter
      await service.moveItem({
        itemId: summerItem.id,
        toPropertyId: storage.id,
        toLocationId: storageShelf.id,
        actorId: testUserId,
      });

      await service.changeItemState({
        itemId: summerItem.id,
        newState: 'STORED',
        actorId: testUserId,
      });

      let item = await service.getItem(summerItem.id);
      expect(item?.currentPropertyId).toBe(storage.id);
      expect(item?.state).toBe('STORED');

      // Summer: Retrieve from storage
      await service.moveItem({
        itemId: summerItem.id,
        toPropertyId: home.id,
        toLocationId: homeCloset.id,
        actorId: testUserId,
      });

      await service.changeItemState({
        itemId: summerItem.id,
        newState: 'ACTIVE',
        actorId: testUserId,
      });

      item = await service.getItem(summerItem.id);
      expect(item?.currentPropertyId).toBe(home.id);
      expect(item?.state).toBe('ACTIVE');
    });
  });
});
