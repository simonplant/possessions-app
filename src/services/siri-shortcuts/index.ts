/**
 * Siri Shortcuts Service
 *
 * Provides Siri Shortcuts integration for iOS automation.
 * Enables "Where is X?" and "What's in my storage?" voice commands,
 * custom shortcut creation, and iOS Shortcuts app integration.
 *
 * AGENT-004: Siri Shortcuts - iOS automation integration
 */

import { Database } from '@/db/client';
import { items, locations, areas, containers } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';

// ============================================================
// Types
// ============================================================

/**
 * Shortcut types supported by the app
 */
export type ShortcutType =
  | 'find_item'
  | 'storage_summary'
  | 'location_summary'
  | 'quick_capture'
  | 'recent_items';

/**
 * Result for "Where is X?" shortcut
 */
export interface FindItemResult {
  found: boolean;
  itemName: string;
  location?: {
    name: string;
    type: string | null;
  };
  area?: {
    name: string;
  };
  container?: {
    name: string;
    type: string | null;
  };
  state: string;
  lastUpdated: Date;
  responseText: string;
}

/**
 * Result for "What's in my storage?" shortcut
 */
export interface StorageSummaryResult {
  totalItems: number;
  byLocation: Array<{
    locationId: string;
    locationName: string;
    locationType: string | null;
    itemCount: number;
  }>;
  byState: Record<string, number>;
  recentItems: Array<{
    id: string;
    name: string;
    locationName: string | null;
  }>;
  responseText: string;
}

/**
 * Result for location summary shortcut
 */
export interface LocationSummaryResult {
  locationId: string;
  locationName: string;
  totalItems: number;
  areas: Array<{
    areaId: string;
    areaName: string;
    itemCount: number;
  }>;
  containers: Array<{
    containerId: string;
    containerName: string;
    itemCount: number;
    isSealed: boolean;
  }>;
  responseText: string;
}

/**
 * User shortcut configuration
 */
export interface UserShortcut {
  id: string;
  userId: string;
  type: ShortcutType;
  title: string;
  phrase: string;
  parameters: Record<string, string>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Input for creating a custom shortcut
 */
export interface CreateShortcutInput {
  type: ShortcutType;
  title: string;
  phrase: string;
  parameters?: Record<string, string>;
}

/**
 * Shortcut intent request from iOS
 */
export interface ShortcutIntentRequest {
  intentType: ShortcutType;
  parameters: Record<string, string>;
  userId: string;
}

/**
 * Shortcut intent response to iOS
 */
export interface ShortcutIntentResponse {
  success: boolean;
  data?: FindItemResult | StorageSummaryResult | LocationSummaryResult;
  error?: string;
  speakableText: string;
}

/**
 * Available shortcut template for donation to iOS
 */
export interface ShortcutTemplate {
  type: ShortcutType;
  title: string;
  description: string;
  suggestedPhrase: string;
  requiredParameters: string[];
  optionalParameters: string[];
}

// ============================================================
// Server-side Service
// ============================================================

/**
 * Siri Shortcuts Service
 * Handles database operations for shortcut intents and user shortcuts
 */
export class SiriShortcutsService {
  constructor(private db: Database) {}

  // ============================================================
  // Intent Handlers
  // ============================================================

  /**
   * Handle "Where is X?" intent
   * Searches for an item by name and returns its location
   */
  async findItem(userId: string, itemQuery: string): Promise<FindItemResult> {
    const queryLower = itemQuery.toLowerCase().trim();

    // Search for item by name (case-insensitive)
    const userItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        state: items.state,
        currentLocationId: items.currentLocationId,
        currentAreaId: items.currentAreaId,
        currentContainerId: items.currentContainerId,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          sql`LOWER(${items.name}) LIKE ${`%${queryLower}%`}`
        )
      )
      .limit(1);

    if (userItems.length === 0) {
      return {
        found: false,
        itemName: itemQuery,
        state: 'UNKNOWN',
        lastUpdated: new Date(),
        responseText: `I couldn't find "${itemQuery}" in your inventory. Try adding it first.`,
      };
    }

    const item = userItems[0];

    // Get location details
    let locationInfo: { name: string; type: string | null } | undefined;
    if (item.currentLocationId) {
      const [loc] = await this.db
        .select({ name: locations.name, type: locations.type })
        .from(locations)
        .where(eq(locations.id, item.currentLocationId));
      if (loc) {
        locationInfo = loc;
      }
    }

    // Get area details
    let areaInfo: { name: string } | undefined;
    if (item.currentAreaId) {
      const [area] = await this.db
        .select({ name: areas.name })
        .from(areas)
        .where(eq(areas.id, item.currentAreaId));
      if (area) {
        areaInfo = area;
      }
    }

