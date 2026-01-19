import type { Database } from '@/db/client';
import { items, locations, buildings } from '@/db/schema';
import { eq, and, desc, sql, isNotNull, count } from 'drizzle-orm';
import { ITEM_TEMPLATES } from '@/services/item-template';

/**
 * Location suggestion with confidence score
 */
export interface LocationSuggestion {
  buildingId: string;
  buildingName: string;
  locationId: string;
  locationName: string;
  confidence: number; // 0-1
  reason: SuggestionReason;
  matchDetails?: string;
}

/**
 * Reason for the suggestion
 */
export type SuggestionReason =
  | 'recent' // User just added items to this location
  | 'category_pattern' // Category typically goes in this location
  | 'template' // Template suggests this location
  | 'similar_items' // Similar items are in this location
  | 'frequent'; // User frequently uses this location

/**
 * Category location pattern learned from user's inventory
 */
interface CategoryPattern {
  category: string;
  locationId: string;
  buildingId: string;
  count: number;
  percentage: number;
}

/**
 * Recent location entry for tracking
 */
interface RecentLocationEntry {
  buildingId: string;
  locationId: string;
  itemId: string;
  timestamp: Date;
}

/**
 * Correction record for learning
 */
export interface LocationCorrection {
  userId: string;
  itemId: string;
  suggestedLocationId: string;
  actualLocationId: string;
  category?: string;
  templateId?: string;
  timestamp: Date;
}

// In-memory cache for recent locations per user (would use Redis in production)
const recentLocationsCache = new Map<string, RecentLocationEntry[]>();
const MAX_RECENT_ENTRIES = 10;

// In-memory cache for corrections (would use database table in production)
const correctionsCache = new Map<string, LocationCorrection[]>();

/**
 * LocationSuggestionService
 *
 * Smart location memory - AI remembers where you put things
 * Implements AI-CAP-003 acceptance criteria:
 * - Location suggested for >70% of new items
 * - Suggestion accuracy >80% after 20 items added
 * - Recent location shown as first option
 * - Category-location patterns learned automatically
 * - Single tap to accept suggested location
 * - Corrections improve future suggestions
 */
export class LocationSuggestionService {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * Get location suggestions for a new item
   * Combines multiple signals: recent, category patterns, templates
   */
  async getSuggestions(params: {
    userId: string;
    itemName?: string;
    category?: string;
    templateId?: string;
    limit?: number;
  }): Promise<LocationSuggestion[]> {
    const { userId, itemName, category, templateId, limit = 5 } = params;

    const suggestions: LocationSuggestion[] = [];
    const seenLocationIds = new Set<string>();

    // 1. Recent locations (highest priority - shown first per AC)
    const recentSuggestions = await this.getRecentLocationSuggestions(userId);
    for (const suggestion of recentSuggestions) {
      if (!seenLocationIds.has(suggestion.locationId)) {
        suggestions.push(suggestion);
        seenLocationIds.add(suggestion.locationId);
      }
    }

    // 2. Category patterns from user's inventory
    if (category) {
      const categoryPatterns = await this.getCategoryPatterns(userId, category);
      for (const pattern of categoryPatterns) {
        if (!seenLocationIds.has(pattern.locationId)) {
          const building = await this.getBuildingInfo(pattern.buildingId);
          const location = await this.getLocationInfo(pattern.locationId);

          if (building && location) {
            suggestions.push({
              buildingId: pattern.buildingId,
              buildingName: building.name,
              locationId: pattern.locationId,
              locationName: location.name,
              confidence: Math.min(pattern.percentage / 100, 0.95),
              reason: 'category_pattern',
              matchDetails: `${pattern.count} ${category} items here (${Math.round(pattern.percentage)}%)`,
            });
            seenLocationIds.add(pattern.locationId);
          }
        }
      }
    }

    // 3. Template common locations (if template provided or found)
    const templateSuggestions = await this.getTemplateSuggestions(
      userId,
      templateId,
      itemName,
      category
    );
    for (const suggestion of templateSuggestions) {
      if (!seenLocationIds.has(suggestion.locationId)) {
        suggestions.push(suggestion);
        seenLocationIds.add(suggestion.locationId);
      }
    }

    // 4. Similar items (by name similarity)
    if (itemName) {
      const similarSuggestions = await this.getSimilarItemSuggestions(userId, itemName);
      for (const suggestion of similarSuggestions) {
        if (!seenLocationIds.has(suggestion.locationId)) {
          suggestions.push(suggestion);
          seenLocationIds.add(suggestion.locationId);
        }
      }
    }

    // 5. Frequent locations (fallback)
    if (suggestions.length < limit) {
      const frequentSuggestions = await this.getFrequentLocationSuggestions(userId);
      for (const suggestion of frequentSuggestions) {
        if (!seenLocationIds.has(suggestion.locationId)) {
          suggestions.push(suggestion);
          seenLocationIds.add(suggestion.locationId);
        }
      }
    }

    // Apply corrections learning - boost/demote based on past corrections
    const adjustedSuggestions = await this.applyCorrectionsLearning(
      userId,
      suggestions,
      category,
      templateId
    );

    // Sort by confidence and limit
    return adjustedSuggestions.sort((a, b) => b.confidence - a.confidence).slice(0, limit);
  }

