/**
 * Siri Shortcuts Service Tests
 *
 * AGENT-004: Siri Shortcuts - iOS automation integration
 */

import {
  SiriShortcutsService,
  SiriShortcutsManager,
  getSiriShortcutsManager,
} from '@/services/siri-shortcuts';
import type { ShortcutIntentRequest } from '@/services/siri-shortcuts';

// Mock Capacitor
jest.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: jest.fn().mockReturnValue('web'),
    isNativePlatform: jest.fn().mockReturnValue(false),
  },
}));

// Create a mock database that properly handles chained queries
// The service uses patterns like:
// - .select().from().where().limit() -> for findItem (first query)
// - .select().from().where() -> for subsequent queries (no limit)
function createMockDb() {
  const queryResults: unknown[] = [];
  let queryIndex = 0;

  // Create chainable object that returns promises
  const createChain = () => {
    const chain: Record<string, unknown> = {};

    chain.select = jest.fn().mockImplementation(() => chain);
    chain.from = jest.fn().mockImplementation(() => chain);
    chain.where = jest.fn().mockImplementation(() => {
      // Get the current index before incrementing
      const currentIndex = queryIndex;

      // Create a thenable object that also has a limit() method
      const thenable = {
        then: (resolve: (value: unknown) => void) => {
          // This is called when awaited directly (no .limit())
          return Promise.resolve(queryResults[queryIndex++] ?? []).then(resolve);
        },
        limit: jest.fn().mockImplementation(() => {
          // This is called when .limit() is chained
          return Promise.resolve(queryResults[queryIndex++] ?? []);
        }),
      };

      return thenable;
    });
    chain.insert = jest.fn().mockImplementation(() => chain);
    chain.values = jest.fn().mockImplementation(() => chain);
    chain.returning = jest.fn().mockResolvedValue([]);

    return chain;
  };

  const mockDb = createChain();

  return {
    ...mockDb,
    _setResults: (results: unknown[]) => {
      queryResults.length = 0;
      queryResults.push(...results);
      queryIndex = 0;
    },
    _reset: () => {
      queryResults.length = 0;
      queryIndex = 0;
    },
  };
}

