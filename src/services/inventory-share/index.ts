import { Database } from '@/db/client';
import {
  items,
  locations,
  inventoryShares,
  inventoryShareAccess,
  CreateInventoryShareOptions,
  InventoryShare,
  ShareScope,
} from '@/db/schema';
import { eq, and, or, gt, isNull } from 'drizzle-orm';

/**
 * Shared inventory item for public access
 */
export interface SharedInventoryItem {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  subCategory: string | null;
  quantity: string | null;
  condition: string | null;
  images: string[] | null;
  value: string | null;
  purchaseDate: string | null;
  currentValue: string | null;
  location: {
    name: string;
    area?: string;
    container?: string;
  } | null;
  notes: string | null;
}

/**
 * Shared inventory data for public access
 */
export interface SharedInventoryData {
  share: {
    name: string | null;
    scope: ShareScope;
    createdAt: string;
    expiresAt: string | null;
  };
  items: SharedInventoryItem[];
  location?: {
    name: string;
    type: string;
  };
  totalItems: number;
}

/**
 * Share access info
 */
export interface ShareAccessInfo {
  accessedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
}

/**
 * InventoryShareService
 *
 * Manages read-only shareable links for inventory viewing.
 * I2-001: Read-only sharing - Share inventory with trusted person
 */
export class InventoryShareService {
  constructor(private db: Database) {}

  /**
   * Generate a secure random share code
   */
  private generateShareCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < 16; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Create a new inventory share link
   */
  async createShare(options: CreateInventoryShareOptions): Promise<InventoryShare> {
    const {
      userId,
      scope,
      itemId,
      locationId,
      name,
      recipientName,
      recipientEmail,
      expiresInHours,
      maxViews,
      includePhotos = true,
      includeValues = false,
      includeLocations = true,
      includeNotes = false,
    } = options;

    // Validate scope and references
    if (scope === ShareScope.ITEM && !itemId) {
      throw new Error('itemId is required for item scope');
    }
    if (scope === ShareScope.LOCATION && !locationId) {
      throw new Error('locationId is required for location scope');
    }

    // Verify item exists and belongs to user (for item scope)
    if (scope === ShareScope.ITEM && itemId) {
      const item = await this.db.query.items.findFirst({
        where: and(eq(items.id, itemId), eq(items.userId, userId)),
      });
      if (!item) {
        throw new Error('Item not found');
      }
    }

    // Verify location exists and belongs to user (for location scope)
    if (scope === ShareScope.LOCATION && locationId) {
      const location = await this.db.query.locations.findFirst({
        where: and(eq(locations.id, locationId), eq(locations.userId, userId)),
      });
      if (!location) {
        throw new Error('Location not found');
      }
    }

    const shareCode = this.generateShareCode();
    const expiresAt = expiresInHours ? new Date(Date.now() + expiresInHours * 60 * 60 * 1000) : null;

    const [share] = await this.db
      .insert(inventoryShares)
      .values({
        userId,
        shareCode,
        scope,
        itemId: scope === ShareScope.ITEM ? itemId : null,
        locationId: scope === ShareScope.LOCATION ? locationId : null,
        name,
        recipientName,
        recipientEmail,
        expiresAt,
        maxViews,
        includePhotos,
        includeValues,
        includeLocations,
        includeNotes,
      })
      .returning();

    return share;
  }

  /**
   * Get a share by its code (without incrementing view count)
   */
  async getShareByCode(shareCode: string): Promise<InventoryShare | null> {
    const share = await this.db.query.inventoryShares.findFirst({
      where: eq(inventoryShares.shareCode, shareCode),
    });

    return share || null;
  }

  /**
   * Validate if a share is accessible
   */
  private isShareValid(share: InventoryShare): boolean {
    // Check if active
    if (!share.isActive || share.revokedAt) {
      return false;
    }

    // Check expiration
    if (share.expiresAt && new Date() > share.expiresAt) {
      return false;
    }

    // Check max views
    if (share.maxViews && share.viewCount >= share.maxViews) {
      return false;
    }

    return true;
  }

