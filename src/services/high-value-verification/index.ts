import { Database } from '@/db/client';
import { items, userAlertPreferences, itemHistory } from '@/db/schema';
import { eq, and, gte, desc, inArray } from 'drizzle-orm';
import { AlertService } from '@/services/alert';

/**
 * High-Value Item Verification Service (PROMPT-002)
 *
 * Manages periodic verification prompts for high-value items.
 * Key features:
 * - Configurable high-value threshold (default $500)
 * - Quarterly verification prompts (90 days)
 * - Maximum 3 prompts per week to prevent fatigue
 * - Quick confirm, update location, or mark as missing actions
 */

export interface HighValueVerificationItem {
  item: {
    id: string;
    name: string;
    value: string | null;
    images: string[] | null;
    category: string | null;
    currentLocation: { id: string; name: string } | null;
    currentArea: { id: string; name: string } | null;
    currentContainer: { id: string; name: string } | null;
    lastVerifiedAt: Date | null;
  };
  daysSinceVerified: number;
  isOverdue: boolean;
}

export interface HighValueVerificationSettings {
  threshold: number;
  maxPromptsPerWeek: number;
}

export class HighValueVerificationService {
  private alertService: AlertService;

  constructor(private db: Database) {
    this.alertService = new AlertService(db);
  }

  /**
   * Get user's high-value verification settings
   */
  async getSettings(userId: string): Promise<HighValueVerificationSettings> {
    const prefs = await this.alertService.getPreferences(userId);
    return {
      threshold: prefs.highValueThreshold,
      maxPromptsPerWeek: prefs.highValueMaxPromptsPerWeek,
    };
  }

  /**
   * Update user's high-value verification settings
   */
  async updateSettings(
    userId: string,
    settings: Partial<HighValueVerificationSettings>
  ): Promise<HighValueVerificationSettings> {
    const updateData: Partial<typeof userAlertPreferences.$inferInsert> = {};

    if (settings.threshold !== undefined) {
      updateData.highValueThreshold = settings.threshold;
    }
    if (settings.maxPromptsPerWeek !== undefined) {
      updateData.highValueMaxPromptsPerWeek = settings.maxPromptsPerWeek;
    }

    const existingPrefs = await this.alertService.getPreferences(userId);

    const [updated] = await this.db
      .update(userAlertPreferences)
      .set({
        ...updateData,
        updatedAt: new Date(),
      })
      .where(eq(userAlertPreferences.id, existingPrefs.id))
      .returning();

    return {
      threshold: updated.highValueThreshold,
      maxPromptsPerWeek: updated.highValueMaxPromptsPerWeek,
    };
  }

  /**
   * Get high-value items that need verification
   * Items above threshold that haven't been verified in 90 days
   */
  async getItemsNeedingVerification(
    userId: string,
    options?: { limit?: number }
  ): Promise<HighValueVerificationItem[]> {
    const settings = await this.getSettings(userId);
    const limit = options?.limit ?? settings.maxPromptsPerWeek;

    // Calculate 90 days ago (quarterly verification)
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    // Get high-value items (above threshold) in active states
    const highValueItems = await this.db.query.items.findMany({
      where: and(
        eq(items.userId, userId),
        inArray(items.state, ['ACTIVE', 'STORED', 'PACKED'])
      ),
      with: {
        currentLocation: true,
        currentArea: true,
        currentContainer: true,
      },
      orderBy: [desc(items.value)],
    });

    // Filter by value threshold and verification date
    const needsVerification = highValueItems
      .filter((item) => {
        const value = parseFloat(item.value?.toString() || '0');
        if (value < settings.threshold) return false;

        // Check if verification is overdue (90 days)
        const lastVerified = item.lastVerifiedAt || item.createdAt;
        return new Date(lastVerified) < ninetyDaysAgo;
      })
      .slice(0, limit);

    return needsVerification.map((item) => {
      const lastVerified = item.lastVerifiedAt || item.createdAt;
      const daysSinceVerified = Math.floor(
        (Date.now() - new Date(lastVerified).getTime()) / (1000 * 60 * 60 * 24)
      );

      return {
        item: {
          id: item.id,
          name: item.name,
          value: item.value?.toString() || null,
          images: item.images as string[] | null,
          category: item.category,
          currentLocation: item.currentLocation
            ? { id: item.currentLocation.id, name: item.currentLocation.name }
            : null,
          currentArea: item.currentArea
            ? { id: item.currentArea.id, name: item.currentArea.name }
            : null,
          currentContainer: item.currentContainer
            ? { id: item.currentContainer.id, name: item.currentContainer.name }
            : null,
          lastVerifiedAt: item.lastVerifiedAt,
        },
        daysSinceVerified,
        isOverdue: daysSinceVerified >= 90,
      };
    });
  }