describe('SiriShortcutsService', () => {
  let service: SiriShortcutsService;
  let mockDb: ReturnType<typeof createMockDb>;

  beforeEach(() => {
    mockDb = createMockDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new SiriShortcutsService(mockDb as any);
  });

  afterEach(() => {
    mockDb._reset();
  });

  describe('findItem', () => {
    it('returns not found for non-existent item', async () => {
      mockDb._setResults([
        [], // No items found
      ]);

      const result = await service.findItem('user-1', 'passport');

      expect(result.found).toBe(false);
      expect(result.itemName).toBe('passport');
      expect(result.responseText).toContain("couldn't find");
    });

    it('returns found item with location', async () => {
      const mockItem = {
        id: 'item-1',
        name: 'Passport',
        state: 'ACTIVE',
        currentLocationId: 'loc-1',
        currentAreaId: null,
        currentContainerId: null,
        updatedAt: new Date(),
      };

      const mockLocation = { name: 'Home Office', type: 'office' };

      mockDb._setResults([
        [mockItem],     // Item found
        [mockLocation], // Location found
        [],             // No area
        [],             // No container
      ]);

      const result = await service.findItem('user-1', 'passport');

      expect(result.found).toBe(true);
      expect(result.itemName).toBe('Passport');
      expect(result.location?.name).toBe('Home Office');
      expect(result.responseText).toContain('Home Office');
    });

    it('includes container in response when item is in container', async () => {
      const mockItem = {
        id: 'item-1',
        name: 'Watch',
        state: 'ACTIVE',
        currentLocationId: 'loc-1',
        currentAreaId: 'area-1',
        currentContainerId: 'container-1',
        updatedAt: new Date(),
      };

      const mockLocation = { name: 'Bedroom', type: 'home' };
      const mockArea = { name: 'Dresser' };
      const mockContainer = { name: 'Jewelry Box', type: 'box' };

      // Order: item query (.limit), location query (.where), area query (.where), container query (.where)
      mockDb._setResults([
        [mockItem],       // .limit() for item
        [mockLocation],   // .where() for location (item has locationId)
        [mockArea],       // .where() for area (item has areaId)
        [mockContainer],  // .where() for container (item has containerId)
      ]);

      const result = await service.findItem('user-1', 'watch');

      expect(result.found).toBe(true);
      expect(result.container?.name).toBe('Jewelry Box');
      expect(result.responseText).toContain('Jewelry Box');
    });
  });

  describe('getStorageSummary', () => {
    it('returns empty summary for user with no items', async () => {
      mockDb._setResults([
        [], // No items
        [], // No locations
      ]);

      const result = await service.getStorageSummary('user-1');

      expect(result.totalItems).toBe(0);
      expect(result.byLocation).toEqual([]);
      expect(result.responseText).toContain('empty');
    });

    it('returns summary with items grouped by location', async () => {
      const mockItems = [
        { id: 'item-1', name: 'Laptop', state: 'ACTIVE', currentLocationId: 'loc-1', updatedAt: new Date() },
        { id: 'item-2', name: 'Monitor', state: 'ACTIVE', currentLocationId: 'loc-1', updatedAt: new Date() },
        { id: 'item-3', name: 'Coat', state: 'STORED', currentLocationId: 'loc-2', updatedAt: new Date() },
      ];

      const mockLocations = [
        { id: 'loc-1', name: 'Home Office', type: 'office' },
        { id: 'loc-2', name: 'Storage', type: 'storage' },
      ];

      mockDb._setResults([
        mockItems,
        mockLocations,
      ]);

      const result = await service.getStorageSummary('user-1');

      expect(result.totalItems).toBe(3);
      expect(result.byLocation.length).toBe(2);
      expect(result.byState['ACTIVE']).toBe(2);
      expect(result.byState['STORED']).toBe(1);
      expect(result.responseText).toContain('3 items');
    });

    it('includes recent items in summary', async () => {
      const now = new Date();
      const older = new Date(now.getTime() - 86400000);

      const mockItems = [
        { id: 'item-1', name: 'Recent Item', state: 'ACTIVE', currentLocationId: 'loc-1', updatedAt: now },
        { id: 'item-2', name: 'Older Item', state: 'ACTIVE', currentLocationId: 'loc-1', updatedAt: older },
      ];

      const mockLocations = [
        { id: 'loc-1', name: 'Home', type: 'home' },
      ];

      mockDb._setResults([
        mockItems,
        mockLocations,
      ]);

      const result = await service.getStorageSummary('user-1');

      expect(result.recentItems.length).toBeLessThanOrEqual(5);
      expect(result.recentItems[0].name).toBe('Recent Item');
    });
  });

  describe('getLocationSummary', () => {
    it('returns null for non-existent location', async () => {
      mockDb._setResults([
        [], // No location found
      ]);

      const result = await service.getLocationSummary('user-1', 'loc-nonexistent');

      expect(result).toBeNull();
    });

    it('returns summary for location with items', async () => {
      const mockLocation = { id: 'loc-1', name: 'Home' };
      const mockAreas = [
        { id: 'area-1', name: 'Living Room' },
        { id: 'area-2', name: 'Bedroom' },
      ];
      const mockContainers = [
        { id: 'cont-1', name: 'Box 1', isSealed: false },
      ];
      const mockItems = [
        { id: 'item-1', currentAreaId: 'area-1', currentContainerId: null },
        { id: 'item-2', currentAreaId: 'area-1', currentContainerId: null },
      ];

      mockDb._setResults([
        [mockLocation],
        mockAreas,
        mockContainers,
        mockItems,
      ]);

      const result = await service.getLocationSummary('user-1', 'loc-1');

      expect(result).not.toBeNull();
      expect(result?.locationName).toBe('Home');
      expect(result?.totalItems).toBe(2);
      expect(result?.areas.length).toBe(2);
      expect(result?.responseText).toContain('Home');
    });

    it('returns summary for location with no items', async () => {
      const mockLocation = { id: 'loc-1', name: 'Empty Room' };

      mockDb._setResults([
        [mockLocation],
        [], // No areas
        [], // No containers
        [], // No items
      ]);

      const result = await service.getLocationSummary('user-1', 'loc-1');

      expect(result?.totalItems).toBe(0);
      expect(result?.responseText).toContain('no items');
    });
  });

  describe('handleIntent', () => {
    it('handles find_item intent', async () => {
      mockDb._setResults([[]]);

      const request: ShortcutIntentRequest = {
        intentType: 'find_item',
        parameters: { itemName: 'keys' },
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(true);
      expect(response.speakableText).toBeDefined();
    });

    it('handles storage_summary intent', async () => {
      mockDb._setResults([[], []]);

      const request: ShortcutIntentRequest = {
        intentType: 'storage_summary',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(true);
      expect(response.speakableText).toBeDefined();
    });

    it('handles location_summary intent', async () => {
      const mockLocation = { id: 'loc-1', name: 'Home' };
      mockDb._setResults([
        [mockLocation],
        [],
        [],
        [],
      ]);

      const request: ShortcutIntentRequest = {
        intentType: 'location_summary',
        parameters: { locationId: 'loc-1' },
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(true);
      expect(response.speakableText).toBeDefined();
    });

    it('handles quick_capture intent', async () => {
      const request: ShortcutIntentRequest = {
        intentType: 'quick_capture',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(true);
      expect(response.speakableText).toContain('quick capture');
    });

    it('handles recent_items intent', async () => {
      mockDb._setResults([[], []]);

      const request: ShortcutIntentRequest = {
        intentType: 'recent_items',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(true);
    });

    it('returns error for missing item name in find_item', async () => {
      const request: ShortcutIntentRequest = {
        intentType: 'find_item',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(false);
      expect(response.error).toContain('No item name');
    });

    it('returns error for missing location in location_summary', async () => {
      const request: ShortcutIntentRequest = {
        intentType: 'location_summary',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(false);
      expect(response.error).toContain('No location');
    });

    it('returns error for unknown intent type', async () => {
      const request: ShortcutIntentRequest = {
        // @ts-expect-error - Testing unknown intent type
        intentType: 'unknown_intent',
        parameters: {},
        userId: 'user-1',
      };

      const response = await service.handleIntent(request);

      expect(response.success).toBe(false);
      expect(response.error).toContain('Unknown intent');
    });
  });

  describe('getAvailableTemplates', () => {
    it('returns all shortcut templates', () => {
      const templates = service.getAvailableTemplates();

      expect(templates.length).toBe(5);
      expect(templates.map((t) => t.type)).toContain('find_item');
      expect(templates.map((t) => t.type)).toContain('storage_summary');
      expect(templates.map((t) => t.type)).toContain('location_summary');
      expect(templates.map((t) => t.type)).toContain('quick_capture');
      expect(templates.map((t) => t.type)).toContain('recent_items');
    });

    it('includes required and optional parameters', () => {
      const templates = service.getAvailableTemplates();

      const findItemTemplate = templates.find((t) => t.type === 'find_item');
      expect(findItemTemplate?.requiredParameters).toContain('itemName');

      const storageSummaryTemplate = templates.find((t) => t.type === 'storage_summary');
      expect(storageSummaryTemplate?.requiredParameters).toEqual([]);
    });

    it('includes suggested phrases', () => {
      const templates = service.getAvailableTemplates();

      templates.forEach((template) => {
        expect(template.suggestedPhrase).toBeDefined();
        expect(template.suggestedPhrase.length).toBeGreaterThan(0);
      });
    });

    it('includes descriptions for all templates', () => {
      const templates = service.getAvailableTemplates();

      templates.forEach((template) => {
        expect(template.title).toBeDefined();
        expect(template.description).toBeDefined();
      });
    });
  });
});

describe('SiriShortcutsManager', () => {
  let manager: SiriShortcutsManager;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset singleton
    // @ts-expect-error - accessing private static for testing
    SiriShortcutsManager.instance = null;
    manager = getSiriShortcutsManager();
  });

  describe('getInstance', () => {
    it('returns singleton instance', () => {
      const manager1 = getSiriShortcutsManager();
      const manager2 = getSiriShortcutsManager();

      expect(manager1).toBe(manager2);
    });
  });

  describe('isAvailable', () => {
    it('returns false on non-iOS platforms', async () => {
      await manager.initialize();

      expect(manager.isAvailable()).toBe(false);
    });
  });

  describe('parseShortcutUrl', () => {
    it('parses valid shortcut URL', () => {
      const url = 'possessions://shortcut/find_item?itemName=passport';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBe('find_item');
      expect(result.parameters.itemName).toBe('passport');
    });

    it('returns null type for invalid URL', () => {
      const url = 'https://example.com/something';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBeNull();
    });

    it('handles URL without parameters', () => {
      const url = 'possessions://shortcut/storage_summary';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBe('storage_summary');
      expect(result.parameters).toEqual({});
    });

    it('handles multiple parameters', () => {
      const url = 'possessions://shortcut/location_summary?locationId=loc-1&detailed=true';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBe('location_summary');
      expect(result.parameters.locationId).toBe('loc-1');
      expect(result.parameters.detailed).toBe('true');
    });

    it('handles malformed URLs gracefully', () => {
      const url = 'not-a-valid-url';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBeNull();
      expect(result.parameters).toEqual({});
    });

    it('returns null for non-shortcut possessions URLs', () => {
      const url = 'possessions://container/abc123';
      const result = manager.parseShortcutUrl(url);

      expect(result.type).toBeNull();
    });
  });

  describe('buildShortcutUrl', () => {
    it('builds URL without parameters', () => {
      const url = manager.buildShortcutUrl('storage_summary');

      expect(url).toBe('possessions://shortcut/storage_summary');
    });

    it('builds URL with parameters', () => {
      const url = manager.buildShortcutUrl('find_item', { itemName: 'passport' });

      expect(url).toContain('possessions://shortcut/find_item');
      expect(url).toContain('itemName=passport');
    });

    it('handles special characters in parameters', () => {
      const url = manager.buildShortcutUrl('find_item', { itemName: 'my keys' });

      // URL class uses + for spaces in search params
      expect(url).toContain('itemName=my');
    });

    it('builds URL with multiple parameters', () => {
      const url = manager.buildShortcutUrl('location_summary', {
        locationId: 'loc-1',
        detailed: 'true',
      });

      expect(url).toContain('locationId=loc-1');
      expect(url).toContain('detailed=true');
    });
  });

  describe('getSuggestedShortcuts', () => {
    it('returns suggested shortcuts', () => {
      const shortcuts = manager.getSuggestedShortcuts();

      expect(shortcuts.length).toBeGreaterThan(0);
      expect(shortcuts.every((s) => s.type && s.title && s.suggestedPhrase)).toBe(true);
    });

    it('includes find_item suggestion', () => {
      const shortcuts = manager.getSuggestedShortcuts();
      const findItem = shortcuts.find((s) => s.type === 'find_item');

      expect(findItem).toBeDefined();
      expect(findItem?.suggestedPhrase).toBeDefined();
    });

    it('includes storage_summary suggestion', () => {
      const shortcuts = manager.getSuggestedShortcuts();
      const storageSummary = shortcuts.find((s) => s.type === 'storage_summary');

      expect(storageSummary).toBeDefined();
    });

    it('includes quick_capture suggestion', () => {
      const shortcuts = manager.getSuggestedShortcuts();
      const quickCapture = shortcuts.find((s) => s.type === 'quick_capture');

      expect(quickCapture).toBeDefined();
    });

    it('includes recent_items suggestion', () => {
      const shortcuts = manager.getSuggestedShortcuts();
      const recentItems = shortcuts.find((s) => s.type === 'recent_items');

      expect(recentItems).toBeDefined();
    });
  });

  describe('donateShortcut', () => {
    it('returns error on non-iOS platform', async () => {
      await manager.initialize();

      const result = await manager.donateShortcut(
        'find_item',
        'Find Item',
        'Where is my passport'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('only available on iOS');
    });
  });

  describe('initialize', () => {
    it('can be called multiple times safely', async () => {
      await manager.initialize();
      await manager.initialize();

      expect(manager.isAvailable()).toBe(false);
    });
  });
});