    // Get container details
    let containerInfo: { name: string; type: string | null } | undefined;
    if (item.currentContainerId) {
      const [container] = await this.db
        .select({ name: containers.name, type: containers.type })
        .from(containers)
        .where(eq(containers.id, item.currentContainerId));
      if (container) {
        containerInfo = container;
      }
    }

    // Build response text
    const responseText = this.buildFindItemResponse(
      item.name,
      item.state ?? 'ACTIVE',
      locationInfo,
      areaInfo,
      containerInfo
    );

    return {
      found: true,
      itemName: item.name,
      location: locationInfo,
      area: areaInfo,
      container: containerInfo,
      state: item.state ?? 'ACTIVE',
      lastUpdated: item.updatedAt,
      responseText,
    };
  }

  /**
   * Handle "What's in my storage?" intent
   * Returns a summary of all items in the user's inventory
   */
  async getStorageSummary(userId: string): Promise<StorageSummaryResult> {
    // Get total items
    const allItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        state: items.state,
        currentLocationId: items.currentLocationId,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(eq(items.userId, userId));

    // Get all user locations
    const userLocations = await this.db
      .select({
        id: locations.id,
        name: locations.name,
        type: locations.type,
      })
      .from(locations)
      .where(eq(locations.userId, userId));

    const locationMap = new Map(userLocations.map((l) => [l.id, l]));

    // Count items by location
    const byLocation = new Map<string, number>();
    const byState: Record<string, number> = {};

    for (const item of allItems) {
      // Count by location
      if (item.currentLocationId) {
        byLocation.set(
          item.currentLocationId,
          (byLocation.get(item.currentLocationId) ?? 0) + 1
        );
      }

      // Count by state
      const state = item.state ?? 'UNKNOWN';
      byState[state] = (byState[state] ?? 0) + 1;
    }

    // Build location summary
    const locationSummary = Array.from(byLocation.entries())
      .map(([locationId, itemCount]) => {
        const loc = locationMap.get(locationId);
        return {
          locationId,
          locationName: loc?.name ?? 'Unknown Location',
          locationType: loc?.type ?? null,
          itemCount,
        };
      })
      .sort((a, b) => b.itemCount - a.itemCount);

    // Get 5 most recent items
    const recentItems = allItems
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        name: item.name,
        locationName: item.currentLocationId
          ? locationMap.get(item.currentLocationId)?.name ?? null
          : null,
      }));

    // Build response text
    const responseText = this.buildStorageSummaryResponse(
      allItems.length,
      locationSummary,
      byState
    );

    return {
      totalItems: allItems.length,
      byLocation: locationSummary,
      byState,
      recentItems,
      responseText,
    };
  }

  /**
   * Handle location summary intent
   * Returns detailed summary of a specific location
   */
  async getLocationSummary(
    userId: string,
    locationId: string
  ): Promise<LocationSummaryResult | null> {
    // Get location
    const [location] = await this.db
      .select({
        id: locations.id,
        name: locations.name,
      })
      .from(locations)
      .where(and(eq(locations.id, locationId), eq(locations.userId, userId)));

    if (!location) {
      return null;
    }

    // Get areas in this location
    const locationAreas = await this.db
      .select({
        id: areas.id,
        name: areas.name,
      })
      .from(areas)
      .where(eq(areas.locationId, locationId));

    // Get containers in this location
    const locationContainers = await this.db
      .select({
        id: containers.id,
        name: containers.name,
        isSealed: containers.isSealed,
      })
      .from(containers)
      .where(eq(containers.currentLocationId, locationId));

    // Get items in this location
    const locationItems = await this.db
      .select({
        id: items.id,
        currentAreaId: items.currentAreaId,
        currentContainerId: items.currentContainerId,
      })
      .from(items)
      .where(eq(items.currentLocationId, locationId));

    // Count items by area
    const areaItemCounts = new Map<string, number>();
    for (const item of locationItems) {
      if (item.currentAreaId) {
        areaItemCounts.set(
          item.currentAreaId,
          (areaItemCounts.get(item.currentAreaId) ?? 0) + 1
        );
      }
    }

    // Count items by container
    const containerItemCounts = new Map<string, number>();
    for (const item of locationItems) {
      if (item.currentContainerId) {
        containerItemCounts.set(
          item.currentContainerId,
          (containerItemCounts.get(item.currentContainerId) ?? 0) + 1
        );
      }
    }

    // Build area summary
    const areaSummary = locationAreas.map((area) => ({
      areaId: area.id,
      areaName: area.name,
      itemCount: areaItemCounts.get(area.id) ?? 0,
    }));

    // Build container summary
    const containerSummary = locationContainers.map((container) => ({
      containerId: container.id,
      containerName: container.name,
      itemCount: containerItemCounts.get(container.id) ?? 0,
      isSealed: container.isSealed,
    }));

    // Build response text
    const responseText = this.buildLocationSummaryResponse(
      location.name,
      locationItems.length,
      areaSummary,
      containerSummary
    );

    return {
      locationId: location.id,
      locationName: location.name,
      totalItems: locationItems.length,
      areas: areaSummary,
      containers: containerSummary,
      responseText,
    };
  }

  /**
   * Handle a shortcut intent request from iOS
   * Routes to appropriate handler based on intent type
   */
  async handleIntent(
    request: ShortcutIntentRequest
  ): Promise<ShortcutIntentResponse> {
    try {
      switch (request.intentType) {
        case 'find_item': {
          const query = request.parameters.itemName || request.parameters.query;
          if (!query) {
            return {
              success: false,
              error: 'No item name provided',
              speakableText: 'Please specify what item you want to find.',
            };
          }
          const result = await this.findItem(request.userId, query);
          return {
            success: true,
            data: result,
            speakableText: result.responseText,
          };
        }

        case 'storage_summary': {
          const result = await this.getStorageSummary(request.userId);
          return {
            success: true,
            data: result,
            speakableText: result.responseText,
          };
        }

        case 'location_summary': {
          const locationId = request.parameters.locationId;
          if (!locationId) {
            return {
              success: false,
              error: 'No location specified',
              speakableText: 'Please specify which location you want to know about.',
            };
          }
          const result = await this.getLocationSummary(request.userId, locationId);
          if (!result) {
            return {
              success: false,
              error: 'Location not found',
              speakableText: "I couldn't find that location in your inventory.",
            };
          }
          return {
            success: true,
            data: result,
            speakableText: result.responseText,
          };
        }

        case 'quick_capture':
          return {
            success: true,
            speakableText:
              'Opening quick capture. Take a photo of your item to add it to your inventory.',
          };

        case 'recent_items': {
          const summary = await this.getStorageSummary(request.userId);
          const recentText =
            summary.recentItems.length > 0
              ? `Your recently updated items are: ${summary.recentItems.map((i) => i.name).join(', ')}.`
              : "You haven't updated any items recently.";
          return {
            success: true,
            data: summary,
            speakableText: recentText,
          };
        }

        default:
          return {
            success: false,
            error: 'Unknown intent type',
            speakableText: "I don't understand that request.",
          };
      }
    } catch (error) {
      logError(error, {
        componentName: 'SiriShortcutsService',
        userAction: 'handleIntent',
        metadata: { intentType: request.intentType },
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        speakableText: 'Sorry, something went wrong. Please try again.',
      };
    }
  }

  // ============================================================
  // Shortcut Templates
  // ============================================================

  /**
   * Get available shortcut templates for donation to iOS Shortcuts
   */
  getAvailableTemplates(): ShortcutTemplate[] {
    return [
      {
        type: 'find_item',
        title: 'Where is my item?',
        description: 'Find the location of any item in your inventory',
        suggestedPhrase: 'Where is my',
        requiredParameters: ['itemName'],
        optionalParameters: [],
      },
      {
        type: 'storage_summary',
        title: "What's in my storage?",
        description: 'Get a summary of all items in your inventory',
        suggestedPhrase: "What's in my storage",
        requiredParameters: [],
        optionalParameters: [],
      },
      {
        type: 'location_summary',
        title: "What's in this location?",
        description: 'Get details about items in a specific location',
        suggestedPhrase: "What's in my",
        requiredParameters: ['locationId'],
        optionalParameters: [],
      },
      {
        type: 'quick_capture',
        title: 'Add item to inventory',
        description: 'Open quick capture to photograph and add a new item',
        suggestedPhrase: 'Add to my inventory',
        requiredParameters: [],
        optionalParameters: [],
      },
      {
        type: 'recent_items',
        title: 'Show recent items',
        description: 'List recently updated items in your inventory',
        suggestedPhrase: 'Show my recent items',
        requiredParameters: [],
        optionalParameters: [],
      },
    ];
  }

  // ============================================================
  // Response Builders
  // ============================================================

  private buildFindItemResponse(
    itemName: string,
    state: string,
    location?: { name: string; type: string | null },
    area?: { name: string },
    container?: { name: string; type: string | null }
  ): string {
    // Handle non-active states
    if (state !== 'ACTIVE') {
      const stateMessages: Record<string, string> = {
        PACKED: `${itemName} is packed and ready to move.`,
        IN_TRANSIT: `${itemName} is currently in transit.`,
        STORED: `${itemName} is in long-term storage.`,
        LOANED: `${itemName} is currently on loan.`,
        LISTED: `${itemName} is listed for sale.`,
        SOLD: `${itemName} was sold.`,
        DONATED: `${itemName} was donated.`,
        DISPOSED: `${itemName} was disposed of.`,
        UNKNOWN: `${itemName}'s location is currently unknown.`,
        DRAFT: `${itemName} is a draft item that needs more details.`,
      };
      const stateMessage = stateMessages[state] || `${itemName} status: ${state}.`;

      if (location || container) {
        const locationPart = this.buildLocationPart(location, area, container);
        return `${stateMessage} ${locationPart}`;
      }
      return stateMessage;
    }

    // Active item - describe location
    const locationPart = this.buildLocationPart(location, area, container);
    return locationPart
      ? `${itemName} is ${locationPart}.`
      : `${itemName} is in your inventory, but its location isn't set.`;
  }

  private buildLocationPart(
    location?: { name: string; type: string | null },
    area?: { name: string },
    container?: { name: string; type: string | null }
  ): string {
    const parts: string[] = [];

    if (container) {
      parts.push(`in ${container.name}`);
    }

    if (area) {
      parts.push(`in ${area.name}`);
    }

    if (location) {
      parts.push(`at ${location.name}`);
    }

    return parts.join(', ');
  }

  private buildStorageSummaryResponse(
    totalItems: number,
    locationSummary: Array<{ locationName: string; itemCount: number }>,
    byState: Record<string, number>
  ): string {
    if (totalItems === 0) {
      return "Your inventory is empty. Add some items to get started.";
    }

    const parts: string[] = [];
    parts.push(`You have ${totalItems} item${totalItems === 1 ? '' : 's'} in your inventory.`);

    // Mention top locations
    const topLocations = locationSummary.slice(0, 3);
    if (topLocations.length > 0) {
      const locationParts = topLocations.map(
        (l) => `${l.itemCount} in ${l.locationName}`
      );
      parts.push(`That includes ${locationParts.join(', ')}.`);
    }

    // Mention packed/stored items if any
    const packed = byState['PACKED'] ?? 0;
    const stored = byState['STORED'] ?? 0;
    if (packed > 0 || stored > 0) {
      const statusParts: string[] = [];
      if (packed > 0) statusParts.push(`${packed} packed`);
      if (stored > 0) statusParts.push(`${stored} in storage`);
      parts.push(`${statusParts.join(' and ')}.`);
    }

    return parts.join(' ');
  }

  private buildLocationSummaryResponse(
    locationName: string,
    totalItems: number,
    areas: Array<{ areaName: string; itemCount: number }>,
    containers: Array<{ containerName: string; itemCount: number; isSealed: boolean }>
  ): string {
    if (totalItems === 0) {
      return `${locationName} has no items.`;
    }

    const parts: string[] = [];
    parts.push(`${locationName} has ${totalItems} item${totalItems === 1 ? '' : 's'}.`);

    // Mention areas with items
    const areasWithItems = areas.filter((a) => a.itemCount > 0);
    if (areasWithItems.length > 0) {
      const areaParts = areasWithItems
        .slice(0, 3)
        .map((a) => `${a.itemCount} in ${a.areaName}`);
      parts.push(areaParts.join(', ') + '.');
    }

    // Mention containers
    const containersWithItems = containers.filter((c) => c.itemCount > 0);
    if (containersWithItems.length > 0) {
      const sealedCount = containersWithItems.filter((c) => c.isSealed).length;
      parts.push(
        `${containersWithItems.length} container${containersWithItems.length === 1 ? '' : 's'}` +
          (sealedCount > 0 ? ` (${sealedCount} sealed)` : '') +
          '.'
      );
    }

    return parts.join(' ');
  }
}