  /**
   * Get count of high-value items flagged for verification
   */
  async getHighValueItemCount(userId: string): Promise<{
    total: number;
    needingVerification: number;
  }> {
    const settings = await this.getSettings(userId);
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const highValueItems = await this.db.query.items.findMany({
      where: and(
        eq(items.userId, userId),
        inArray(items.state, ['ACTIVE', 'STORED', 'PACKED'])
      ),
    });

    const aboveThreshold = highValueItems.filter((item) => {
      const value = parseFloat(item.value?.toString() || '0');
      return value >= settings.threshold;
    });

    const needingVerification = aboveThreshold.filter((item) => {
      const lastVerified = item.lastVerifiedAt || item.createdAt;
      return new Date(lastVerified) < ninetyDaysAgo;
    });

    return {
      total: aboveThreshold.length,
      needingVerification: needingVerification.length,
    };
  }

  /**
   * Get count of prompts shown this week for fatigue prevention
   */
  async getPromptsShownThisWeek(userId: string): Promise<number> {
    // Calculate start of week (Sunday)
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    // Count verification events for high-value items this week
    const verificationEvents = await this.db
      .select()
      .from(itemHistory)
      .where(
        and(
          eq(itemHistory.actorId, userId),
          eq(itemHistory.eventType, 'verified'),
          gte(itemHistory.createdAt, startOfWeek)
        )
      );

    // Filter to only count high-value items
    const settings = await this.getSettings(userId);
    const itemIds = verificationEvents.map((e) => e.itemId);

    if (itemIds.length === 0) return 0;

    const verifiedItems = await this.db.query.items.findMany({
      where: inArray(items.id, itemIds),
    });

    return verifiedItems.filter((item) => {
      const value = parseFloat(item.value?.toString() || '0');
      return value >= settings.threshold;
    }).length;
  }

  /**
   * Check if user can see more prompts this week
   */
  async canShowMorePrompts(userId: string): Promise<boolean> {
    const settings = await this.getSettings(userId);
    const promptsShown = await this.getPromptsShownThisWeek(userId);
    return promptsShown < settings.maxPromptsPerWeek;
  }

  /**
   * Record a verification action for a high-value item
   * This delegates to DataCurrencyService for the actual recording
   */
  async recordVerification(params: {
    itemId: string;
    actorId: string;
    status: 'confirmed' | 'moved' | 'not_found';
    newLocationId?: string;
    newAreaId?: string;
    notes?: string;
  }): Promise<typeof items.$inferSelect> {
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, params.itemId),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    const now = new Date();

    // Calculate next verification due date (90 days for high-value items)
    const verificationDueAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    // Handle different verification statuses
    const updateData: Partial<typeof items.$inferInsert> = {
      lastVerifiedAt: now,
      verificationDueAt,
      stalenessScore: 0,
      needsReview: false,
      updatedAt: now,
    };

    if (params.status === 'not_found') {
      updateData.state = 'UNKNOWN';
      updateData.needsReview = true;
    } else if (params.status === 'moved') {
      if (params.newLocationId) updateData.currentLocationId = params.newLocationId;
      if (params.newAreaId) updateData.currentAreaId = params.newAreaId;
    }

    // Update the item
    const [updated] = await this.db
      .update(items)
      .set(updateData)
      .where(eq(items.id, params.itemId))
      .returning();

    // Record history event
    await this.db.insert(itemHistory).values({
      itemId: params.itemId,
      actorId: params.actorId,
      eventType: 'verified',
      metadata: {
        verificationStatus: params.status,
        isHighValueVerification: true,
      },
      notes: params.notes,
    });

    return updated;
  }
}
