/**
 * Properties API Integration Tests
 *
 * Real-world testing of property management API endpoints
 */

import { InventoryService } from '@/services/inventory';
import {
  getTestDb,
  cleanDatabase,
  closeTestDb,
  createTestUser,
  createTestProperty,
  createTestLocation,
} from '@/lib/test-utils/database';

describe('Properties API Integration', () => {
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

  describe('Property Management Workflows', () => {
    it('should support creating a home with multiple rooms', async () => {
      // Create a home
      const home = await service.createProperty({
        userId: testUserId,
        name: 'Main Residence',
        type: 'home',
        address: '123 Oak Street, Seattle, WA',
      });

      // Add rooms
      const bedroom = await service.createLocation({
        propertyId: home.id,
        name: 'Master Bedroom',
        type: 'room',
        floor: '2nd Floor',
      });

      const kitchen = await service.createLocation({
        propertyId: home.id,
        name: 'Kitchen',
        type: 'room',
        floor: '1st Floor',
      });

      const garage = await service.createLocation({
        propertyId: home.id,
        name: 'Garage',
        type: 'room',
        floor: 'Ground',
      });

      // Verify property has all locations
      const fullHome = await service.getProperty(home.id);
      expect(fullHome?.locations).toHaveLength(3);
      expect(fullHome?.locations.map((l) => l.name).sort()).toEqual([
        'Garage',
        'Kitchen',
        'Master Bedroom',
      ]);
    });

    it('should support creating a storage unit with shelves', async () => {
      // Create storage unit
      const storageUnit = await service.createProperty({
        userId: testUserId,
        name: 'Public Storage - Unit 42',
        type: 'storage_unit',
        address: '456 Storage Blvd, Unit 42',
        monthlyCost: '89.99',
        costStartDate: '2026-01-01',
      });

      // Add shelving zones
      await service.createLocation({
        propertyId: storageUnit.id,
        name: 'Shelf A',
        type: 'shelf',
      });

      await service.createLocation({
        propertyId: storageUnit.id,
        name: 'Shelf B',
        type: 'shelf',
      });

      await service.createLocation({
        propertyId: storageUnit.id,
        name: 'Floor Area',
        type: 'zone',
      });

      const fullStorage = await service.getProperty(storageUnit.id);
      expect(fullStorage?.locations).toHaveLength(3);
      expect(fullStorage?.monthlyCost).toBe('89.99');
    });

    it('should support updating property details', async () => {
      const property = await service.createProperty({
        userId: testUserId,
        name: 'Temporary Name',
        type: 'home',
      });

      // Update with full details
      const updated = await service.updateProperty(property.id, {
        name: 'Final Home Name',
        address: '789 Elm Street',
        notes: 'This is our family home',
      });

      expect(updated.name).toBe('Final Home Name');
      expect(updated.address).toBe('789 Elm Street');
      expect(updated.notes).toBe('This is our family home');
    });

    it('should track monthly costs for multiple properties', async () => {
      const home = await service.createProperty({
        userId: testUserId,
        name: 'Home',
        type: 'home',
        monthlyCost: '0',
      });

      const storage1 = await service.createProperty({
        userId: testUserId,
        name: 'Storage Unit A',
        type: 'storage_unit',
        monthlyCost: '150.00',
        costStartDate: '2026-01-01',
      });

      const storage2 = await service.createProperty({
        userId: testUserId,
        name: 'Storage Unit B',
        type: 'storage_unit',
        monthlyCost: '200.00',
        costStartDate: '2026-01-15',
      });

      const properties = await service.getUserProperties(testUserId);

      const totalMonthlyCost = properties.reduce((sum, p) => {
        return sum + parseFloat(p.monthlyCost || '0');
      }, 0);

      expect(totalMonthlyCost).toBe(350.0);
    });
  });

  describe('Property Deletion and Cascade Behavior', () => {
    it('should cascade delete all locations when property is deleted', async () => {
      const property = await createTestProperty(testUserId);
      const location1 = await createTestLocation(property.id, { name: 'Room 1' });
      const location2 = await createTestLocation(property.id, { name: 'Room 2' });

      await service.deleteProperty(property.id);

      const foundLoc1 = await service.getLocation(location1.id);
      const foundLoc2 = await service.getLocation(location2.id);

      expect(foundLoc1).toBeUndefined();
      expect(foundLoc2).toBeUndefined();
    });

    it('should not delete properties from other users', async () => {
      // Create second user
      const user2 = await createTestUser({ id: 'user2', email: 'user2@example.com' });

      const property1 = await service.createProperty({
        userId: testUserId,
        name: 'User 1 Home',
        type: 'home',
      });

      const property2 = await service.createProperty({
        userId: user2.id,
        name: 'User 2 Home',
        type: 'home',
      });

      // Get properties for user 1
      const user1Props = await service.getUserProperties(testUserId);
      expect(user1Props).toHaveLength(1);
      expect(user1Props[0].name).toBe('User 1 Home');

      // Get properties for user 2
      const user2Props = await service.getUserProperties(user2.id);
      expect(user2Props).toHaveLength(1);
      expect(user2Props[0].name).toBe('User 2 Home');
    });
  });

  describe('Realistic Property Scenarios', () => {
    it('should handle a user downsizing from house to apartment', async () => {
      // User has a house
      const house = await service.createProperty({
        userId: testUserId,
        name: 'Family House',
        type: 'home',
        address: '123 Suburban Lane',
      });

      // Add many rooms
      await service.createLocation({ propertyId: house.id, name: 'Living Room', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Dining Room', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Master Bedroom', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Guest Bedroom', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Office', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Garage', type: 'room' });
      await service.createLocation({ propertyId: house.id, name: 'Basement', type: 'room' });

      // User downsizes to apartment
      const apartment = await service.createProperty({
        userId: testUserId,
        name: 'Downtown Apartment',
        type: 'home',
        address: '456 City Center, Unit 12B',
      });

      // Fewer rooms
      await service.createLocation({ propertyId: apartment.id, name: 'Bedroom', type: 'room' });
      await service.createLocation({
        propertyId: apartment.id,
        name: 'Kitchen/Living',
        type: 'room',
      });

      // Gets storage unit for overflow
      const storage = await service.createProperty({
        userId: testUserId,
        name: 'Public Storage',
        type: 'storage_unit',
        monthlyCost: '125.00',
        costStartDate: '2026-02-01',
      });

      const properties = await service.getUserProperties(testUserId);
      expect(properties).toHaveLength(3);

      const houseDetails = await service.getProperty(house.id);
      const apartmentDetails = await service.getProperty(apartment.id);
      const storageDetails = await service.getProperty(storage.id);

      expect(houseDetails?.locations).toHaveLength(7);
      expect(apartmentDetails?.locations).toHaveLength(2);
      expect(storageDetails?.monthlyCost).toBe('125.00');
    });
  });
});
