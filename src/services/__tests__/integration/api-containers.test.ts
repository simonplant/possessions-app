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
  createTestBuilding,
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
      const oldHome = await createTestBuilding(testUserId, { name: 'Old Home' });
      const oldKitchen = await createTestLocation(oldHome.id, { name: 'Kitchen', type: 'room' });

      // Create moving boxes in old home
      await service.createContainer({
        userId: testUserId,
        name: 'Box #1 - Kitchen Dishes',
        type: 'box',
        currentBuildingId: oldHome.id,
        currentLocationId: oldKitchen.id,
      });

      await service.createContainer({
        userId: testUserId,
        name: 'Box #2 - Kitchen Utensils',
        type: 'box',
        currentBuildingId: oldHome.id,
        currentLocationId: oldKitchen.id,
      });

      const boxes = await service.getUserContainers(testUserId);
      expect(boxes).toHaveLength(2);
      expect(boxes.every((b) => b.currentBuildingId === oldHome.id)).toBe(true);
    });

    it('should seal boxes when ready for moving', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        name: 'Box #5',
        isSealed: false,
      });

      const sealed = await service.sealContainer(container.id);

      expect(sealed.isSealed).toBe(true);
      expect(sealed.isPacked).toBe(true);
    });

    it('should unseal boxes after arrival at new location', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        name: 'Box #10',
        isSealed: true,
      });

      const unsealed = await service.unsealContainer(container.id);

      expect(unsealed.isSealed).toBe(false);
    });

    it('should seal container with external photo URL for visual identification', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        name: 'Box #15 - Photographed',
        isSealed: false,
      });

      const externalPhotoUrl = '/uploads/container-exterior-123.jpg';
      const sealed = await service.sealContainer(container.id, externalPhotoUrl);

      expect(sealed.isSealed).toBe(true);
      expect(sealed.isPacked).toBe(true);
      expect(sealed.externalPhotoUrl).toBe(externalPhotoUrl);
    });

    it('should preserve external photo URL when container is unsealed', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        name: 'Box #16',
        isSealed: false,
      });

      // Seal with photo
      const externalPhotoUrl = '/uploads/box-16-exterior.jpg';
      await service.sealContainer(container.id, externalPhotoUrl);

      // Unseal container
      const unsealed = await service.unsealContainer(container.id);

      // Photo should be preserved for future reference
      expect(unsealed.isSealed).toBe(false);
      expect(unsealed.externalPhotoUrl).toBe(externalPhotoUrl);
    });

    it('should allow sealing without external photo (optional)', async () => {
      const building = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, building.id, {
        name: 'Box #17 - No Photo',
        isSealed: false,
      });

      const sealed = await service.sealContainer(container.id);

      expect(sealed.isSealed).toBe(true);
      expect(sealed.isPacked).toBe(true);
      expect(sealed.externalPhotoUrl).toBeNull();
    });

    it('should move multiple boxes from old home to new home', async () => {
      const oldHome = await createTestBuilding(testUserId, { name: 'Old Home' });
      const newHome = await createTestBuilding(testUserId, { name: 'New Home' });
      const newGarage = await createTestLocation(newHome.id, { name: 'Garage', type: 'room' });

      // Create boxes in old home
      const box1 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 1' });
      const box2 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 2' });
      const box3 = await createTestContainer(testUserId, oldHome.id, { name: 'Box 3' });

      // Move all boxes to new home garage
      await service.moveContainer({
        containerId: box1.id,
        toBuildingId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      await service.moveContainer({
        containerId: box2.id,
        toBuildingId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      await service.moveContainer({
        containerId: box3.id,
        toBuildingId: newHome.id,
        toLocationId: newGarage.id,
        actorId: testUserId,
      });

      // Verify all boxes are in new location
      const containers = await service.getUserContainers(testUserId);
      expect(containers.every((c) => c.currentBuildingId === newHome.id)).toBe(true);
      expect(containers.every((c) => c.currentLocationId === newGarage.id)).toBe(true);
    });
  });

  describe('Storage Unit Box Management', () => {
    it('should organize boxes in storage unit shelves', async () => {
      const storage = await createTestBuilding(testUserId, {
        name: 'Storage Unit',
        type: 'storage_unit',
      });

      const shelfA = await createTestLocation(storage.id, { name: 'Shelf A', type: 'shelf' });
      const shelfB = await createTestLocation(storage.id, { name: 'Shelf B', type: 'shelf' });

      // Place boxes on different shelves
      await service.createContainer({
        userId: testUserId,
        name: 'Winter Clothes',
        type: 'bin',
        currentBuildingId: storage.id,
        currentLocationId: shelfA.id,
      });

      await service.createContainer({
        userId: testUserId,
        name: 'Holiday Decorations',
        type: 'bin',
        currentBuildingId: storage.id,
        currentLocationId: shelfB.id,
      });

      await service.createContainer({
        userId: testUserId,
        name: 'Old Electronics',
        type: 'box',
        currentBuildingId: storage.id,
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
      const storage = await createTestBuilding(testUserId, {
        name: 'Storage',
        type: 'storage_unit',
      });
      const home = await createTestBuilding(testUserId, { name: 'Home', type: 'home' });
      const homeCloset = await createTestLocation(home.id, { name: 'Closet', type: 'closet' });

      // Box starts in storage
      const container = await createTestContainer(testUserId, storage.id, {
        name: 'Seasonal Clothes',
        type: 'bin',
      });

      // Move to home closet
      const moved = await service.moveContainer({
        containerId: container.id,
        toBuildingId: home.id,
        toLocationId: homeCloset.id,
        actorId: testUserId,
      });

      expect(moved.currentBuildingId).toBe(home.id);
      expect(moved.currentLocationId).toBe(homeCloset.id);
    });
  });

  describe('Container with Items', () => {
    it('should track items inside a container', async () => {
      const home = await createTestBuilding(testUserId);
      const container = await createTestContainer(testUserId, home.id, { name: 'Kitchen Box' });

      // Add items to container
      await createTestItem(testUserId, {
        name: 'Coffee Maker',
        currentBuildingId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      await createTestItem(testUserId, {
        name: 'Blender',
        currentBuildingId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      await createTestItem(testUserId, {
        name: 'Toaster',
        currentBuildingId: home.id,
        currentContainerId: container.id,
        state: 'PACKED',
      });

      // Get container with items
      const fullContainer = await service.getContainer(container.id);
      expect(fullContainer?.items).toHaveLength(3);
      expect(fullContainer?.items.every((i) => i.state === 'PACKED')).toBe(true);
    });

    it('should move container with items - items follow container', async () => {
      const home1 = await createTestBuilding(testUserId, { name: 'Home 1' });
      const home2 = await createTestBuilding(testUserId, { name: 'Home 2' });

      const container = await createTestContainer(testUserId, home1.id, { name: 'Moving Box' });

      // Add items to container
      await createTestItem(testUserId, {
        name: 'Item 1',
        currentBuildingId: home1.id,
        currentContainerId: container.id,
      });

      await createTestItem(testUserId, {
        name: 'Item 2',
        currentBuildingId: home1.id,
        currentContainerId: container.id,
      });

      // Move container to home 2
      await service.moveContainer({
        containerId: container.id,
        toBuildingId: home2.id,
        actorId: testUserId,
      });

      // Items remain in container (their building reference may need updating separately in real implementation)
      const movedContainer = await service.getContainer(container.id);
      expect(movedContainer?.currentBuildingId).toBe(home2.id);
      expect(movedContainer?.items).toHaveLength(2);
    });
  });

  describe('Container Types', () => {
    it('should support different container types', async () => {
      const building = await createTestBuilding(testUserId);

      const box = await service.createContainer({
        userId: testUserId,
        name: 'Cardboard Box',
        type: 'box',
        currentBuildingId: building.id,
      });

      const bin = await service.createContainer({
        userId: testUserId,
        name: 'Plastic Bin',
        type: 'bin',
        currentBuildingId: building.id,
      });

      const suitcase = await service.createContainer({
        userId: testUserId,
        name: 'Travel Suitcase',
        type: 'suitcase',
        currentBuildingId: building.id,
      });

      const tote = await service.createContainer({
        userId: testUserId,
        name: 'Tote Bag',
        type: 'tote',
        currentBuildingId: building.id,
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
      const oldHome = await createTestBuilding(testUserId, { name: 'Old Home' });
      const oldBedroom = await createTestLocation(oldHome.id, { name: 'Bedroom' });
      const newHome = await createTestBuilding(testUserId, { name: 'New Home' });
      const newBedroom = await createTestLocation(newHome.id, { name: 'Bedroom' });

      // 1. Create box in old home
      const box = await service.createContainer({
        userId: testUserId,
        name: 'Bedroom Items',
        type: 'box',
        currentBuildingId: oldHome.id,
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
        toBuildingId: newHome.id,
        toLocationId: newBedroom.id,
        actorId: testUserId,
      });

      expect(moved.currentBuildingId).toBe(newHome.id);
      expect(moved.currentLocationId).toBe(newBedroom.id);
      expect(moved.isSealed).toBe(true); // Still sealed after move

      // 4. Unseal at destination
      const unsealed = await service.unsealContainer(box.id);
      expect(unsealed.isSealed).toBe(false);
    });

    it('should preserve external photo throughout seal -> move -> unseal workflow', async () => {
      // Setup
      const oldHome = await createTestBuilding(testUserId, { name: 'Old Home' });
      const oldKitchen = await createTestLocation(oldHome.id, { name: 'Kitchen' });
      const newHome = await createTestBuilding(testUserId, { name: 'New Home' });
      const newKitchen = await createTestLocation(newHome.id, { name: 'Kitchen' });

      // 1. Create box
      const box = await service.createContainer({
        userId: testUserId,
        name: 'Kitchen Appliances',
        type: 'box',
        currentBuildingId: oldHome.id,
        currentLocationId: oldKitchen.id,
        isSealed: false,
        isPacked: false,
      });

      // 2. Seal with external photo (showing QR code/label for identification)
      const externalPhotoUrl = '/uploads/kitchen-box-exterior.jpg';
      const sealed = await service.sealContainer(box.id, externalPhotoUrl);
      expect(sealed.externalPhotoUrl).toBe(externalPhotoUrl);

      // 3. Move to new home - photo should persist
      const moved = await service.moveContainer({
        containerId: box.id,
        toBuildingId: newHome.id,
        toLocationId: newKitchen.id,
        actorId: testUserId,
      });
      expect(moved.externalPhotoUrl).toBe(externalPhotoUrl);

      // 4. Unseal at destination - photo should still be available
      const unsealed = await service.unsealContainer(box.id);
      expect(unsealed.externalPhotoUrl).toBe(externalPhotoUrl);

      // 5. Verify photo is accessible via getContainer
      const retrieved = await service.getContainer(box.id);
      expect(retrieved?.externalPhotoUrl).toBe(externalPhotoUrl);
    });
  });
});