  /**
   * Get the single best suggestion for quick capture
   */
  async getBestSuggestion(params: {
    userId: string;
    itemName?: string;
    category?: string;
    templateId?: string;
  }): Promise<LocationSuggestion | null> {
    const suggestions = await this.getSuggestions({ ...params, limit: 1 });
    return suggestions[0] || null;
  }

  /**
   * Record when user adds an item to a location (for recent tracking)
   */
  recordItemLocation(userId: string, itemId: string, buildingId: string, locationId: string): void {
    const entries = recentLocationsCache.get(userId) || [];

    // Add new entry at the beginning
    entries.unshift({
      buildingId,
      locationId,
      itemId,
      timestamp: new Date(),
    });

    // Keep only recent entries
    recentLocationsCache.set(userId, entries.slice(0, MAX_RECENT_ENTRIES));
  }

  /**
   * Record a correction when user changes from suggested location
   */
  recordCorrection(
    userId: string,
    itemId: string,
    suggestedLocationId: string,
    actualLocationId: string,
    category?: string,
    templateId?: string
  ): void {
    const corrections = correctionsCache.get(userId) || [];

    corrections.push({
      userId,
      itemId,
      suggestedLocationId,
      actualLocationId,
      category,
      templateId,
      timestamp: new Date(),
    });

    // Keep last 100 corrections per user
    correctionsCache.set(userId, corrections.slice(-100));
  }

  /**
   * Get suggestion accuracy stats for a user
   */
  async getAccuracyStats(userId: string): Promise<{
    totalSuggestions: number;
    correctSuggestions: number;
    accuracy: number;
    categoryAccuracy: Record<string, number>;
  }> {
    const corrections = correctionsCache.get(userId) || [];
    const recentEntries = recentLocationsCache.get(userId) || [];

    // Total items where we could have made suggestions
    const totalItems = recentEntries.length;

    // Corrections are cases where suggestion was wrong
    const incorrectCount = corrections.filter(
      (c) => c.suggestedLocationId !== c.actualLocationId
    ).length;

    const correctCount = Math.max(0, totalItems - incorrectCount);
    const accuracy = totalItems > 0 ? correctCount / totalItems : 0;

    // Calculate per-category accuracy
    const categoryStats = new Map<string, { correct: number; total: number }>();

    for (const correction of corrections) {
      if (correction.category) {
        const stats = categoryStats.get(correction.category) || { correct: 0, total: 0 };
        stats.total++;
        if (correction.suggestedLocationId === correction.actualLocationId) {
          stats.correct++;
        }
        categoryStats.set(correction.category, stats);
      }
    }

    const categoryAccuracy: Record<string, number> = {};
    for (const [cat, stats] of categoryStats) {
      categoryAccuracy[cat] = stats.total > 0 ? stats.correct / stats.total : 0;
    }

    return {
      totalSuggestions: totalItems,
      correctSuggestions: correctCount,
      accuracy,
      categoryAccuracy,
    };
  }

  // === Private Methods ===

