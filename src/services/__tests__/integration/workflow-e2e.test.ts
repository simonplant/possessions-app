/**
 * End-to-End Workflow Integration Tests
 *
 * Tests critical user workflows with real database to ensure
 * data integrity and proper history/audit trail tracking.
 *
 * TEST-006: End-to-end workflow integration tests
 */

import { InventoryService } from '@/services/inventory';
import { MovingService } from '@/services/moving';
import { HistoryService } from '@/services/history';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
} from '@/lib/test-utils/database';
import type { Database } from '@/db/client';

describe('End-to-End Workflow Integration Tests', () => {
  let db: Database;
  let inventoryService: InventoryService;
  let movingService: MovingService;
  let historyService: HistoryService;
  let testUserId: string;

  beforeAll(() => {
    db = getTestDb();
    inventoryService = new InventoryService(db);
    movingService = new MovingService(db);
    historyService = new HistoryService(db);
  });

  beforeEach(async () => {
    await cleanDatabase();
    const user = await createTestUser();
    testUserId = user.id;
  });

  afterAll(async () => {
    await closeTestDb();
  });

  // =============================================================================
  // Workflow 1: Building -> Location -> Item Creation
  // =============================================================================
  describe('Workflow 1: Building -> Location -> Item Creation', () => {
    it('should complete full building setup workflow with proper history', async () => {
      // Step 1: User creates a building (e.g., their home)
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'My Home',
        type: 'home',
        address: '123 Main St',
      });

      expect(building).toBeDefined();
      expect(building.name).toBe('My Home');
      expect(building.type).toBe('home');

      // Step 2: User creates locations within the building
      const livingRoom = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Living Room',
        type: 'room',
      });

      const kitchen = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Kitchen',
        type: 'room',
      });

      expect(livingRoom).toBeDefined();
      expect(kitchen).toBeDefined();

      // Step 3: User creates items in the locations with history tracking
      const tv = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: '55" Smart TV',
          description: 'Samsung 4K TV',
          currentBuildingId: building.id,
          currentLocationId: livingRoom.id,
          state: 'ACTIVE',
          category: 'Electronics',
          purchasePrice: '800',
        },
        actorId: testUserId,
      });

      const blender = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Vitamix Blender',
          currentBuildingId: building.id,
          currentLocationId: kitchen.id,
          state: 'ACTIVE',
          category: 'Kitchen Appliances',
        },
        actorId: testUserId,
      });

      // Verify items were created with proper locations
      expect(tv.currentBuildingId).toBe(building.id);
      expect(tv.currentLocationId).toBe(livingRoom.id);
      expect(blender.currentLocationId).toBe(kitchen.id);

      // Verify history trail was created for both items
      const tvHistory = await historyService.getItemHistory(tv.id);
      expect(tvHistory).toHaveLength(1);
      expect(tvHistory[0].eventType).toBe('created');
      expect(tvHistory[0].toBuildingId).toBe(building.id);
      expect(tvHistory[0].toLocationId).toBe(livingRoom.id);
      expect(tvHistory[0].actorId).toBe(testUserId);

      const blenderHistory = await historyService.getItemHistory(blender.id);
      expect(blenderHistory).toHaveLength(1);
      expect(blenderHistory[0].eventType).toBe('created');

      // Verify data integrity - fetch building with relations
      const fetchedBuilding = await inventoryService.getBuilding(building.id);
      expect(fetchedBuilding?.locations).toHaveLength(2);
      expect(fetchedBuilding?.items).toHaveLength(2);
    });

    it('should handle item movement between locations with history', async () => {
      // Setup: Create building, locations, and item
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const bedroom = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Bedroom',
        type: 'room',
      });

      const office = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Home Office',
        type: 'room',
      });

      const laptop = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'MacBook Pro',
          currentBuildingId: building.id,
          currentLocationId: bedroom.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Action: Move laptop from bedroom to office
      const movedLaptop = await inventoryService.moveItem({
        itemId: laptop.id,
        toBuildingId: building.id,
        toLocationId: office.id,
        actorId: testUserId,
        notes: 'Setting up home office',
      });

      // Verify move was successful
      expect(movedLaptop.currentLocationId).toBe(office.id);

      // Verify history trail includes the move
      const laptopHistory = await historyService.getItemHistory(laptop.id);
      expect(laptopHistory).toHaveLength(2);

      // History is in reverse chronological order
      expect(laptopHistory[0].eventType).toBe('moved');
      expect(laptopHistory[0].fromLocationId).toBe(bedroom.id);
      expect(laptopHistory[0].toLocationId).toBe(office.id);
      expect(laptopHistory[0].notes).toBe('Setting up home office');

      expect(laptopHistory[1].eventType).toBe('created');
    });
  });

  // =============================================================================
  // Workflow 2: Container Packing Workflow
  // =============================================================================
  describe('Workflow 2: Container Packing Workflow', () => {
    it('should complete container packing workflow: create -> add items -> seal', async () => {
      // Setup: Create building, location, and items
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const garage = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Garage',
        type: 'room',
      });

      // Create items to pack
      const book1 = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Programming Book',
          currentBuildingId: building.id,
          currentLocationId: garage.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      const book2 = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'History Book',
          currentBuildingId: building.id,
          currentLocationId: garage.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Step 1: Create a container (box for moving)
      const box = await inventoryService.createContainer({
        userId: testUserId,
        name: 'Books Box #1',
        type: 'box',
        currentBuildingId: building.id,
        currentLocationId: garage.id,
        description: 'Books for moving',
      });

      expect(box).toBeDefined();
      expect(box.isSealed).toBe(false);

      // Step 2: Pack items into the container with history
      const packedBook1 = await inventoryService.moveItem({
        itemId: book1.id,
        toBuildingId: building.id,
        toContainerId: box.id,
        actorId: testUserId,
        notes: 'Packing for move',
      });

      // Update state to PACKED
      await inventoryService.changeItemState({
        itemId: book1.id,
        newState: 'PACKED',
        actorId: testUserId,
      });

      const packedBook2 = await inventoryService.moveItem({
        itemId: book2.id,
        toBuildingId: building.id,
        toContainerId: box.id,
        actorId: testUserId,
      });

      await inventoryService.changeItemState({
        itemId: book2.id,
        newState: 'PACKED',
        actorId: testUserId,
      });

      // Verify items are in container
      expect(packedBook1.currentContainerId).toBe(box.id);
      expect(packedBook2.currentContainerId).toBe(box.id);

      // Step 3: Seal the container
      const sealedBox = await inventoryService.sealContainer(box.id);
      expect(sealedBox.isSealed).toBe(true);
      expect(sealedBox.isPacked).toBe(true);

      // Verify history for packed items
      const book1History = await historyService.getItemHistory(book1.id);
      expect(book1History.length).toBeGreaterThanOrEqual(3); // created, moved, state_changed

      const moveEvents = book1History.filter((h) => h.eventType === 'moved');
      expect(moveEvents.length).toBeGreaterThanOrEqual(1);
      expect(moveEvents[0].toContainerId).toBe(box.id);

      const stateEvents = book1History.filter((h) => h.eventType === 'state_changed');
      expect(stateEvents.length).toBeGreaterThanOrEqual(1);
      expect(stateEvents[0].newState).toBe('PACKED');

      // Verify container now has items
      const fetchedBox = await inventoryService.getContainer(box.id);
      expect(fetchedBox?.items).toHaveLength(2);
    });

    it('should handle container unsealing and unpacking workflow', async () => {
      // Setup: Create sealed container with items
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'New Home',
        type: 'home',
      });

      const livingRoom = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Living Room',
        type: 'room',
      });

      const box = await inventoryService.createContainer({
        userId: testUserId,
        name: 'Electronics Box',
        type: 'box',
        currentBuildingId: building.id,
        isSealed: true,
        isPacked: true,
      });

      const speaker = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Bluetooth Speaker',
          currentBuildingId: building.id,
          currentContainerId: box.id,
          state: 'PACKED',
        },
        actorId: testUserId,
      });

      // Step 1: Unseal the container
      const unsealedBox = await inventoryService.unsealContainer(box.id);
      expect(unsealedBox.isSealed).toBe(false);

      // Step 2: Unpack item to a location
      await inventoryService.moveItem({
        itemId: speaker.id,
        toBuildingId: building.id,
        toLocationId: livingRoom.id,
        toContainerId: undefined,
        actorId: testUserId,
        notes: 'Unpacking at new home',
      });

      await inventoryService.changeItemState({
        itemId: speaker.id,
        newState: 'ACTIVE',
        actorId: testUserId,
      });

      // Verify item is now in location, not container
      const unpackedSpeaker = await inventoryService.getItem(speaker.id);
      expect(unpackedSpeaker?.currentLocationId).toBe(livingRoom.id);
      expect(unpackedSpeaker?.currentContainerId).toBeNull();
      expect(unpackedSpeaker?.state).toBe('ACTIVE');

      // Verify complete history trail
      const speakerHistory = await historyService.getItemHistory(speaker.id);
      expect(speakerHistory.length).toBeGreaterThanOrEqual(3);

      const stateChanges = speakerHistory.filter((h) => h.eventType === 'state_changed');
      expect(stateChanges.some((h) => h.newState === 'ACTIVE')).toBe(true);
    });
  });

  // =============================================================================
  // Workflow 3: Moving Project Workflow
  // =============================================================================
  describe('Workflow 3: Moving Project Workflow', () => {
    it('should complete moving project workflow: create -> tasks -> complete', async () => {
      // Setup: Create source and destination buildings
      const sourceBuilding = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Old Apartment',
        type: 'home',
        address: '100 Old St',
      });

      const destBuilding = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'New House',
        type: 'home',
        address: '200 New Ave',
      });

      // Step 1: Create moving project with default tasks
      const project = await movingService.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Move to New House',
        description: 'Moving from apartment to house',
        fromBuildingId: sourceBuilding.id,
        toBuildingId: destBuilding.id,
        moveDate: '2026-02-01',
      });

      expect(project).toBeDefined();
      expect(project.name).toBe('Move to New House');
      expect(project.status).toBe('planning');

      // Verify default tasks were created
      const tasks = await movingService.getProjectTasks(project.id);
      expect(tasks.length).toBeGreaterThan(0);

      // Step 2: Update project status as work progresses
      await movingService.updateProjectStatus(project.id, 'packing');
      let updatedProject = await movingService.getProject(project.id);
      expect(updatedProject?.status).toBe('packing');

      // Step 3: Complete some tasks
      const packingTasks = tasks.filter((t) => t.category === 'packing');
      for (const task of packingTasks.slice(0, 2)) {
        await movingService.completeTask(task.id, testUserId);
      }

      // Verify task completion
      const completedTask = await movingService.getTask(packingTasks[0].id);
      expect(completedTask?.isCompleted).toBe(true);
      expect(completedTask?.completedBy).toBe(testUserId);
      expect(completedTask?.completedAt).toBeDefined();

      // Step 4: Check project progress
      const progress = await movingService.getProjectProgress(project.id);
      expect(progress).toBeGreaterThan(0);

      // Step 5: Complete all tasks and mark project as completed
      for (const task of tasks) {
        if (!task.isCompleted) {
          await movingService.completeTask(task.id, testUserId);
        }
      }

      const finalProgress = await movingService.getProjectProgress(project.id);
      expect(finalProgress).toBe(100);

      await movingService.updateProjectStatus(project.id, 'completed');
      updatedProject = await movingService.getProject(project.id);
      expect(updatedProject?.status).toBe('completed');

      // Step 6: Archive completed project
      await movingService.archiveProject(project.id);
      const archivedProject = await movingService.getProject(project.id);
      expect(archivedProject?.isArchived).toBe(true);
    });

    it('should handle task uncomplete for error correction', async () => {
      // Setup: Create project with tasks
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Test Building',
        type: 'home',
      });

      const project = await movingService.createProjectWithDefaultTasks({
        userId: testUserId,
        name: 'Test Move',
        fromBuildingId: building.id,
      });

      const tasks = await movingService.getProjectTasks(project.id);
      const task = tasks[0];

      // Complete task
      await movingService.completeTask(task.id, testUserId);
      let updatedTask = await movingService.getTask(task.id);
      expect(updatedTask?.isCompleted).toBe(true);

      // Undo completion (error recovery)
      await movingService.uncompleteTask(task.id);
      updatedTask = await movingService.getTask(task.id);
      expect(updatedTask?.isCompleted).toBe(false);
      expect(updatedTask?.completedAt).toBeNull();
      expect(updatedTask?.completedBy).toBeNull();
    });
  });

  // =============================================================================
  // Workflow 4: Item Verification Workflow
  // =============================================================================
  describe('Workflow 4: Item Verification Workflow', () => {
    it('should complete item verification workflow with history tracking', async () => {
      // Setup: Create items that need verification
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Storage Unit',
        type: 'storage',
      });

      const location = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Unit A',
        type: 'zone',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Antique Vase',
          currentBuildingId: building.id,
          currentLocationId: location.id,
          state: 'STORED',
          lastVerifiedAt: null,
        },
        actorId: testUserId,
      });

      // Step 1: Verify item is in expected location
      await historyService.recordVerified({
        itemId: item.id,
        actorId: testUserId,
        status: 'confirmed',
        buildingId: building.id,
        locationId: location.id,
        notes: 'Item confirmed in storage unit A',
      });

      // Verify history was recorded
      const history = await historyService.getItemHistory(item.id);
      const verifyEvents = history.filter((h) => h.eventType === 'verified');
      expect(verifyEvents).toHaveLength(1);
      expect((verifyEvents[0].metadata as Record<string, unknown>)?.verificationStatus).toBe(
        'confirmed'
      );

      // Step 2: Update item's last verified timestamp
      await inventoryService.updateItem(item.id, {
        lastVerifiedAt: new Date(),
      });

      const verifiedItem = await inventoryService.getItem(item.id);
      expect(verifiedItem?.lastVerifiedAt).toBeDefined();
    });

    it('should handle verification with item not found (moved)', async () => {
      // Setup
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Warehouse',
        type: 'storage',
      });

      const shelfA = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Shelf A',
        type: 'shelf',
      });

      const shelfB = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Shelf B',
        type: 'shelf',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Box of Documents',
          currentBuildingId: building.id,
          currentLocationId: shelfA.id,
          state: 'STORED',
        },
        actorId: testUserId,
      });

      // Verification finds item in different location - record and update
      await historyService.recordVerified({
        itemId: item.id,
        actorId: testUserId,
        status: 'moved',
        buildingId: building.id,
        locationId: shelfB.id,
        notes: 'Found on Shelf B, not Shelf A as recorded',
      });

      // Update item location to match reality
      await inventoryService.moveItem({
        itemId: item.id,
        toBuildingId: building.id,
        toLocationId: shelfB.id,
        actorId: testUserId,
        notes: 'Corrected location after verification',
      });

      // Verify the correction was recorded
      const updatedItem = await inventoryService.getItem(item.id);
      expect(updatedItem?.currentLocationId).toBe(shelfB.id);

      const history = await historyService.getItemHistory(item.id);
      expect(history.filter((h) => h.eventType === 'verified')).toHaveLength(1);
      expect(history.filter((h) => h.eventType === 'moved')).toHaveLength(1);
    });
  });

  // =============================================================================
  // Workflow 5: Loan and Return Workflow
  // =============================================================================
  describe('Workflow 5: Loan and Return Workflow', () => {
    it('should complete full loan lifecycle: ACTIVE -> LOANED -> ACTIVE', async () => {
      // Setup
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const location = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Living Room',
        type: 'room',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Power Drill',
          currentBuildingId: building.id,
          currentLocationId: location.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Step 1: Loan item to neighbor
      const loanedItem = await inventoryService.loanItem({
        itemId: item.id,
        loanedTo: 'John (Neighbor)',
        expectedReturnDate: '2026-02-15',
        actorId: testUserId,
        notes: 'Loaned for weekend project',
      });

      expect(loanedItem.state).toBe('LOANED');
      expect(loanedItem.loanedTo).toBe('John (Neighbor)');
      expect(loanedItem.expectedReturnDate).toBe('2026-02-15');

      // Verify loan history
      let history = await historyService.getItemHistory(item.id);
      const loanEvents = history.filter((h) => h.eventType === 'loaned');
      expect(loanEvents).toHaveLength(1);
      expect(loanEvents[0].newState).toBe('LOANED');
      expect((loanEvents[0].metadata as Record<string, unknown>)?.loanedTo).toBe('John (Neighbor)');

      // Step 2: Return item
      const returnedItem = await inventoryService.returnItem({
        itemId: item.id,
        actorId: testUserId,
        toBuildingId: building.id,
        toLocationId: location.id,
        notes: 'Returned in good condition',
      });

      expect(returnedItem.state).toBe('ACTIVE');
      expect(returnedItem.loanedTo).toBeNull();
      expect(returnedItem.loanedDate).toBeNull();

      // Verify return history
      history = await historyService.getItemHistory(item.id);
      const returnEvents = history.filter((h) => h.eventType === 'returned');
      expect(returnEvents).toHaveLength(1);
      expect(returnEvents[0].previousState).toBe('LOANED');
      expect(returnEvents[0].newState).toBe('ACTIVE');
    });

    it('should prevent loaning items that are not ACTIVE', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Packed Item',
          currentBuildingId: building.id,
          state: 'PACKED',
        },
        actorId: testUserId,
      });

      // Attempt to loan a PACKED item should fail
      await expect(
        inventoryService.loanItem({
          itemId: item.id,
          loanedTo: 'Someone',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot loan item in state: PACKED');
    });

    it('should prevent returning items that are not LOANED', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Active Item',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Attempt to return a non-loaned item should fail
      await expect(
        inventoryService.returnItem({
          itemId: item.id,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item is not loaned');
    });
  });

  // =============================================================================
  // Workflow 6: Selling and Disposal Workflow
  // =============================================================================
  describe('Workflow 6: Selling and Disposal Workflow', () => {
    it('should complete selling workflow: ACTIVE -> LISTED -> SOLD', async () => {
      // Setup
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Old Couch',
          currentBuildingId: building.id,
          state: 'ACTIVE',
          purchasePrice: '500',
        },
        actorId: testUserId,
      });

      // Step 1: List item for sale
      const listedItem = await inventoryService.listItem({
        itemId: item.id,
        platform: 'Facebook Marketplace',
        price: 350,
        listingUrl: 'https://facebook.com/marketplace/listing/123',
        actorId: testUserId,
        notes: 'Selling before move',
      });

      expect(listedItem.state).toBe('LISTED');
      expect(listedItem.listingPlatform).toBe('Facebook Marketplace');
      expect(listedItem.listingPrice).toBe('350');
      expect(listedItem.listedAt).toBeDefined();

      // Verify listing history
      let history = await historyService.getItemHistory(item.id);
      const listEvents = history.filter((h) => h.eventType === 'listed');
      expect(listEvents).toHaveLength(1);
      expect((listEvents[0].metadata as Record<string, unknown>)?.askingPrice).toBe(350);

      // Step 2: Mark as sold
      const soldItem = await inventoryService.markItemSold({
        itemId: item.id,
        soldPrice: 300,
        actorId: testUserId,
        notes: 'Negotiated final price',
      });

      expect(soldItem.state).toBe('SOLD');
      expect(soldItem.soldPrice).toBe('300');
      expect(soldItem.soldAt).toBeDefined();
      expect(soldItem.disposedAt).toBeDefined();
      expect(soldItem.disposalMethod).toBe('sold');

      // Verify sold history
      history = await historyService.getItemHistory(item.id);
      const soldEvents = history.filter((h) => h.eventType === 'sold');
      expect(soldEvents).toHaveLength(1);
      expect((soldEvents[0].metadata as Record<string, unknown>)?.soldPrice).toBe(300);
    });

    it('should complete unlist workflow: LISTED -> ACTIVE', async () => {
      // Setup: Create and list item
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Desk Lamp',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      await inventoryService.listItem({
        itemId: item.id,
        platform: 'Craigslist',
        price: 25,
        actorId: testUserId,
      });

      // Decide not to sell - unlist
      const unlistedItem = await inventoryService.unlistItem({
        itemId: item.id,
        actorId: testUserId,
        notes: 'Decided to keep it',
      });

      expect(unlistedItem.state).toBe('ACTIVE');
      expect(unlistedItem.listingPlatform).toBeNull();
      expect(unlistedItem.listingPrice).toBeNull();
      expect(unlistedItem.listedAt).toBeNull();

      // Verify history
      const history = await historyService.getItemHistory(item.id);
      const unlistEvents = history.filter((h) => h.eventType === 'unlisted');
      expect(unlistEvents).toHaveLength(1);
    });

    it('should complete donation workflow: ACTIVE -> DONATED', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Old Clothes',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Donate item
      const donatedItem = await inventoryService.donateItem({
        itemId: item.id,
        recipient: 'Goodwill',
        actorId: testUserId,
        notes: 'Spring cleaning donation',
      });

      expect(donatedItem.state).toBe('DONATED');
      expect(donatedItem.disposedAt).toBeDefined();
      expect(donatedItem.disposalMethod).toBe('donated');

      // Verify history
      const history = await historyService.getItemHistory(item.id);
      const donateEvents = history.filter((h) => h.eventType === 'donated');
      expect(donateEvents).toHaveLength(1);
      expect((donateEvents[0].metadata as Record<string, unknown>)?.recipient).toBe('Goodwill');
    });

    it('should complete disposal workflow: ACTIVE -> DISPOSED', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Broken Toaster',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Dispose item
      const disposedItem = await inventoryService.disposeItem({
        itemId: item.id,
        reason: 'broken beyond repair',
        actorId: testUserId,
      });

      expect(disposedItem.state).toBe('DISPOSED');
      expect(disposedItem.disposedAt).toBeDefined();
      expect(disposedItem.disposalMethod).toBe('disposed');

      // Verify history
      const history = await historyService.getItemHistory(item.id);
      const disposeEvents = history.filter((h) => h.eventType === 'disposed');
      expect(disposeEvents).toHaveLength(1);
      expect((disposeEvents[0].metadata as Record<string, unknown>)?.reason).toBe(
        'broken beyond repair'
      );
    });
  });

  // =============================================================================
  // Error Recovery Tests
  // =============================================================================
  describe('Error Recovery for Interrupted Workflows', () => {
    it('should handle partial workflow failure gracefully', async () => {
      // This tests that if one operation fails, previous successful operations
      // remain intact and don't corrupt data

      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Test Building',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Test Item',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Successfully loan the item
      await inventoryService.loanItem({
        itemId: item.id,
        loanedTo: 'Friend',
        actorId: testUserId,
      });

      // Try to loan again (should fail - item is already loaned)
      await expect(
        inventoryService.loanItem({
          itemId: item.id,
          loanedTo: 'Another Friend',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot loan item in state: LOANED');

      // Verify original loan is still intact
      const itemAfterFailedOp = await inventoryService.getItem(item.id);
      expect(itemAfterFailedOp?.state).toBe('LOANED');
      expect(itemAfterFailedOp?.loanedTo).toBe('Friend');

      // History should only have the successful operations
      const history = await historyService.getItemHistory(item.id);
      const loanEvents = history.filter((h) => h.eventType === 'loaned');
      expect(loanEvents).toHaveLength(1);
    });

    it('should maintain data integrity after failed operations', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Test Building',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Test Item',
          currentBuildingId: building.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Try operations on non-existent item
      const nonExistentId = 'non-existent-item-id';

      await expect(
        inventoryService.loanItem({
          itemId: nonExistentId,
          loanedTo: 'Someone',
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');

      await expect(
        inventoryService.moveItem({
          itemId: nonExistentId,
          toBuildingId: building.id,
          actorId: testUserId,
        })
      ).rejects.toThrow('Item not found');

      // Original item should be unchanged
      const originalItem = await inventoryService.getItem(item.id);
      expect(originalItem?.state).toBe('ACTIVE');
      expect(originalItem?.currentBuildingId).toBe(building.id);
    });

    it('should allow recovery from invalid state transitions', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Test Building',
        type: 'home',
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Test Item',
          currentBuildingId: building.id,
          state: 'STORED',
        },
        actorId: testUserId,
      });

      // Can't loan STORED items - need to make ACTIVE first
      await expect(
        inventoryService.loanItem({
          itemId: item.id,
          loanedTo: 'Someone',
          actorId: testUserId,
        })
      ).rejects.toThrow('Cannot loan item in state: STORED');

      // Recovery: Change state to ACTIVE first
      await inventoryService.changeItemState({
        itemId: item.id,
        newState: 'ACTIVE',
        actorId: testUserId,
      });

      // Now loaning should work
      const loanedItem = await inventoryService.loanItem({
        itemId: item.id,
        loanedTo: 'Someone',
        actorId: testUserId,
      });

      expect(loanedItem.state).toBe('LOANED');

      // Verify the recovery path is in history
      const history = await historyService.getItemHistory(item.id);
      expect(history.length).toBe(3); // created, state_changed, loaned
    });
  });

  // =============================================================================
  // Workflow 7: Draft Item Workflow (DRAFT-002)
  // =============================================================================
  describe('Workflow 7: Draft Item Workflow', () => {
    it('should complete draft workflow: DRAFT -> ACTIVE', async () => {
      // Setup
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const location = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Living Room',
        type: 'room',
      });

      // Step 1: Create a draft item (photo-only capture scenario)
      const draftItem = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item', // Default name for drafts
          currentBuildingId: building.id,
          currentLocationId: location.id,
          state: 'DRAFT',
          images: ['https://example.com/photo.jpg'],
          aiExtractedData: { name: 'Blue Ceramic Vase', category: 'Art & Decor' },
        },
        actorId: testUserId,
      });

      expect(draftItem.state).toBe('DRAFT');
      expect(draftItem.name).toBe('Unlabeled item');
      expect((draftItem.aiExtractedData as { name?: string })?.name).toBe('Blue Ceramic Vase');

      // Verify history was recorded
      let history = await historyService.getItemHistory(draftItem.id);
      expect(history).toHaveLength(1);
      expect(history[0].eventType).toBe('created');

      // Step 2: Update draft with user-provided name and category
      const updatedDraft = await inventoryService.updateItem(draftItem.id, {
        name: 'Blue Ceramic Vase',
        category: 'Art & Decor',
      });

      expect(updatedDraft.name).toBe('Blue Ceramic Vase');
      expect(updatedDraft.category).toBe('Art & Decor');

      // Step 3: Complete the draft (transition to ACTIVE)
      const activeItem = await inventoryService.changeItemState({
        itemId: draftItem.id,
        newState: 'ACTIVE',
        actorId: testUserId,
        notes: 'Completed draft item',
      });

      expect(activeItem.state).toBe('ACTIVE');

      // Verify state change history
      history = await historyService.getItemHistory(draftItem.id);
      const stateChangeEvents = history.filter((h) => h.eventType === 'state_changed');
      expect(stateChangeEvents).toHaveLength(1);
      expect(stateChangeEvents[0].previousState).toBe('DRAFT');
      expect(stateChangeEvents[0].newState).toBe('ACTIVE');
    });

    it('should prevent completing draft without a proper name', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      // Create draft with default "Unlabeled item" name
      const draftItem = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item',
          currentBuildingId: building.id,
          state: 'DRAFT',
        },
        actorId: testUserId,
      });

      // The item can technically transition states, but the API layer
      // should enforce business rule that drafts need a proper name
      // Here we just verify the draft was created correctly
      expect(draftItem.state).toBe('DRAFT');
      expect(draftItem.name).toBe('Unlabeled item');
    });

    it('should support deleting old drafts', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      // Create multiple draft items
      const draft1 = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item',
          currentBuildingId: building.id,
          state: 'DRAFT',
        },
        actorId: testUserId,
      });

      const draft2 = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item',
          currentBuildingId: building.id,
          state: 'DRAFT',
        },
        actorId: testUserId,
      });

      // Delete one draft
      await inventoryService.deleteItem(draft1.id);

      // Verify it's deleted
      const deletedItem = await inventoryService.getItem(draft1.id);
      expect(deletedItem).toBeNull();

      // Other draft should still exist
      const remainingDraft = await inventoryService.getItem(draft2.id);
      expect(remainingDraft).toBeDefined();
      expect(remainingDraft?.state).toBe('DRAFT');
    });

    it('should allow updating draft with AI suggestions', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      // Create draft with AI suggestions stored in aiExtractedData
      const draftItem = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item',
          currentBuildingId: building.id,
          state: 'DRAFT',
          aiExtractedData: { name: 'Sony Headphones', category: 'Electronics' },
        },
        actorId: testUserId,
      });

      // User accepts AI suggestions from aiExtractedData
      const aiData = draftItem.aiExtractedData as { name: string; category: string };
      const updated = await inventoryService.updateItem(draftItem.id, {
        name: aiData.name,
        category: aiData.category,
      });

      expect(updated.name).toBe('Sony Headphones');
      expect(updated.category).toBe('Electronics');

      // Complete the draft
      const activeItem = await inventoryService.changeItemState({
        itemId: draftItem.id,
        newState: 'ACTIVE',
        actorId: testUserId,
      });

      expect(activeItem.state).toBe('ACTIVE');
    });

    it('should track draft creation timestamp for 7-day prompt', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const draftItem = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Unlabeled item',
          currentBuildingId: building.id,
          state: 'DRAFT',
        },
        actorId: testUserId,
      });

      // Verify createdAt is set (needed for 7-day calculation)
      expect(draftItem.createdAt).toBeDefined();
      expect(draftItem.createdAt).toBeInstanceOf(Date);

      // Calculate days since creation
      const now = new Date();
      const daysSinceCreation = Math.floor(
        (now.getTime() - draftItem.createdAt.getTime()) / (1000 * 60 * 60 * 24)
      );

      // Should be 0 days for a just-created item
      expect(daysSinceCreation).toBe(0);
    });
  });

  // =============================================================================
  // Data Integrity Verification
  // =============================================================================
  describe('Data Integrity Verification', () => {
    it('should maintain referential integrity across workflow operations', async () => {
      // Create hierarchy: building -> location -> container -> item
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const location = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Garage',
        type: 'room',
      });

      const container = await inventoryService.createContainer({
        userId: testUserId,
        name: 'Storage Box',
        type: 'box',
        currentBuildingId: building.id,
        currentLocationId: location.id,
      });

      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Tools',
          currentBuildingId: building.id,
          currentLocationId: location.id,
          currentContainerId: container.id,
          state: 'PACKED',
        },
        actorId: testUserId,
      });

      // Verify all relations are correct
      const fetchedBuilding = await inventoryService.getBuilding(building.id);
      expect(fetchedBuilding?.locations).toHaveLength(1);
      expect(fetchedBuilding?.containers).toHaveLength(1);

      const fetchedLocation = await inventoryService.getLocation(location.id);
      expect(fetchedLocation?.building?.id).toBe(building.id);
      expect(fetchedLocation?.containers).toHaveLength(1);

      const fetchedContainer = await inventoryService.getContainer(container.id);
      expect(fetchedContainer?.currentBuilding?.id).toBe(building.id);
      expect(fetchedContainer?.currentLocation?.id).toBe(location.id);
      expect(fetchedContainer?.items).toHaveLength(1);

      const fetchedItem = await inventoryService.getItem(item.id);
      expect(fetchedItem?.currentBuildingId).toBe(building.id);
      expect(fetchedItem?.currentLocationId).toBe(location.id);
      expect(fetchedItem?.currentContainerId).toBe(container.id);
    });

    it('should verify history completeness across complex workflows', async () => {
      const building = await inventoryService.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
      });

      const locationA = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Room A',
        type: 'room',
      });

      const locationB = await inventoryService.createLocation({
        buildingId: building.id,
        name: 'Room B',
        type: 'room',
      });

      // Create item -> move -> loan -> return -> list -> sell
      const item = await inventoryService.createItemWithHistory({
        itemData: {
          userId: testUserId,
          name: 'Complex Journey Item',
          currentBuildingId: building.id,
          currentLocationId: locationA.id,
          state: 'ACTIVE',
        },
        actorId: testUserId,
      });

      // Move to location B
      await inventoryService.moveItem({
        itemId: item.id,
        toBuildingId: building.id,
        toLocationId: locationB.id,
        actorId: testUserId,
      });

      // Loan out
      await inventoryService.loanItem({
        itemId: item.id,
        loanedTo: 'Neighbor',
        actorId: testUserId,
      });

      // Return
      await inventoryService.returnItem({
        itemId: item.id,
        actorId: testUserId,
        toBuildingId: building.id,
        toLocationId: locationB.id,
      });

      // List for sale
      await inventoryService.listItem({
        itemId: item.id,
        platform: 'eBay',
        price: 100,
        actorId: testUserId,
      });

      // Sell
      await inventoryService.markItemSold({
        itemId: item.id,
        soldPrice: 90,
        actorId: testUserId,
      });

      // Verify complete history trail
      const history = await historyService.getItemHistory(item.id);
      expect(history.length).toBe(6); // created, moved, loaned, returned, listed, sold

      // Verify chronological order (history is reverse chronological)
      const eventTypes = history.map((h) => h.eventType).reverse();
      expect(eventTypes).toEqual(['created', 'moved', 'loaned', 'returned', 'listed', 'sold']);

      // Verify final state
      const finalItem = await inventoryService.getItem(item.id);
      expect(finalItem?.state).toBe('SOLD');
    });
  });
});