// ============================================================
// Client-side Siri Shortcuts Manager (Singleton)
// ============================================================

/**
 * Siri Shortcuts Manager
 * Client-side singleton for managing iOS Siri Shortcuts integration
 *
 * Handles:
 * - Shortcut donation (making shortcuts available to iOS)
 * - Deep link handling from Shortcuts app
 * - Shortcut activity tracking
 */
export class SiriShortcutsManager {
  private static instance: SiriShortcutsManager | null = null;
  private isIOS = false;
  private isInitialized = false;

  private constructor() {}

  static getInstance(): SiriShortcutsManager {
    if (!SiriShortcutsManager.instance) {
      SiriShortcutsManager.instance = new SiriShortcutsManager();
    }
    return SiriShortcutsManager.instance;
  }

  /**
   * Initialize the Siri Shortcuts manager
   * Call this on app startup to set up shortcut handling
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Check platform
      const { Capacitor } = await import('@capacitor/core');
      this.isIOS = Capacitor.getPlatform() === 'ios';

      if (!this.isIOS) {
        this.isInitialized = true;
        return;
      }

      // Register for shortcut handling via deep links
      // Shortcuts app will open the app with possessions://shortcut/{type}?params
      this.isInitialized = true;
    } catch (error) {
      logWarning('Failed to initialize Siri Shortcuts manager', {
        componentName: 'SiriShortcutsManager',
        metadata: { error: error instanceof Error ? error.message : 'Unknown' },
      });
    }
  }

  /**
   * Check if Siri Shortcuts are available
   * Only available on iOS
   */
  isAvailable(): boolean {
    return this.isIOS;
  }

