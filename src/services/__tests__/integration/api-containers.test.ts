/**
 * Containers API Integration Tests
 *
 * Real-world testing of container (boxes, bins) management workflows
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

describe('Containers API Integration', () => {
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

  describe('Moving Box Workflows', () => {
    it('should create and track moving boxes during a move', async () => {
      const oldHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const oldKitchen = await createTestLocation(oldHome.id, { name: 'Kitchen', type: 'room' });

      // Create moving boxes in old home
      const box1 = await service.createContainer({
        userId: testUserId,
        name: 'Box #1 - Kitchen Dishes',
        type: 'box',
        currentPropertyId: oldHome.id,
        currentLocationId: oldKitchen.id,
      });

      const box2 = await service.createContainer({
        userId: testUserId,
        name: 'Box #2 - Kitchen Utensils',
        type: 'box',
        currentPropertyId: oldHome.id,
        currentLocationId: oldKitchen.id,
      });

      const boxes = await service.getUserContainers(testUserId);
      expect(boxes).toHaveLength(2);
      expect(boxes.every((b) => b.currentPropertyId === oldHome.id)).toBe(true);
    });

    it('should seal boxes when ready for moving', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id, {
        name: 'Box #5',
        isSealed: false,
      });

      const sealed = await service.sealContainer(container.id);

      expect(sealed.isSealed).toBe(true);
      expect(sealed.isPacked).toBe(true);
    });

    it('should unseal boxes after arrival at new location', async () => {
      const property = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, property.id, {
        name: 'Box #10',
        isSealed: true,
      });

      const unsealed = await service.unsealContainer(container.id);

      expect(unsealed.isSealed).toBe(false);
    });

    it('should move multiple boxes from old home to new home', async () => {
      const oldHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const newHome = await createTestProperty(testUserId, { name: 'New Home' });
      const newGarage = await createTestLocation(newHome.id, { name: 'Garage', type: 'room' });

      // Create boxes in old home
      const box1 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 1' });
      const box2 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 2' });
      const box3 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 3' });

      // Move all boxes to new home garage
      await service.moveContainer({
        containerId: box1.id,
        toPropertyId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      await service.moveContainer({
        containerId: box2.id,
        toPropertyId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      await service.moveContainer({
        containerId: box3.id,
        toPropertyId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      // Verify all boxes are in new location
      const containers = await service.getUserContainers(testUserId);
      expect(containers.every((c) => c.currentPropertyId === newHome.id)).toBe(true);
      expect(containers.every((c) => c.currentLocationId === newGarage.id)).toBe(true);
    });
  });

  describe('Storage Unit Box Management', () => {
    it('should organize boxes in storage unit shelves', async () => {
      const storage = await createTestProperty(testUserId, {
        name: 'Storage Unit',
        type: 'storage_unit',
      });

      const shelfA = await createTestLocation(storage.id, { name: 'Shelf A', type: 'shelf' });
      const shelfB = await createTestLocation(storage.id, { name: 'Shelf B', type: 'shelf' });

      // Place boxes on different shelves
      const box1 = await service.createContainer({
        userId: testUserId,
        name: 'Winter Clothes',
        type: 'bin',
        currentPropertyId: storage.id,
        currentLocationId: shelfA.id,
      });

      const box2 = await service.createContainer({
        userId: testUserId,
        name: 'Holiday Decorations',
        type: 'bin',
        currentPropertyId: storage.id,
        currentLocationId: shelfB.id,
      });

      const box3 = await service.createContainer({
        userId: testUserId,
        name: 'Old Electronics',
        type: 'box',
        currentPropertyId: storage.id,
        currentLocationId: shelfA.id,
      });

      // Get all containers in storage
      const allContainers = await service.getUserContainers(testUserId);
      const shelfABoxes = allContainers.filter((c) => c.currentLocationId === shelfA.id);
      const shelfBBoxes = allContainers.filter((c) => c.currentLocationId === shelfB.id);

      expect(shelfABoxes).toHaveLength(2);
      expect(shelfBBoxes).toHaveLength(1);
    });

    it('should support moving container from storage to home', async () => {
      const storage = await createTestProperty(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });
      const home = await createTestProperty(testUserId, { name: 'Home', type: 'home' });
      const homeCloset = await createTestLocation(home.id, { name: 'Closet', type: 'closet' });

      // Box starts in storage
      const container = await createTestContainer(testUserId, storage.id, {
        name: 'Seasonal Clothes',
        type: 'bin',
      });

      // Move to home closet
      const moved = await service.moveContainer({
        containerId: container.id,
        toPropertyId: home.id,
        toLocationId: homeCloset.id,
        actorId: testUserId,
      });

      expect(moved.currentPropertyId).toBe(home.id);
      expect(moved.currentLocationId).toBe(homeCloset.id);
    });
  });

  describe('Container with Items', () => {
    it('should track items inside a container', async () => {
      const home = await createTestProperty(testUserId);
      const container = await createTestContainer(testUserId, home.id, { name: 'Kitchen Box' });

      // Add items to container
      const item1 = await createTestItem(testUserId, {
        name: 'Coffee Maker',
        currentPropertyId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      const item2 = await createTestItem(testUserId, {
        name: 'Blender',
        currentPropertyId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      const item3 = await createTestItem(testUserId, {
        name: 'Toaster',
        currentPropertyId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      // Get container with items
      const fullContainer = await service.getContainer(container.id);
      expect(fullContainer?.items).toHaveLength(3);
      expect(fullContainer?.items.every((i) => i.state === 'PACKED')).toBe(true);
    });

    it('should move container with items - items follow container', async () => {
      const home1 = await createTestProperty(testUserId, { name: 'Home 1' });
      const home2 = await createTestProperty(testUserId, { name: 'Home 2' });

      const container = await createTestContainer(testUserId, home1.id, { name: 'Moving Box' });

      // Add items to container
      await createTestItem(testUserId, {
        name: 'Item 1',
        currentPropertyId: home1.id,
        currentContainerId: container.id,
      });

      await createTestItem(testUserId, {
        name: 'Item 2',
        currentPropertyId: home1.id,
        currentContainerId: container.id,
      });

      // Move container to home 2
      await service.moveContainer({
        containerId: container.id,
        toPropertyId: home2.id,
        actorId: testUserId,
      });

      // Items remain in container (their property reference may need updating separately in real implementation)
      const movedContainer = await service.getContainer(container.id);
      expect(movedContainer?.currentPropertyId).toBe(home2.id);
      expect(movedContainer?.items).toHaveLength(2);
    });
  });

  describe('Container Types', () => {
    it('should support different container types', async () => {
      const property = await createTestProperty(testUserId);

      const box = await service.createContainer({
        userId: testUserId,
        name: 'Cardboard Box',
        type: 'box',
        currentPropertyId: property.id,
      });

      const bin = await service.createContainer({
        userId: testUserId,
        name: 'Plastic Bin',
        type: 'bin',
        currentPropertyId: property.id,
      });

      const suitcase = await service.createContainer({
        userId: testUserId,
        name: 'Travel Suitcase',
        type: 'suitcase',
        currentPropertyId: property.id,
      });

      const tote = await service.createContainer({
        userId: testUserId,
        name: 'Tote Bag',
        type: 'tote',
        currentPropertyId: property.id,
      });

      expect(box.type).toBe('box');
      expect(bin.type).toBe('bin');
      expect(suitcase.type).toBe('suitcase');
      expect(tote.type).toBe('tote');
    });
  });

  describe('Realistic Moving Workflow', () => {
    it('should handle complete box lifecycle: pack -> seal -> move -> unseal', async () => {
      // Setup
      const oldHome = await createTestProperty(testUserId, { name: 'Old Home' });
      const oldBedroom = await createTestLocation(oldHome.id, { name: 'Bedroom' });
      const newHome = await createTestProperty(testUserId, { name: 'New Home' });
      const newBedroom = await createTestLocation(newHome.id, { name: 'Bedroom' });

      // 1. Create box in old home
      const box = await service.createContainer({
        userId: testUserId,
        name: 'Bedroom Items',
        type: 'box',
        currentPropertyId: oldHome.id,
        currentLocationId: oldBedroom.id,
        isSealed: false,
        isPacked: false,
      });

      expect(box.isSealed).toBe(false);

      // 2. Seal box for moving
      const sealed = await service.sealContainer(box.id);
      expect(sealed.isSealed).toBe(true);
      expect(sealed.isPacked).toBe(true);

      // 3. Move to new home
      const moved = await service.moveContainer({
        containerId: box.id,
        toPropertyId: newHome.id,
        toLocationId: newBedroom.id,
        actorId: testUserId,
      });

      expect(moved.currentPropertyId).toBe(newHome.id);
      expect(moved.currentLocationId).toBe(newBedroom.id);
      expect(moved.isSealed).toBe(true); // Still sealed after move

      // 4. Unseal at destination
      const unsealed = await service.unsealContainer(box.id);
      expect(unsealed.isSealed).toBe(false);
    });
  });
});