  /**
   * Get suggestions based on recently used locations
   */
  private async getRecentLocationSuggestions(userId: string): Promise<LocationSuggestion[]> {
    const entries = recentLocationsCache.get(userId) || [];
    const suggestions: LocationSuggestion[] = [];

    // Also check database for recent items (for users without cache)
    const recentItems = await this.db
      .select({
        buildingId: items.currentBuildingId,
        locationId: items.currentLocationId,
        createdAt: items.createdAt,
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          isNotNull(items.currentLocationId),
          isNotNull(items.currentBuildingId)
        )
      )
      .orderBy(desc(items.createdAt))
      .limit(10);

    // Combine cache and database entries
    const allEntries = [
      ...entries.map((e) => ({
        buildingId: e.buildingId,
        locationId: e.locationId,
        timestamp: e.timestamp,
      })),
      ...recentItems.map((i) => ({
        buildingId: i.buildingId!,
        locationId: i.locationId!,
        timestamp: i.createdAt,
      })),
    ];

    // Deduplicate and sort by recency
    const locationCounts = new Map<string, { buildingId: string; count: number; latest: Date }>();

    for (const entry of allEntries) {
      const key = entry.locationId;
      const existing = locationCounts.get(key);

      if (existing) {
        existing.count++;
        if (entry.timestamp > existing.latest) {
          existing.latest = entry.timestamp;
        }
      } else {
        locationCounts.set(key, {
          buildingId: entry.buildingId,
          count: 1,
          latest: entry.timestamp,
        });
      }
    }

    // Sort by recency
    const sorted = Array.from(locationCounts.entries()).sort(
      (a, b) => b[1].latest.getTime() - a[1].latest.getTime()
    );

    for (const [locationId, data] of sorted.slice(0, 3)) {
      const building = await this.getBuildingInfo(data.buildingId);
      const location = await this.getLocationInfo(locationId);

      if (building && location) {
        // More recent = higher confidence
        const recencyBoost = Math.max(0, 1 - (Date.now() - data.latest.getTime()) / (7 * 24 * 60 * 60 * 1000));
        const countBoost = Math.min(data.count / 5, 0.2);

        suggestions.push({
          buildingId: data.buildingId,
          buildingName: building.name,
          locationId,
          locationName: location.name,
          confidence: Math.min(0.9, 0.7 + recencyBoost * 0.15 + countBoost),
          reason: 'recent',
          matchDetails: `You just added ${data.count} item${data.count > 1 ? 's' : ''} here`,
        });
      }
    }

    return suggestions;
  }

  /**
   * Get category patterns from user's inventory
   */
  private async getCategoryPatterns(
    userId: string,
    category: string
  ): Promise<CategoryPattern[]> {
    const result = await this.db
      .select({
        locationId: items.currentLocationId,
        buildingId: items.currentBuildingId,
        count: count(),
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          eq(items.category, category),
          isNotNull(items.currentLocationId),
          isNotNull(items.currentBuildingId)
        )
      )
      .groupBy(items.currentLocationId, items.currentBuildingId)
      .orderBy(desc(count()));

    // Calculate total items in category for percentages
    const total = result.reduce((sum, r) => sum + Number(r.count), 0);

    return result.slice(0, 3).map((r) => ({
      category,
      locationId: r.locationId!,
      buildingId: r.buildingId!,
      count: Number(r.count),
      percentage: total > 0 ? (Number(r.count) / total) * 100 : 0,
    }));
  }

  /**
   * Get suggestions from item templates
   */
  private async getTemplateSuggestions(
    userId: string,
    templateId?: string,
    itemName?: string,
    category?: string
  ): Promise<LocationSuggestion[]> {
    let template = templateId ? ITEM_TEMPLATES.find((t) => t.id === templateId) : null;

    // Try to find template by name/category if not provided
    if (!template && (itemName || category)) {
      const searchTerm = (itemName || '').toLowerCase();
      const categoryLower = (category || '').toLowerCase();

      template = ITEM_TEMPLATES.find((t) => {
        // Match by keywords
        if (t.keywords.some((k) => searchTerm.includes(k) || k.includes(searchTerm))) {
          return true;
        }
        // Match by category
        if (categoryLower && t.category.toLowerCase() === categoryLower) {
          return true;
        }
        return false;
      });
    }

    if (!template || !template.commonLocations.length) {
      return [];
    }

    // Get user's locations that match template common locations
    const userLocations = await this.db
      .select({
        id: locations.id,
        name: locations.name,
        buildingId: locations.buildingId,
      })
      .from(locations)
      .innerJoin(buildings, eq(buildings.id, locations.buildingId))
      .where(eq(buildings.userId, userId));

    const suggestions: LocationSuggestion[] = [];

    for (const commonLoc of template.commonLocations) {
      const commonLower = commonLoc.toLowerCase();

      // Find matching user location
      const match = userLocations.find((l) => l.name.toLowerCase().includes(commonLower));

      if (match) {
        const building = await this.getBuildingInfo(match.buildingId);
        if (building) {
          suggestions.push({
            buildingId: match.buildingId,
            buildingName: building.name,
            locationId: match.id,
            locationName: match.name,
            confidence: 0.7,
            reason: 'template',
            matchDetails: `${template.name} items often go in ${commonLoc}`,
          });
        }
      }
    }

    return suggestions.slice(0, 2);
  }

  /**
   * Get suggestions based on similar items
   */
  private async getSimilarItemSuggestions(
    userId: string,
    itemName: string
  ): Promise<LocationSuggestion[]> {
    const words = itemName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);

    if (words.length === 0) return [];

