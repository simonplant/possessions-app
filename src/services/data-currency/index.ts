import { Database } from '@/db/client';
import { items, itemHistory } from '@/db/schema';
import { eq, and, desc, inArray, max } from 'drizzle-orm';
import { HistoryService } from '@/services/history';

/**
 * Data Currency Service
 * Handles data quality, verification, and staleness tracking
 * Core principle: "AI Does the Hard Work" - AI maintains data quality
 */
export class DataCurrencyService {
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.historyService = new HistoryService(db);
  }

  /**
   * Batch load most recent activity dates for multiple items
   * Optimized to avoid N+1 queries
   */
  private async batchGetLastActivityDates(itemIds: string[]): Promise<Map<string, Date | null>> {
    if (itemIds.length === 0) return new Map();

    // Get most recent history event for each item in a single query
    const historyEvents = await this.db
      .select({
        itemId: itemHistory.itemId,
        maxCreatedAt: max(itemHistory.createdAt),
      })
      .from(itemHistory)
      .where(inArray(itemHistory.itemId, itemIds))
      .groupBy(itemHistory.itemId);

    const resultMap = new Map<string, Date | null>();

    // Initialize all items with null
    for (const id of itemIds) {
      resultMap.set(id, null);
    }

    // Set actual dates from query results
    for (const event of historyEvents) {
      if (event.maxCreatedAt) {
        resultMap.set(event.itemId, event.maxCreatedAt);
      }
    }

    return resultMap;
  }

  /**
   * Calculate staleness score for an item using pre-loaded data
   * This is an optimized version that avoids database queries
   */
  private calculateStalenessScoreFromData(
    item: typeof items.$inferSelect,
    lastActivityDate: Date | null
  ): number {
    let score = 0;

    // Factor 1: Days since last verification (0-40 points)
    const lastVerified = item.lastVerifiedAt || item.createdAt;
    const daysSinceVerification = Math.floor(
      (Date.now() - new Date(lastVerified).getTime()) / (1000 * 60 * 60 * 24)
    );
    score += Math.min(40, Math.floor(daysSinceVerification / 4.5));

    // Factor 2: Item value - high value items need more frequent verification (0-20 points)
    const value = parseFloat(item.value?.toString() || '0');
    if (value > 1000) score += 20;
    else if (value > 500) score += 15;
    else if (value > 100) score += 10;
    else if (value > 50) score += 5;

    // Factor 3: Item state (0-25 points)
    switch (item.state) {
      case 'UNKNOWN':
        score += 25;
        break;
      case 'STORED':
        score += 15;
        break;
      case 'LOANED':
        score += 20;
        break;
      case 'IN_TRANSIT':
        score += 10;
        break;
      default:
        score += 0;
    }

    // Factor 4: Recent activity reduces staleness (0-15 points reduction)
    if (lastActivityDate) {
      const daysSinceActivity = Math.floor(
        (Date.now() - lastActivityDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysSinceActivity < 7) score -= 15;
      else if (daysSinceActivity < 30) score -= 10;
      else if (daysSinceActivity < 90) score -= 5;
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Calculate staleness score for an item (0-100, higher = more stale)
   * Factors:
   * - Days since last verification
   * - Item value (higher value = faster staleness)
   * - Item state (UNKNOWN items are most stale)
   * - Activity frequency (items with recent history are fresher)
   */
  async calculateStalenessScore(itemId: string): Promise<number> {
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, itemId),
    });

    if (!item) return 100;

    let score = 0;

    // Factor 1: Days since last verification (0-40 points)
    const lastVerified = item.lastVerifiedAt || item.createdAt;
    const daysSinceVerification = Math.floor(
      (Date.now() - new Date(lastVerified).getTime()) / (1000 * 60 * 60 * 24)
    );
    // Items older than 180 days get max points
    score += Math.min(40, Math.floor(daysSinceVerification / 4.5));

    // Factor 2: Item value - high value items need more frequent verification (0-20 points)
    const value = parseFloat(item.value?.toString() || '0');
    if (value > 1000) score += 20;
    else if (value > 500) score += 15;
    else if (value > 100) score += 10;
    else if (value > 50) score += 5;

    // Factor 3: Item state (0-25 points)
    switch (item.state) {
      case 'UNKNOWN':
        score += 25;
        break;
      case 'STORED':
        score += 15; // Stored items need periodic checks
        break;
      case 'LOANED':
        score += 20; // Loaned items need tracking
        break;
      case 'IN_TRANSIT':
        score += 10;
        break;
      default:
        score += 0;
    }

    // Factor 4: Recent activity reduces staleness (0-15 points reduction)
    const recentHistory = await this.db.query.itemHistory.findMany({
      where: eq(itemHistory.itemId, itemId),
      orderBy: desc(itemHistory.createdAt),
      limit: 1,
    });

    if (recentHistory.length > 0) {
      const daysSinceActivity = Math.floor(
        (Date.now() - new Date(recentHistory[0].createdAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysSinceActivity < 7) score -= 15;
      else if (daysSinceActivity < 30) score -= 10;
      else if (daysSinceActivity < 90) score -= 5;
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Get items needing verification, sorted by priority
   * Returns items with highest staleness scores first
   */
  async getItemsNeedingVerification(
    userId: string,
    options?: {
      limit?: number;
      minStaleness?: number;
      buildingId?: string;
    }
  ): Promise<
    Array<{
      item: typeof items.$inferSelect;
      stalenessScore: number;
      daysSinceVerified: number;
      priority: 'high' | 'medium' | 'low';
    }>
  > {
    const limit = options?.limit || 20;
    const minStaleness = options?.minStaleness || 30;

    // Get all user items (optionally filtered by building)
    const whereConditions = [eq(items.userId, userId)];
    if (options?.buildingId) {
      whereConditions.push(eq(items.currentBuildingId, options.buildingId));
    }

    const userItems = await this.db.query.items.findMany({
      where: and(...whereConditions),
    });

    // Batch load last activity dates to avoid N+1 queries
    const itemIds = userItems.map((item) => item.id);
    const lastActivityDates = await this.batchGetLastActivityDates(itemIds);

    // Calculate staleness for each item using pre-loaded data
    const itemsWithStaleness = userItems.map((item) => {
      const lastActivityDate = lastActivityDates.get(item.id) || null;
      const stalenessScore = this.calculateStalenessScoreFromData(item, lastActivityDate);
      const lastVerified = item.lastVerifiedAt || item.createdAt;
      const daysSinceVerified = Math.floor(
        (Date.now() - new Date(lastVerified).getTime()) / (1000 * 60 * 60 * 24)
      );

      let priority: 'high' | 'medium' | 'low' = 'low';
      if (stalenessScore >= 70) priority = 'high';
      else if (stalenessScore >= 40) priority = 'medium';

      return {
        item,
        stalenessScore,
        daysSinceVerified,
        priority,
      };
    });

    // Filter and sort by staleness score
    return itemsWithStaleness
      .filter((i) => i.stalenessScore >= minStaleness)
      .sort((a, b) => b.stalenessScore - a.stalenessScore)
      .slice(0, limit);
  }

  /**
   * Record a verification event for an item
   * Updates staleness score and verification timestamp
   */
  async recordVerification(params: {
    itemId: string;
    actorId: string;
    status: 'confirmed' | 'moved' | 'not_found' | 'details_wrong';
    newLocationId?: string;
    newBuildingId?: string;
    evidencePhotoUrl?: string;
    notes?: string;
  }): Promise<typeof items.$inferSelect> {
    const item = await this.db.query.items.findFirst({
      where: eq(items.id, params.itemId),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    const now = new Date();

    // Calculate next verification due date based on item value and state
    const value = parseFloat(item.value?.toString() || '0');
    let verificationIntervalDays = 180; // Default: 6 months

    if (value > 1000) verificationIntervalDays = 90;
    else if (value > 500) verificationIntervalDays = 120;
    else if (item.state === 'STORED') verificationIntervalDays = 90;
    else if (item.state === 'LOANED') verificationIntervalDays = 30;

    const verificationDueAt = new Date(
      now.getTime() + verificationIntervalDays * 24 * 60 * 60 * 1000
    );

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
      if (params.newBuildingId) updateData.currentBuildingId = params.newBuildingId;
      if (params.newLocationId) updateData.currentLocationId = params.newLocationId;
    } else if (params.status === 'details_wrong') {
      updateData.needsReview = true;
    }

    // Update the item
    const [updated] = await this.db
      .update(items)
      .set(updateData)
      .where(eq(items.id, params.itemId))
      .returning();

    // Record history event
    await this.historyService.recordVerified({
      itemId: params.itemId,
      actorId: params.actorId,
      status: params.status,
      evidencePhotoUrl: params.evidencePhotoUrl,
      notes: params.notes,
    });

    return updated;
  }

  /**
   * Detect potential duplicate items by name similarity
   * Uses Levenshtein-like fuzzy matching
   */
  async detectDuplicates(
    userId: string,
    options?: { threshold?: number }
  ): Promise<
    Array<{
      items: Array<typeof items.$inferSelect>;
      similarity: number;
      reason: string;
    }>
  > {
    const threshold = options?.threshold || 0.8;

    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    const duplicateGroups: Array<{
      items: Array<typeof items.$inferSelect>;
      similarity: number;
      reason: string;
    }> = [];

    const processedPairs = new Set<string>();

    for (let i = 0; i < userItems.length; i++) {
      for (let j = i + 1; j < userItems.length; j++) {
        const pairKey = [userItems[i].id, userItems[j].id].sort().join('-');
        if (processedPairs.has(pairKey)) continue;
        processedPairs.add(pairKey);

        const similarity = this.calculateNameSimilarity(
          userItems[i].name.toLowerCase(),
          userItems[j].name.toLowerCase()
        );

        if (similarity >= threshold) {
          // Check if this item is already in a group
          const existingGroup = duplicateGroups.find(
            (g) =>
              g.items.some((item) => item.id === userItems[i].id) ||
              g.items.some((item) => item.id === userItems[j].id)
          );

          if (existingGroup) {
            if (!existingGroup.items.some((item) => item.id === userItems[i].id)) {
              existingGroup.items.push(userItems[i]);
            }
            if (!existingGroup.items.some((item) => item.id === userItems[j].id)) {
              existingGroup.items.push(userItems[j]);
            }
          } else {
            duplicateGroups.push({
              items: [userItems[i], userItems[j]],
              similarity,
              reason: `Similar names: "${userItems[i].name}" and "${userItems[j].name}"`,
            });
          }
        }
      }
    }

    return duplicateGroups.sort((a, b) => b.similarity - a.similarity);
  }

  /**
   * Calculate similarity between two strings (0-1)
   * Uses a simple character-based similarity metric
   */
  private calculateNameSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;

    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1;

    // Check for exact containment
    if (longer.includes(shorter)) {
      return shorter.length / longer.length + 0.2;
    }

    // Levenshtein distance-based similarity
    const editDistance = this.levenshteinDistance(str1, str2);
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1, // insertion
            matrix[i - 1][j] + 1 // deletion
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Get overall data quality score for a user (0-100, higher = better)
   */
  async getDataQualityScore(userId: string): Promise<{
    score: number;
    totalItems: number;
    verifiedRecently: number;
    staleItems: number;
    unknownItems: number;
    duplicateSuspects: number;
    breakdown: {
      verificationScore: number;
      completenessScore: number;
      accuracyScore: number;
    };
  }> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    if (userItems.length === 0) {
      return {
        score: 100,
        totalItems: 0,
        verifiedRecently: 0,
        staleItems: 0,
        unknownItems: 0,
        duplicateSuspects: 0,
        breakdown: {
          verificationScore: 100,
          completenessScore: 100,
          accuracyScore: 100,
        },
      };
    }

    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;

    let verifiedRecently = 0;
    let staleItems = 0;
    let unknownItems = 0;
    let itemsWithPhotos = 0;
    let itemsWithValue = 0;
    let itemsWithCategory = 0;

    for (const item of userItems) {
      const lastVerified = item.lastVerifiedAt || item.createdAt;
      const verifiedAt = new Date(lastVerified).getTime();

      if (verifiedAt > thirtyDaysAgo) verifiedRecently++;
      if (verifiedAt < ninetyDaysAgo) staleItems++;
      if (item.state === 'UNKNOWN') unknownItems++;
      if (item.images && (item.images as string[]).length > 0) itemsWithPhotos++;
      if (item.value) itemsWithValue++;
      if (item.category) itemsWithCategory++;
    }

    const duplicates = await this.detectDuplicates(userId);
    const duplicateSuspects = duplicates.reduce((sum, g) => sum + g.items.length, 0);

    // Calculate sub-scores
    const verificationScore = Math.round(
      ((userItems.length - staleItems) / userItems.length) * 100
    );
    const completenessScore = Math.round(
      ((itemsWithPhotos + itemsWithValue + itemsWithCategory) / (userItems.length * 3)) * 100
    );
    const accuracyScore = Math.round(
      ((userItems.length - unknownItems - duplicateSuspects / 2) / userItems.length) * 100
    );

    const overallScore = Math.round(
      verificationScore * 0.4 + completenessScore * 0.3 + accuracyScore * 0.3
    );

    return {
      score: Math.max(0, Math.min(100, overallScore)),
      totalItems: userItems.length,
      verifiedRecently,
      staleItems,
      unknownItems,
      duplicateSuspects,
      breakdown: {
        verificationScore,
        completenessScore,
        accuracyScore,
      },
    };
  }

  /**
   * Get data quality score for a specific location (CURRENCY-001)
   * Returns score 0-100 based on item freshness within the location
   */
  async getLocationDataQualityScore(
    userId: string,
    locationId: string
  ): Promise<{
    score: number;
    totalItems: number;
    verifiedRecently: number;
    staleItems: number;
    unknownItems: number;
  }> {
    const locationItems = await this.db.query.items.findMany({
      where: and(eq(items.userId, userId), eq(items.currentLocationId, locationId)),
    });

    if (locationItems.length === 0) {
      return {
        score: 100,
        totalItems: 0,
        verifiedRecently: 0,
        staleItems: 0,
        unknownItems: 0,
      };
    }

    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;

    let verifiedRecently = 0;
    let staleItems = 0;
    let unknownItems = 0;
    let totalWeightedScore = 0;
    let totalWeight = 0;

    for (const item of locationItems) {
      const lastVerified = item.lastVerifiedAt || item.createdAt;
      const verifiedAt = new Date(lastVerified).getTime();

      // Weight high-value items 2x (AC requirement)
      const value = parseFloat(item.value?.toString() || '0');
      const weight = value > 500 ? 2 : 1;

      if (verifiedAt > thirtyDaysAgo) verifiedRecently++;
      if (verifiedAt < ninetyDaysAgo) staleItems++;
      if (item.state === 'UNKNOWN') unknownItems++;

      // Calculate item freshness: 100 = verified today, -10 per month stale (AC requirement)
      const daysSinceVerification = Math.floor((now - verifiedAt) / (1000 * 60 * 60 * 24));
      const monthsStale = daysSinceVerification / 30;
      const itemScore = Math.max(0, Math.min(100, 100 - monthsStale * 10));

      totalWeightedScore += itemScore * weight;
      totalWeight += weight;
    }

    const score = totalWeight > 0 ? Math.round(totalWeightedScore / totalWeight) : 100;

    return {
      score: Math.max(0, Math.min(100, score)),
      totalItems: locationItems.length,
      verifiedRecently,
      staleItems,
      unknownItems,
    };
  }

  /**
   * Batch update staleness scores for all user items
   * Should be run periodically (e.g., daily cron job)
   * Optimized to use batch queries instead of N+1
   */
  async updateAllStalenessScores(userId: string): Promise<number> {
    const userItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    if (userItems.length === 0) return 0;

    // Batch load last activity dates to avoid N+1 queries
    const itemIds = userItems.map((item) => item.id);
    const lastActivityDates = await this.batchGetLastActivityDates(itemIds);

    // Update each item with calculated score
    // Using Promise.all for parallel updates
    await Promise.all(
      userItems.map(async (item) => {
        const lastActivityDate = lastActivityDates.get(item.id) || null;
        const score = this.calculateStalenessScoreFromData(item, lastActivityDate);
        const needsReview = score >= 70 || item.state === 'UNKNOWN';

        await this.db
          .update(items)
          .set({
            stalenessScore: score,
            needsReview,
          })
          .where(eq(items.id, item.id));
      })
    );

    return userItems.length;
  }
}