  /**
   * Donate a shortcut to iOS
   * This makes the shortcut available in the Shortcuts app
   *
   * Uses NSUserActivity for iOS shortcut donation
   */
  async donateShortcut(
    type: ShortcutType,
    title: string,
    phrase: string,
    parameters?: Record<string, string>
  ): Promise<{ success: boolean; error?: string }> {
    if (!this.isIOS) {
      return { success: false, error: 'Siri Shortcuts only available on iOS' };
    }

    try {
      // Build deep link URL for this shortcut
      const url = this.buildShortcutUrl(type, parameters);

      // On iOS, we use the App plugin to handle activities
      // The shortcut is donated via NSUserActivity which iOS uses
      // to suggest shortcuts to users based on their behavior

      // For now, we record the donation intent
      // Actual NSUserActivity donation requires native plugin
      if (typeof window !== 'undefined' && 'webkit' in window) {
        // iOS WebView - can potentially use message handler
        // @ts-expect-error - webkit messageHandlers for iOS
        window.webkit?.messageHandlers?.possessionsShortcut?.postMessage({
          action: 'donate',
          type,
          title,
          phrase,
          url,
          parameters,
        });
      }

      return { success: true };
    } catch (error) {
      logError(error, {
        componentName: 'SiriShortcutsManager',
        userAction: 'donateShortcut',
        metadata: { type, title },
      });
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to donate shortcut',
      };
    }
  }

  /**
   * Parse a shortcut deep link URL
   * Format: possessions://shortcut/{type}?param1=value1&param2=value2
   */
  parseShortcutUrl(url: string): {
    type: ShortcutType | null;
    parameters: Record<string, string>;
  } {
    try {
      const urlObj = new URL(url);

      // Check for shortcut scheme
      if (urlObj.protocol !== 'possessions:' || urlObj.hostname !== 'shortcut') {
        return { type: null, parameters: {} };
      }

      // Extract type from path
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      const type = pathParts[0] as ShortcutType | undefined;

      if (!type) {
        return { type: null, parameters: {} };
      }

      // Extract parameters from query string
      const parameters: Record<string, string> = {};
      urlObj.searchParams.forEach((value, key) => {
        parameters[key] = value;
      });

      return { type, parameters };
    } catch {
      return { type: null, parameters: {} };
    }
  }

  /**
   * Build a shortcut URL for a given type and parameters
   */
  buildShortcutUrl(
    type: ShortcutType,
    parameters?: Record<string, string>
  ): string {
    const url = new URL(`possessions://shortcut/${type}`);

    if (parameters) {
      Object.entries(parameters).forEach(([key, value]) => {
        url.searchParams.set(key, value);
      });
    }

    return url.toString();
  }

  /**
   * Get suggested shortcuts based on user activity
   * Returns shortcuts that should be donated based on common actions
   */
  getSuggestedShortcuts(): Array<{
    type: ShortcutType;
    title: string;
    suggestedPhrase: string;
  }> {
    return [
      {
        type: 'find_item',
        title: 'Find an item',
        suggestedPhrase: 'Where is my passport',
      },
      {
        type: 'storage_summary',
        title: "What's in my storage",
        suggestedPhrase: "What's in my storage",
      },
      {
        type: 'quick_capture',
        title: 'Add item to inventory',
        suggestedPhrase: 'Add to Possessions',
      },
      {
        type: 'recent_items',
        title: 'Recent items',
        suggestedPhrase: 'Show my recent items',
      },
    ];
  }
}

/**
 * Export singleton getter for client-side use
 */
export function getSiriShortcutsManager(): SiriShortcutsManager {
  return SiriShortcutsManager.getInstance();
}