  /**
   * Access a share (validates and increments view count)
   */
  async accessShare(
    shareCode: string,
    accessInfo?: { ipAddress?: string; userAgent?: string }
  ): Promise<SharedInventoryData | null> {
    const share = await this.getShareByCode(shareCode);

    if (!share || !this.isShareValid(share)) {
      return null;
    }

    // Get items based on scope
    let sharedItems: SharedInventoryItem[] = [];
    let locationInfo: { name: string; type: string } | undefined;

    if (share.scope === ShareScope.ITEM && share.itemId) {
      const item = await this.db.query.items.findFirst({
        where: eq(items.id, share.itemId),
        with: {
          currentLocation: true,
          currentArea: true,
          currentContainer: true,
        },
      });

      if (item) {
        sharedItems = [this.formatSharedItem(item, share)];
      }
    } else if (share.scope === ShareScope.LOCATION && share.locationId) {
      const location = await this.db.query.locations.findFirst({
        where: eq(locations.id, share.locationId),
      });

      if (location) {
        locationInfo = { name: location.name, type: location.type };

        const locationItems = await this.db.query.items.findMany({
          where: and(
            eq(items.userId, share.userId),
            eq(items.currentLocationId, share.locationId)
          ),
          with: {
            currentLocation: true,
            currentArea: true,
            currentContainer: true,
          },
        });

        sharedItems = locationItems.map((item) => this.formatSharedItem(item, share));
      }
    } else if (share.scope === ShareScope.ALL) {
      const allItems = await this.db.query.items.findMany({
        where: eq(items.userId, share.userId),
        with: {
          currentLocation: true,
          currentArea: true,
          currentContainer: true,
        },
      });

      sharedItems = allItems.map((item) => this.formatSharedItem(item, share));
    }

    // Increment view count and log access
    await this.db
      .update(inventoryShares)
      .set({
        viewCount: share.viewCount + 1,
        lastViewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(inventoryShares.id, share.id));

    // Log access details
    if (accessInfo?.ipAddress || accessInfo?.userAgent) {
      await this.db.insert(inventoryShareAccess).values({
        shareId: share.id,
        ipAddress: accessInfo.ipAddress,
        userAgent: accessInfo.userAgent,
      });
    }

    return {
      share: {
        name: share.name,
        scope: share.scope as ShareScope,
        createdAt: share.createdAt.toISOString(),
        expiresAt: share.expiresAt?.toISOString() || null,
      },
      items: sharedItems,
      location: locationInfo,
      totalItems: sharedItems.length,
    };
  }

  /**
   * Format an item for sharing based on share settings
   */
  private formatSharedItem(
    item: {
      id: string;
      name: string;
      description: string | null;
      category: string | null;
      subCategory: string | null;
      quantity: string | null;
      condition: string | null;
      images: string[] | null;
      value: string | null;
      purchaseDate: string | null;
      currentValue: string | null;
      notes: string | null;
      currentLocation?: { name: string } | null;
      currentArea?: { name: string } | null;
      currentContainer?: { name: string } | null;
    },
    share: InventoryShare
  ): SharedInventoryItem {
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      subCategory: item.subCategory,
      quantity: item.quantity,
      condition: item.condition,
      images: share.includePhotos ? item.images : null,
      value: share.includeValues ? item.value : null,
      purchaseDate: share.includeValues ? item.purchaseDate : null,
      currentValue: share.includeValues ? item.currentValue : null,
      location: share.includeLocations && item.currentLocation
        ? {
            name: item.currentLocation.name,
            area: item.currentArea?.name,
            container: item.currentContainer?.name,
          }
        : null,
      notes: share.includeNotes ? item.notes : null,
    };
  }

  /**
   * Revoke a share
   */
  async revokeShare(shareId: string, userId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(inventoryShares)
      .set({
        isActive: false,
        revokedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(inventoryShares.id, shareId), eq(inventoryShares.userId, userId)))
      .returning({ id: inventoryShares.id });

    return Boolean(updated);
  }

  /**
   * Get all shares for a user
   */
  async getUserShares(userId: string): Promise<InventoryShare[]> {
    return this.db.query.inventoryShares.findMany({
      where: eq(inventoryShares.userId, userId),
      orderBy: (shares, { desc }) => [desc(shares.createdAt)],
    });
  }

  /**
   * Get active shares for a user
   */
  async getActiveUserShares(userId: string): Promise<InventoryShare[]> {
    return this.db.query.inventoryShares.findMany({
      where: and(
        eq(inventoryShares.userId, userId),
        eq(inventoryShares.isActive, true),
        or(isNull(inventoryShares.expiresAt), gt(inventoryShares.expiresAt, new Date()))
      ),
      orderBy: (shares, { desc }) => [desc(shares.createdAt)],
    });
  }

  /**
   * Get access log for a share
   */
  async getShareAccessLog(shareId: string, userId: string): Promise<ShareAccessInfo[]> {
    // Verify ownership first
    const share = await this.db.query.inventoryShares.findFirst({
      where: and(eq(inventoryShares.id, shareId), eq(inventoryShares.userId, userId)),
    });

    if (!share) {
      throw new Error('Share not found');
    }

    const accessLog = await this.db.query.inventoryShareAccess.findMany({
      where: eq(inventoryShareAccess.shareId, shareId),
      orderBy: (access, { desc }) => [desc(access.accessedAt)],
    });

    return accessLog.map((access) => ({
      accessedAt: access.accessedAt.toISOString(),
      ipAddress: access.ipAddress,
      userAgent: access.userAgent,
    }));
  }

  /**
   * Update share settings
   */
  async updateShare(
    shareId: string,
    userId: string,
    updates: {
      name?: string;
      recipientName?: string;
      recipientEmail?: string;
      expiresAt?: Date | null;
      maxViews?: number | null;
      includePhotos?: boolean;
      includeValues?: boolean;
      includeLocations?: boolean;
      includeNotes?: boolean;
    }
  ): Promise<InventoryShare | null> {
    const [updated] = await this.db
      .update(inventoryShares)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(and(eq(inventoryShares.id, shareId), eq(inventoryShares.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Delete a share permanently
   */
  async deleteShare(shareId: string, userId: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(inventoryShares)
      .where(and(eq(inventoryShares.id, shareId), eq(inventoryShares.userId, userId)))
      .returning({ id: inventoryShares.id });

    return Boolean(deleted);
  }

  /**
   * Get a share by ID (for authenticated management)
   */
  async getShareById(shareId: string, userId: string): Promise<InventoryShare | null> {
    const share = await this.db.query.inventoryShares.findFirst({
      where: and(eq(inventoryShares.id, shareId), eq(inventoryShares.userId, userId)),
    });

    return share || null;
  }
}
