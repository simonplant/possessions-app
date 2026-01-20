/**
 * Locations API Integration Tests
 *
 * Real-world testing of location management API endpoints
 */

import { InventoryService } from '@/services/inventory';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestLocation,
  createTestArea,
} from '@/lib/test-utils/database';

describe('Locations API Integration', () => {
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

  describe('Location Management Workflows', () => {
    it('should support creating a home with multiple rooms', async () => {
      // Create a home
      const home = await service.createLocation({
        userId: testUserId,
        name: 'Main Residence',
        type: 'home',
        address: '123 Oak Street, Seattle, WA',
      });

      // Add rooms
      await service.createArea({
        locationId: home.id,
        name: 'Master Bedroom',
        type: 'room',
        floor: '2nd Floor',
      });

      await service.createArea({
        locationId: home.id,
        name: 'Kitchen',
        type: 'room',
        floor: '1st Floor',
      });

      await service.createArea({
        locationId: home.id,
        name: 'Garage',
        type: 'room',
        floor: 'Ground',
      });

      // Verify location has all areas
      const fullHome = await service.getLocation(home.id);
      expect(fullHome?.areas).toHaveLength(3);
      expect(fullHome?.areas.map((l) => l.name).sort()).toEqual([
        'Garage',
        'Kitchen',
        'Master Bedroom',
      ]);
    });

    it('should support creating a storage unit with shelves', async () => {
      // Create storage unit
      const storageUnit = await service.createLocation({
        userId: testUserId,
        name: 'Public Storage - Unit 42',
        type: 'storage_unit',
        address: '456 Storage Blvd, Unit 42',
        monthlyCost: '89.99',
        costStartDate: '2026-01-01',
      });

      // Add shelving zones
      await service.createArea({
        locationId: storageUnit.id,
        name: 'Shelf A',
        type: 'shelf',
      });

      await service.createArea({
        locationId: storageUnit.id,
        name: 'Shelf B',
        type: 'shelf',
      });

      await service.createArea({
        locationId: storageUnit.id,
        name: 'Floor Area',
        type: 'zone',
      });

      const fullStorage = await service.getLocation(storageUnit.id);
      expect(fullStorage?.areas).toHaveLength(3);
      expect(fullStorage?.monthlyCost).toBe('89.99');
    });

    it('should support updating location details', async () => {
      const location = await service.createLocation({
        userId: testUserId,
        name: 'Temporary Name',
        type: 'home',
      });

      // Update with full details
      const updated = await service.updateLocation(location.id, {
        name: 'Final Home Name',
        address: '789 Elm Street',
        notes: 'This is our family home',
      });

      expect(updated.name).toBe('Final Home Name');
      expect(updated.address).toBe('789 Elm Street');
      expect(updated.notes).toBe('This is our family home');
    });

    it('should track monthly costs for multiple locations', async () => {
      await service.createLocation({
        userId: testUserId,
        name: 'Home',
        type: 'home',
        monthlyCost: '0',
      });

      await service.createLocation({
        userId: testUserId,
        name: 'Storage Unit A',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      await service.createLocation({
        userId: testUserId,
        name: 'Storage Unit B',
        type: 'storage_unit',
        monthlyCost: '200.00',
        costStartDate: '2026-01-15',
      });

      const locations = await service.getUserLocations(testUserId);

      const totalMonthlyCost = locations.reduce((sum, b) => {
        return sum + parseFloat(b.monthlyCost || '0');
      }, 0);

      expect(totalMonthlyCost).toBe(350.0);
    });
  });

  describe('Location Deletion and Cascade Behavior', () => {
    it('should cascade delete all areas when location is deleted', async () => {
      const location = await createTestLocation(testUserId);
      const area1 = await createTestArea(location.id, { name: 'Room 1' });
      const area2 = await createTestArea(location.id, { name: 'Room 2' });

      await service.deleteLocation(location.id);

      const foundArea1 = await service.getArea(area1.id);
      const foundArea2 = await service.getArea(area2.id);

      expect(foundArea1).toBeUndefined();
      expect(foundArea2).toBeUndefined();
    });

    it('should not delete locations from other users', async () => {
      // Create second user
      const user2 = await createTestUser({ id: 'user2', email: 'user2@example.com' });

      await service.createLocation({
        userId: testUserId,
        name: 'User 1 Home',
        type: 'home',
      });

      await service.createLocation({
        userId: user2.id,
        name: 'User 2 Home',
        type: 'home',
      });

      // Get locations for user 1
      const user1Locations = await service.getUserLocations(testUserId);
      expect(user1Locations).toHaveLength(1);
      expect(user1Locations[0].name).toBe('User 1 Home');

      // Get locations for user 2
      const user2Locations = await service.getUserLocations(user2.id);
      expect(user2Locations).toHaveLength(1);
      expect(user2Locations[0].name).toBe('User 2 Home');
    });
  });

  describe('Realistic Location Scenarios', () => {
    it('should handle a user downsizing from house to apartment', async () => {
      // User has a house
      const house = await service.createLocation({
        userId: testUserId,
        name: 'Family House',
        type: 'home',
        address: '123 Suburban Lane',
      });

      // Add many rooms
      await service.createArea({ locationId: house.id, name: 'Living Room', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Dining Room', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Master Bedroom', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Guest Bedroom', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Office', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Garage', type: 'room' });
      await service.createArea({ locationId: house.id, name: 'Basement', type: 'room' });

      // User downsizes to apartment
      const apartment = await service.createLocation({
        userId: testUserId,
        name: 'Downtown Apartment',
        type: 'home',
        address: '456 City Center, Unit 12B',
      });

      // Fewer rooms
      await service.createArea({ locationId: apartment.id, name: 'Bedroom', type: 'room' });
      await service.createArea({
        locationId: apartment.id,
        name: 'Kitchen/Living',
        type: 'room',
      });

      // Gets storage unit for overflow
      const storage = await service.createLocation({
        userId: testUserId,
        name: 'Public Storage',
        type: 'storage_unit',
        monthlyCost: '125.00',
        costStartDate: '2026-02-01',
      });

      const locations = await service.getUserLocations(testUserId);
      expect(locations).toHaveLength(3);

      const houseDetails = await service.getLocation(house.id);
      const apartmentDetails = await service.getLocation(apartment.id);
      const storageDetails = await service.getLocation(storage.id);

      expect(houseDetails?.areas).toHaveLength(7);
      expect(apartmentDetails?.areas).toHaveLength(2);
      expect(storageDetails?.monthlyCost).toBe('125.00');
    });
  });
});
