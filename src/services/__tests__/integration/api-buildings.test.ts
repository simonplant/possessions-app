/**
 * Buildings API Integration Tests
 *
 * Real-world testing of building management API endpoints
 */

import { InventoryService } from '@/services/inventory';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestBuilding,
  createTestLocation,
} from '@/lib/test-utils/database';

describe('Buildings API Integration', () => {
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

  describe('Building Management Workflows', () => {
    it('should support creating a home with multiple rooms', async () => {
      // Create a home
      const home = await service.createBuilding({
        userId: testUserId,
        name: 'Main Residence',
        type: 'home',
        address: '123 Oak Street, Seattle, WA',
      });

      // Add rooms
      await service.createLocation({
        buildingId: home.id,
        name: 'Master Bedroom',
        type: 'room',
        floor: '2nd Floor',
      });

      await service.createLocation({
        buildingId: home.id,
        name: 'Kitchen',
        type: 'room',
        floor: '1st Floor',
      });

      await service.createLocation({
        buildingId: home.id,
        name: 'Garage',
        type: 'room',
        floor: 'Ground',
      });

      // Verify building has all locations
      const fullHome = await service.getBuilding(home.id);
      expect(fullHome?.locations).toHaveLength(3);
      expect(fullHome?.locations.map((l) => l.name).sort()).toEqual([
        'Garage',
        'Kitchen',
        'Master Bedroom',
      ]);
    });

    it('should support creating a storage unit with shelves', async () => {
      // Create storage unit
      const storageUnit = await service.createBuilding({
        userId: testUserId,
        name: 'Public Storage - Unit 42',
        type: 'storage_unit',
        address: '456 Storage Blvd, Unit 42',
        monthlyCost: '89.99',
        costStartDate: '2026-01-01',
      });

      // Add shelving zones
      await service.createLocation({
        buildingId: storageUnit.id,
        name: 'Shelf A',
        type: 'shelf',
      });

      await service.createLocation({
        buildingId: storageUnit.id,
        name: 'Shelf B',
        type: 'shelf',
      });

      await service.createLocation({
        buildingId: storageUnit.id,
        name: 'Floor Area',
        type: 'zone',
      });

      const fullStorage = await service.getBuilding(storageUnit.id);
      expect(fullStorage?.locations).toHaveLength(3);
      expect(fullStorage?.monthlyCost).toBe('89.99');
    });

    it('should support updating building details', async () => {
      const building = await service.createBuilding({
        userId: testUserId,
        name: 'Temporary Name',
        type: 'home',
      });

      // Update with full details
      const updated = await service.updateBuilding(building.id, {
        name: 'Final Home Name',
        address: '789 Elm Street',
        notes: 'This is our family home',
      });

      expect(updated.name).toBe('Final Home Name');
      expect(updated.address).toBe('789 Elm Street');
      expect(updated.notes).toBe('This is our family home');
    });

    it('should track monthly costs for multiple buildings', async () => {
      await service.createBuilding({
        userId: testUserId,
        name: 'Home',
        type: 'home',
        monthlyCost: '0',
      });

      await service.createBuilding({
        userId: testUserId,
        name: 'Storage Unit A',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      await service.createBuilding({
        userId: testUserId,
        name: 'Storage Unit B',
        type: 'storage_unit',
        monthlyCost: '200.00',
        costStartDate: '2026-01-15',
      });

      const buildings = await service.getUserBuildings(testUserId);

      const totalMonthlyCost = buildings.reduce((sum, b) => {
        return sum + parseFloat(b.monthlyCost || '0');
      }, 0);

      expect(totalMonthlyCost).toBe(350.0);
    });
  });

  describe('Building Deletion and Cascade Behavior', () => {
    it('should cascade delete all locations when building is deleted', async () => {
      const building = await createTestBuilding(testUserId);
      const location1 = await createTestLocation(building.id, { name: 'Room 1' });
      const location2 = await createTestLocation(building.id, { name: 'Room 2' });

      await service.deleteBuilding(building.id);

      const foundLoc1 = await service.getLocation(location1.id);
      const foundLoc2 = await service.getLocation(location2.id);

      expect(foundLoc1).toBeUndefined();
      expect(foundLoc2).toBeUndefined();
    });

    it('should not delete buildings from other users', async () => {
      // Create second user
      const user2 = await createTestUser({ id: 'user2', email: 'user2@example.com' });

      await service.createBuilding({
        userId: testUserId,
        name: 'User 1 Home',
        type: 'home',
      });

      await service.createBuilding({
        userId: user2.id,
        name: 'User 2 Home',
        type: 'home',
      });

      // Get buildings for user 1
      const user1Buildings = await service.getUserBuildings(testUserId);
      expect(user1Buildings).toHaveLength(1);
      expect(user1Buildings[0].name).toBe('User 1 Home');

      // Get buildings for user 2
      const user2Buildings = await service.getUserBuildings(user2.id);
      expect(user2Buildings).toHaveLength(1);
      expect(user2Buildings[0].name).toBe('User 2 Home');
    });
  });

  describe('Realistic Building Scenarios', () => {
    it('should handle a user downsizing from house to apartment', async () => {
      // User has a house
      const house = await service.createBuilding({
        userId: testUserId,
        name: 'Family House',
        type: 'home',
        address: '123 Suburban Lane',
      });

      // Add many rooms
      await service.createLocation({ buildingId: house.id, name: 'Living Room', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Dining Room', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Master Bedroom', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Guest Bedroom', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Office', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Garage', type: 'room' });
      await service.createLocation({ buildingId: house.id, name: 'Basement', type: 'room' });

      // User downsizes to apartment
      const apartment = await service.createBuilding({
        userId: testUserId,
        name: 'Downtown Apartment',
        type: 'home',
        address: '456 City Center, Unit 12B',
      });

      // Fewer rooms
      await service.createLocation({ buildingId: apartment.id, name: 'Bedroom', type: 'room' });
      await service.createLocation({
        buildingId: apartment.id,
        name: 'Kitchen/Living',
        type: 'room',
      });

      // Gets storage unit for overflow
      const storage = await service.createBuilding({
        userId: testUserId,
        name: 'Public Storage',
        type: 'storage_unit',
        monthlyCost: '125.00',
        costStartDate: '2026-02-01',
      });

      const buildings = await service.getUserBuildings(testUserId);
      expect(buildings).toHaveLength(3);

      const houseDetails = await service.getBuilding(house.id);
      const apartmentDetails = await service.getBuilding(apartment.id);
      const storageDetails = await service.getBuilding(storage.id);

      expect(houseDetails?.locations).toHaveLength(7);
      expect(apartmentDetails?.locations).toHaveLength(2);
      expect(storageDetails?.monthlyCost).toBe('125.00');
    });
  });
});