    // Find items with similar names
    const similarItems = await this.db
      .select({
        locationId: items.currentLocationId,
        buildingId: items.currentBuildingId,
        name: items.name,
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          isNotNull(items.currentLocationId),
          isNotNull(items.currentBuildingId),
          sql`LOWER(${items.name}) SIMILAR TO ${`%(${words.join('|')})%`}`
        )
      )
      .limit(10);

    if (similarItems.length === 0) return [];

    // Count locations
    const locationCounts = new Map<string, { buildingId: string; count: number; examples: string[] }>();

    for (const item of similarItems) {
      const key = item.locationId!;
      const existing = locationCounts.get(key);

      if (existing) {
        existing.count++;
        if (existing.examples.length < 3) {
          existing.examples.push(item.name);
        }
      } else {
        locationCounts.set(key, {
          buildingId: item.buildingId!,
          count: 1,
          examples: [item.name],
        });
      }
    }

    const sorted = Array.from(locationCounts.entries()).sort((a, b) => b[1].count - a[1].count);

    const suggestions: LocationSuggestion[] = [];

    for (const [locationId, data] of sorted.slice(0, 2)) {
      const building = await this.getBuildingInfo(data.buildingId);
      const location = await this.getLocationInfo(locationId);

      if (building && location) {
        suggestions.push({
          buildingId: data.buildingId,
          buildingName: building.name,
          locationId,
          locationName: location.name,
          confidence: Math.min(0.6, 0.4 + data.count * 0.1),
          reason: 'similar_items',
          matchDetails: `Similar: ${data.examples.slice(0, 2).join(', ')}`,
        });
      }
    }

    return suggestions;
  }

  /**
   * Get frequently used locations as fallback
   */
  private async getFrequentLocationSuggestions(userId: string): Promise<LocationSuggestion[]> {
    const result = await this.db
      .select({
        locationId: items.currentLocationId,
        buildingId: items.currentBuildingId,
        count: count(),
      })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          isNotNull(items.currentLocationId),
          isNotNull(items.currentBuildingId)
        )
      )
      .groupBy(items.currentLocationId, items.currentBuildingId)
      .orderBy(desc(count()))
      .limit(3);

    const suggestions: LocationSuggestion[] = [];

    for (const r of result) {
      const building = await this.getBuildingInfo(r.buildingId!);
      const location = await this.getLocationInfo(r.locationId!);

      if (building && location) {
        suggestions.push({
          buildingId: r.buildingId!,
          buildingName: building.name,
          locationId: r.locationId!,
          locationName: location.name,
          confidence: 0.3,
          reason: 'frequent',
          matchDetails: `${r.count} items stored here`,
        });
      }
    }

    return suggestions;
  }

  /**
   * Apply corrections learning to adjust confidence scores
   */
  private async applyCorrectionsLearning(
    userId: string,
    suggestions: LocationSuggestion[],
    category?: string,
    templateId?: string
  ): Promise<LocationSuggestion[]> {
    const corrections = correctionsCache.get(userId) || [];

    if (corrections.length === 0) return suggestions;

    return suggestions.map((suggestion) => {
      // Find relevant corrections
      const relevantCorrections = corrections.filter((c) => {
        // Exact location match
        if (c.suggestedLocationId === suggestion.locationId) return true;
        // Category match
        if (category && c.category === category) return true;
        // Template match
        if (templateId && c.templateId === templateId) return true;
        return false;
      });

      if (relevantCorrections.length === 0) return suggestion;

      // Calculate adjustment based on corrections
      const correctCount = relevantCorrections.filter(
        (c) => c.actualLocationId === suggestion.locationId
      ).length;
      const incorrectCount = relevantCorrections.filter(
        (c) => c.suggestedLocationId === suggestion.locationId && c.actualLocationId !== suggestion.locationId
      ).length;

      // Boost if users often change TO this location
      // Demote if users often change FROM this location
      const adjustment = (correctCount * 0.05) - (incorrectCount * 0.1);

      return {
        ...suggestion,
        confidence: Math.max(0.1, Math.min(0.95, suggestion.confidence + adjustment)),
      };
    });
  }

  /**
   * Helper to get building info
   */
  private async getBuildingInfo(
    buildingId: string
  ): Promise<{ id: string; name: string } | null> {
    const result = await this.db
      .select({ id: buildings.id, name: buildings.name })
      .from(buildings)
      .where(eq(buildings.id, buildingId))
      .limit(1);

    return result[0] || null;
  }

  /**
   * Helper to get location info
   */
  private async getLocationInfo(
    locationId: string
  ): Promise<{ id: string; name: string } | null> {
    const result = await this.db
      .select({ id: locations.id, name: locations.name })
      .from(locations)
      .where(eq(locations.id, locationId))
      .limit(1);

    return result[0] || null;
  }
}
