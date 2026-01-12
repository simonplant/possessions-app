import { Database } from '@/db/client';
import { buildings } from '@/db/schema/buildings';
import { locations } from '@/db/schema/locations';
import { containers } from '@/db/schema/containers';
import { items, ItemState } from '@/db/schema/items';
import { itemHistory, ItemEventType } from '@/db/schema/item-history';
import { eq } from 'drizzle-orm';

/**
 * Helper to format a Date as a YYYY-MM-DD string for date columns
 */
function formatDateString(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Seed Data Service
 *
 * Provides self-contained demo data for testing and demos.
 * Creates realistic items across multiple categories with proper
 * building/location/container hierarchy.
 */
export class SeedService {
  constructor(private db: Database) {}

  /**
   * Seed demo data for a user
   * Creates 2 properties with multiple locations, containers, and items
   * spanning various states (ACTIVE, PACKED, STORED, LOANED)
   *
   * @param userId - User ID to create seed data for
   * @returns Summary of created entities
   */
  async seedDemoData(userId: string): Promise<SeedResult> {
    const startTime = Date.now();

    // Create buildings
    const [home, storageUnit] = await this.createBuildings(userId);

    // Create locations for each building
    const homeLocations = await this.createHomeLocations(home.id);
    const storageLocations = await this.createStorageLocations(storageUnit.id);

    // Create containers
    const containerResults = await this.createContainers(
      userId,
      home.id,
      storageUnit.id,
      homeLocations,
      storageLocations
    );

    // Create items across various states and locations
    const itemResults = await this.createItems(
      userId,
      home.id,
      storageUnit.id,
      homeLocations,
      storageLocations,
      containerResults
    );

    const elapsedMs = Date.now() - startTime;

    return {
      buildings: 2,
      locations: homeLocations.length + storageLocations.length,
      containers: containerResults.length,
      items: itemResults.length,
      elapsedMs,
    };
  }

  /**
   * Reset to seed state - clears all user data and restores seed
   *
   * @param userId - User ID to reset
   * @returns Summary of reset operation
   */
  async resetToSeed(userId: string): Promise<SeedResult> {
    // Delete in reverse order of dependencies
    // Note: itemHistory entries are deleted via cascade when items are deleted
    await this.db.delete(items).where(eq(items.userId, userId));
    await this.db.delete(containers).where(eq(containers.userId, userId));

    // Delete locations for user's buildings
    const userBuildings = await this.db
      .select({ id: buildings.id })
      .from(buildings)
      .where(eq(buildings.userId, userId));

    for (const building of userBuildings) {
      await this.db.delete(locations).where(eq(locations.buildingId, building.id));
    }

    await this.db.delete(buildings).where(eq(buildings.userId, userId));

    // Re-seed with demo data
    return this.seedDemoData(userId);
  }

  /**
   * Check if user has seed data
   */
  async hasSeedData(userId: string): Promise<boolean> {
    const result = await this.db
      .select({ id: buildings.id })
      .from(buildings)
      .where(eq(buildings.userId, userId))
      .limit(1);
    return result.length > 0;
  }

  // ============ Private Methods ============

  private async createBuildings(userId: string) {
    const buildingsData = [
      {
        userId,
        name: 'Home',
        type: 'home',
        address: '123 Main Street, San Francisco, CA 94102',
        notes: 'Primary residence - 3 bedroom house',
      },
      {
        userId,
        name: 'Downtown Storage',
        type: 'storage_unit',
        address: '456 Storage Way, San Francisco, CA 94103',
        facilityName: 'SecureStore SF',
        unitNumber: 'A-142',
        accessCode: '4521',
        monthlyCost: '125.00',
        notes: 'Climate controlled unit for seasonal items',
      },
    ];

    const results = await this.db.insert(buildings).values(buildingsData).returning();
    return results;
  }

  private async createHomeLocations(buildingId: string) {
    const locationsData = [
      { buildingId, name: 'Living Room', type: 'room', floor: '1' },
      { buildingId, name: 'Master Bedroom', type: 'room', floor: '2' },
      { buildingId, name: 'Kitchen', type: 'room', floor: '1' },
      { buildingId, name: 'Garage', type: 'room', floor: '1' },
      { buildingId, name: 'Home Office', type: 'room', floor: '2' },
      { buildingId, name: 'Guest Bedroom', type: 'room', floor: '2' },
    ];

    return this.db.insert(locations).values(locationsData).returning();
  }

  private async createStorageLocations(buildingId: string) {
    const locationsData = [
      { buildingId, name: 'Front Section', type: 'zone', description: 'Near door, easy access' },
      { buildingId, name: 'Back Wall', type: 'zone', description: 'Large items storage' },
      { buildingId, name: 'Left Shelf', type: 'shelf', description: '3-tier metal shelving' },
    ];

    return this.db.insert(locations).values(locationsData).returning();
  }

  private async createContainers(
    userId: string,
    homeId: string,
    storageId: string,
    homeLocations: { id: string; name: string }[],
    storageLocations: { id: string; name: string }[]
  ) {
    const garage = homeLocations.find((l) => l.name === 'Garage');
    const frontSection = storageLocations.find((l) => l.name === 'Front Section');
    const backWall = storageLocations.find((l) => l.name === 'Back Wall');
    const leftShelf = storageLocations.find((l) => l.name === 'Left Shelf');

    const containersData = [
      // Containers at home
      {
        userId,
        name: 'Holiday Decorations Box',
        type: 'box',
        description: 'Christmas and Halloween decorations',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        label: 'HOLIDAY-001',
        isSealed: false,
        isPacked: true,
      },
      {
        userId,
        name: 'Tool Box',
        type: 'box',
        description: 'Hand tools and hardware',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        label: 'TOOLS-001',
        isSealed: false,
        isPacked: false,
      },
      // Containers in storage
      {
        userId,
        name: 'Winter Clothes Bin',
        type: 'bin',
        description: 'Off-season winter clothing',
        currentBuildingId: storageId,
        currentLocationId: frontSection?.id,
        label: 'CLOTHES-W01',
        isSealed: true,
        isPacked: true,
      },
      {
        userId,
        name: 'College Memories Box',
        type: 'box',
        description: 'Yearbooks, photos, memorabilia',
        currentBuildingId: storageId,
        currentLocationId: leftShelf?.id,
        label: 'MEMORIES-001',
        isSealed: true,
        isPacked: true,
      },
      {
        userId,
        name: 'Camping Gear Tote',
        type: 'tote',
        description: 'Tent, sleeping bags, cooking equipment',
        currentBuildingId: storageId,
        currentLocationId: backWall?.id,
        label: 'CAMPING-001',
        isSealed: false,
        isPacked: true,
      },
      {
        userId,
        name: 'Electronics Backup',
        type: 'box',
        description: 'Old phones, cables, chargers',
        currentBuildingId: storageId,
        currentLocationId: leftShelf?.id,
        label: 'TECH-001',
        isSealed: false,
        isPacked: true,
      },
    ];

    return this.db.insert(containers).values(containersData).returning();
  }

  private async createItems(
    userId: string,
    homeId: string,
    storageId: string,
    homeLocations: { id: string; name: string }[],
    storageLocations: { id: string; name: string }[],
    allContainers: { id: string; name: string }[]
  ) {
    const livingRoom = homeLocations.find((l) => l.name === 'Living Room');
    const masterBedroom = homeLocations.find((l) => l.name === 'Master Bedroom');
    const kitchen = homeLocations.find((l) => l.name === 'Kitchen');
    const garage = homeLocations.find((l) => l.name === 'Garage');
    const homeOffice = homeLocations.find((l) => l.name === 'Home Office');
    const guestBedroom = homeLocations.find((l) => l.name === 'Guest Bedroom');

    const frontSection = storageLocations.find((l) => l.name === 'Front Section');

    const holidayBox = allContainers.find((c) => c.name === 'Holiday Decorations Box');
    const toolBox = allContainers.find((c) => c.name === 'Tool Box');
    const winterClothes = allContainers.find((c) => c.name === 'Winter Clothes Bin');
    const collegeMemories = allContainers.find((c) => c.name === 'College Memories Box');
    const campingGear = allContainers.find((c) => c.name === 'Camping Gear Tote');
    const electronicsBackup = allContainers.find((c) => c.name === 'Electronics Backup');

    const now = new Date();
    const oneWeekAgo = formatDateString(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
    const twoWeeksFromNow = formatDateString(new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000));

    const itemsData: Array<{
      userId: string;
      name: string;
      description?: string;
      category?: string;
      currentBuildingId: string;
      currentLocationId?: string;
      currentContainerId?: string;
      state: ItemState;
      value?: string;
      purchasePrice?: string;
      purchaseDate?: string;
      loanedTo?: string;
      loanedDate?: string;
      expectedReturnDate?: string;
      notes?: string;
    }> = [
      // ===== ACTIVE items in home =====
      // Living Room
      {
        userId,
        name: '65" Samsung QLED TV',
        description: 'Samsung QN65Q80C - Main living room television',
        category: 'Electronics',
        currentBuildingId: homeId,
        currentLocationId: livingRoom?.id,
        state: ItemState.ACTIVE,
        value: '1200.00',
        purchasePrice: '1499.00',
        purchaseDate: '2023-11-24',
      },
      {
        userId,
        name: 'Leather Sectional Sofa',
        description: 'West Elm L-shaped brown leather sectional',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: livingRoom?.id,
        state: ItemState.ACTIVE,
        value: '2500.00',
        purchasePrice: '3200.00',
        purchaseDate: '2022-06-15',
      },
      {
        userId,
        name: 'Sony Soundbar HT-A7000',
        description: 'Dolby Atmos soundbar with subwoofer',
        category: 'Electronics',
        currentBuildingId: homeId,
        currentLocationId: livingRoom?.id,
        state: ItemState.ACTIVE,
        value: '450.00',
        purchasePrice: '599.00',
        purchaseDate: '2023-11-24',
      },

      // Master Bedroom
      {
        userId,
        name: 'Article Nera King Bed Frame',
        description: 'Walnut wood platform bed',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: masterBedroom?.id,
        state: ItemState.ACTIVE,
        value: '800.00',
        purchasePrice: '1100.00',
        purchaseDate: '2021-03-10',
      },
      {
        userId,
        name: 'Casper Wave Hybrid Mattress',
        description: 'King size memory foam mattress',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: masterBedroom?.id,
        state: ItemState.ACTIVE,
        value: '1000.00',
        purchasePrice: '1495.00',
        purchaseDate: '2021-03-15',
      },

      // Kitchen
      {
        userId,
        name: 'KitchenAid Stand Mixer',
        description: 'KSM150PSER Artisan series, Empire Red',
        category: 'Appliances',
        currentBuildingId: homeId,
        currentLocationId: kitchen?.id,
        state: ItemState.ACTIVE,
        value: '350.00',
        purchasePrice: '449.00',
        purchaseDate: '2020-12-25',
      },
      {
        userId,
        name: 'Breville Espresso Machine',
        description: 'BES870XL Barista Express with grinder',
        category: 'Appliances',
        currentBuildingId: homeId,
        currentLocationId: kitchen?.id,
        state: ItemState.ACTIVE,
        value: '500.00',
        purchasePrice: '699.00',
        purchaseDate: '2022-02-14',
      },
      {
        userId,
        name: 'Le Creuset Dutch Oven',
        description: '5.5 qt round, Flame Orange',
        category: 'Kitchen',
        currentBuildingId: homeId,
        currentLocationId: kitchen?.id,
        state: ItemState.ACTIVE,
        value: '300.00',
        purchasePrice: '380.00',
        purchaseDate: '2019-05-20',
      },

      // Home Office
      {
        userId,
        name: 'MacBook Pro 16" M3 Max',
        description: '64GB RAM, 1TB SSD',
        category: 'Electronics',
        currentBuildingId: homeId,
        currentLocationId: homeOffice?.id,
        state: ItemState.ACTIVE,
        value: '3200.00',
        purchasePrice: '3499.00',
        purchaseDate: '2024-01-15',
      },
      {
        userId,
        name: 'Herman Miller Aeron Chair',
        description: 'Size B, Graphite, Remastered',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: homeOffice?.id,
        state: ItemState.ACTIVE,
        value: '1200.00',
        purchasePrice: '1595.00',
        purchaseDate: '2023-06-01',
      },
      {
        userId,
        name: 'LG 34" Ultrawide Monitor',
        description: '34GP83A-B Curved gaming monitor',
        category: 'Electronics',
        currentBuildingId: homeId,
        currentLocationId: homeOffice?.id,
        state: ItemState.ACTIVE,
        value: '600.00',
        purchasePrice: '799.00',
        purchaseDate: '2023-06-01',
      },

      // Garage (not in containers)
      {
        userId,
        name: 'Weber Genesis E-325s Grill',
        description: 'Gas grill with 3 burners',
        category: 'Outdoor',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        state: ItemState.ACTIVE,
        value: '700.00',
        purchasePrice: '899.00',
        purchaseDate: '2022-05-28',
      },
      {
        userId,
        name: 'Trek Marlin 7 Mountain Bike',
        description: 'Size Large',
        category: 'Sports',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        state: ItemState.ACTIVE,
        value: '800.00',
        purchasePrice: '1049.00',
        purchaseDate: '2023-04-10',
      },

      // ===== LOANED items =====
      {
        userId,
        name: 'Instant Pot Duo 8Qt',
        description: '8 Quart pressure cooker',
        category: 'Appliances',
        currentBuildingId: homeId,
        currentLocationId: kitchen?.id,
        state: ItemState.LOANED,
        value: '80.00',
        purchasePrice: '99.00',
        purchaseDate: '2021-11-26',
        loanedTo: 'Sarah Johnson',
        loanedDate: oneWeekAgo,
        expectedReturnDate: twoWeeksFromNow,
        notes: 'Lent for holiday cooking',
      },
      {
        userId,
        name: 'DeWalt Drill Set DCD771C2',
        description: '20V cordless drill with case',
        category: 'Tools',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        state: ItemState.LOANED,
        value: '150.00',
        purchasePrice: '199.00',
        purchaseDate: '2020-08-15',
        loanedTo: 'Mike Chen',
        loanedDate: oneWeekAgo,
        notes: 'Building a deck',
      },

      // ===== PACKED items in containers at home =====
      // Holiday Decorations Box
      {
        userId,
        name: 'Christmas Tree (Artificial)',
        description: '7.5ft pre-lit Douglas Fir',
        category: 'Seasonal',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        currentContainerId: holidayBox?.id,
        state: ItemState.PACKED,
        value: '200.00',
        purchasePrice: '299.00',
        purchaseDate: '2019-12-01',
      },
      {
        userId,
        name: 'Christmas Ornaments Collection',
        description: '50+ ornaments, family heirlooms',
        category: 'Seasonal',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        currentContainerId: holidayBox?.id,
        state: ItemState.PACKED,
        value: '150.00',
        notes: 'Some from grandmother, handle with care',
      },
      {
        userId,
        name: 'String Lights Set',
        description: 'LED multicolor, 300ft total',
        category: 'Seasonal',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        currentContainerId: holidayBox?.id,
        state: ItemState.PACKED,
        value: '75.00',
        purchasePrice: '89.00',
        purchaseDate: '2022-11-15',
      },

      // Tool Box contents
      {
        userId,
        name: 'Craftsman Socket Set',
        description: '230-piece mechanics tool set',
        category: 'Tools',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        currentContainerId: toolBox?.id,
        state: ItemState.ACTIVE,
        value: '120.00',
        purchasePrice: '189.00',
        purchaseDate: '2018-06-17',
      },
      {
        userId,
        name: 'Hammer Collection',
        description: 'Claw, ball peen, rubber mallet',
        category: 'Tools',
        currentBuildingId: homeId,
        currentLocationId: garage?.id,
        currentContainerId: toolBox?.id,
        state: ItemState.ACTIVE,
        value: '60.00',
      },

      // ===== STORED items in storage unit =====
      // Winter Clothes Bin
      {
        userId,
        name: 'North Face Parka',
        description: "Men's XL, Black",
        category: 'Clothing',
        currentBuildingId: storageId,
        currentLocationId: frontSection?.id,
        currentContainerId: winterClothes?.id,
        state: ItemState.STORED,
        value: '200.00',
        purchasePrice: '349.00',
        purchaseDate: '2021-01-10',
      },
      {
        userId,
        name: 'Wool Sweaters (5)',
        description: 'Assorted colors, cashmere blend',
        category: 'Clothing',
        currentBuildingId: storageId,
        currentLocationId: frontSection?.id,
        currentContainerId: winterClothes?.id,
        state: ItemState.STORED,
        value: '300.00',
      },
      {
        userId,
        name: 'Sorel Caribou Snow Boots',
        description: 'Size 11',
        category: 'Clothing',
        currentBuildingId: storageId,
        currentLocationId: frontSection?.id,
        currentContainerId: winterClothes?.id,
        state: ItemState.STORED,
        value: '120.00',
        purchasePrice: '179.00',
        purchaseDate: '2020-12-05',
      },

      // College Memories Box
      {
        userId,
        name: 'College Yearbooks',
        description: '4 years of yearbooks, 2010-2014',
        category: 'Books',
        currentBuildingId: storageId,
        currentContainerId: collegeMemories?.id,
        state: ItemState.STORED,
        value: '50.00',
        notes: 'Irreplaceable',
      },
      {
        userId,
        name: 'Photo Albums',
        description: 'Pre-digital era family photos',
        category: 'Photos',
        currentBuildingId: storageId,
        currentContainerId: collegeMemories?.id,
        state: ItemState.STORED,
        value: '0.00',
        notes: 'Priceless family memories',
      },
      {
        userId,
        name: 'Diploma and Certificates',
        description: 'BA and various awards',
        category: 'Documents',
        currentBuildingId: storageId,
        currentContainerId: collegeMemories?.id,
        state: ItemState.STORED,
        value: '0.00',
      },

      // Camping Gear Tote
      {
        userId,
        name: 'REI Half Dome 4 Plus Tent',
        description: '4-person, 3-season tent',
        category: 'Outdoor',
        currentBuildingId: storageId,
        currentContainerId: campingGear?.id,
        state: ItemState.STORED,
        value: '250.00',
        purchasePrice: '379.00',
        purchaseDate: '2019-07-04',
      },
      {
        userId,
        name: 'Marmot Sleeping Bags (2)',
        description: '30°F rated',
        category: 'Outdoor',
        currentBuildingId: storageId,
        currentContainerId: campingGear?.id,
        state: ItemState.STORED,
        value: '200.00',
        purchasePrice: '298.00',
        purchaseDate: '2019-07-04',
      },
      {
        userId,
        name: 'Coleman Camp Stove',
        description: '2-burner propane',
        category: 'Outdoor',
        currentBuildingId: storageId,
        currentContainerId: campingGear?.id,
        state: ItemState.STORED,
        value: '60.00',
        purchasePrice: '89.00',
        purchaseDate: '2018-06-20',
      },

      // Electronics Backup
      {
        userId,
        name: 'iPhone 11 Pro',
        description: 'Previous phone, factory reset',
        category: 'Electronics',
        currentBuildingId: storageId,
        currentContainerId: electronicsBackup?.id,
        state: ItemState.STORED,
        value: '200.00',
        purchasePrice: '999.00',
        purchaseDate: '2019-09-20',
      },
      {
        userId,
        name: 'iPad Air 3rd Gen',
        description: 'Backup tablet, good condition',
        category: 'Electronics',
        currentBuildingId: storageId,
        currentContainerId: electronicsBackup?.id,
        state: ItemState.STORED,
        value: '250.00',
        purchasePrice: '499.00',
        purchaseDate: '2019-03-18',
      },
      {
        userId,
        name: 'Assorted Cables Box',
        description: 'USB-C, Lightning, HDMI, DisplayPort',
        category: 'Electronics',
        currentBuildingId: storageId,
        currentContainerId: electronicsBackup?.id,
        state: ItemState.STORED,
        value: '50.00',
      },

      // Guest Bedroom items
      {
        userId,
        name: 'Queen Bed Frame',
        description: 'Simple metal frame with headboard',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: guestBedroom?.id,
        state: ItemState.ACTIVE,
        value: '200.00',
        purchasePrice: '299.00',
        purchaseDate: '2022-01-15',
      },
      {
        userId,
        name: 'Nightstands (2)',
        description: 'Matching white oak',
        category: 'Furniture',
        currentBuildingId: homeId,
        currentLocationId: guestBedroom?.id,
        state: ItemState.ACTIVE,
        value: '150.00',
        purchasePrice: '198.00',
        purchaseDate: '2022-01-20',
      },
    ];

    const createdItems = await this.db.insert(items).values(itemsData).returning();

    // Create history entries for all items
    const historyEntries = createdItems.map((item) => ({
      itemId: item.id,
      eventType: ItemEventType.CREATED,
      actorId: userId,
      newState: item.state,
      newBuildingId: item.currentBuildingId,
      newLocationId: item.currentLocationId,
      newContainerId: item.currentContainerId,
      notes: 'Initial seed data',
    }));

    await this.db.insert(itemHistory).values(historyEntries);

    return createdItems;
  }
}

/**
 * Result summary from seed operations
 */
export interface SeedResult {
  buildings: number;
  locations: number;
  containers: number;
  items: number;
  elapsedMs: number;
}
