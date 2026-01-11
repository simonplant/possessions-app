import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { logWarning } from '@/lib/error-logger';

/**
 * A pair of potentially duplicate items with confidence scoring
 */
export interface DuplicatePair {
  item1: DuplicateItemInfo;
  item2: DuplicateItemInfo;
  confidence: number; // 0-100, higher = more confident they're duplicates
  reasons: DuplicateReason[];
}

/**
 * Simplified item info for duplicate comparison
 */
export interface DuplicateItemInfo {
  id: string;
  name: string;
  category: string | null;
  images: string[];
  value: string | null;
  state: string | null;
  currentBuildingId: string | null;
  currentLocationId: string | null;
  createdAt: Date;
}

/**
 * Reason for flagging as potential duplicate
 */
export interface DuplicateReason {
  type: 'name_similarity' | 'photo_similarity' | 'exact_name';
  description: string;
  score: number; // Contribution to confidence score
}

/**
 * Options for duplicate detection
 */
export interface DuplicateDetectionOptions {
  /**
   * Minimum confidence threshold (0-100) to include in results
   * Default: 70
   */
  minConfidence?: number;

  /**
   * Maximum number of pairs to return
   * Default: 100
   */
  limit?: number;

  /**
   * Whether to include photo similarity (placeholder for future)
   * Default: false
   */
  includePhotoSimilarity?: boolean;
}

/**
 * Result of duplicate detection
 */
export interface DuplicateDetectionResult {
  pairs: DuplicatePair[];
  totalPairs: number;
  scannedItems: number;
  detectionTimeMs: number;
}

/**
 * Duplicate Detection Service
 *
 * Detects potential duplicate items in a user's inventory by comparing:
 * - Name similarity using Levenshtein distance
 * - Exact name matches (case-insensitive)
 * - Photo similarity (placeholder for future implementation)
 *
 * Performance target: 5000+ items in under 30 seconds
 */
export class DuplicateDetectionService {
  constructor(private db: Database) {}

  /**
   * Detect potential duplicate items for a user
   *
   * @param userId - The user ID to scan for duplicates
   * @param options - Detection configuration options
   * @returns Pairs of potential duplicates sorted by confidence (highest first)
   */
  async detectDuplicates(
    userId: string,
    options: DuplicateDetectionOptions = {}
  ): Promise<DuplicateDetectionResult> {
    const startTime = performance.now();

    const minConfidence = options.minConfidence ?? 70;
    const limit = options.limit ?? 100;
    const includePhotoSimilarity = options.includePhotoSimilarity ?? false;

    // Validate input
    if (!userId || typeof userId !== 'string') {
      throw new Error('Invalid userId: userId is required');
    }

    // Get all user items (excluding terminal states)
    const userItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        images: items.images,
        value: items.value,
        state: items.state,
        currentBuildingId: items.currentBuildingId,
        currentLocationId: items.currentLocationId,
        createdAt: items.createdAt,
      })
      .from(items)
      .where(eq(items.userId, userId));

    // Filter out terminal states (SOLD, DONATED, DISPOSED)
    const terminalStates = new Set(['SOLD', 'DONATED', 'DISPOSED']);
    const activeItems = userItems.filter(
      (item) => !terminalStates.has(item.state ?? '')
    );

    const pairs: DuplicatePair[] = [];
    const processedPairs = new Set<string>();

    // Compare all pairs - O(n^2) but necessary for thorough detection
    // Optimized to skip already-processed pairs
    for (let i = 0; i < activeItems.length; i++) {
      for (let j = i + 1; j < activeItems.length; j++) {
        const item1 = activeItems[i];
        const item2 = activeItems[j];

        // Generate unique pair key to prevent duplicates
        const pairKey = [item1.id, item2.id].sort().join('-');
        if (processedPairs.has(pairKey)) continue;
        processedPairs.add(pairKey);

        // Calculate confidence score and reasons
        const { confidence, reasons } = this.calculateDuplicateConfidence(
          item1,
          item2,
          includePhotoSimilarity
        );

        // Only include if above threshold
        if (confidence >= minConfidence) {
          pairs.push({
            item1: this.toItemInfo(item1),
            item2: this.toItemInfo(item2),
            confidence,
            reasons,
          });
        }
      }
    }

    // Sort by confidence (highest first)
    pairs.sort((a, b) => b.confidence - a.confidence);

    // Apply limit
    const limitedPairs = pairs.slice(0, limit);

    const endTime = performance.now();
    const detectionTimeMs = Math.round(endTime - startTime);

    // Log warning if detection takes too long
    if (detectionTimeMs > 30000) {
      logWarning('Duplicate detection exceeded target time', {
        componentName: 'DuplicateDetectionService',
        metadata: {
          userId,
          itemCount: activeItems.length,
          detectionTimeMs,
        },
      });
    }

    return {
      pairs: limitedPairs,
      totalPairs: pairs.length,
      scannedItems: activeItems.length,
      detectionTimeMs,
    };
  }

  /**
   * Calculate confidence score for a potential duplicate pair
   *
   * Scoring breakdown:
   * - Exact name match (case-insensitive): 90-100
   * - Very high name similarity (>90%): 80-89
   * - High name similarity (>75%): 70-79
   * - Medium name similarity (>60%): 50-69
   * - Photo similarity bonus (future): +10-20
   * - Same category bonus: +5
   * - Same location penalty: -10 (different items at same spot)
   */
  private calculateDuplicateConfidence(
    item1: {
      name: string;
      category: string | null;
      images: unknown;
      currentLocationId: string | null;
    },
    item2: {
      name: string;
      category: string | null;
      images: unknown;
      currentLocationId: string | null;
    },
    includePhotoSimilarity: boolean
  ): { confidence: number; reasons: DuplicateReason[] } {
    const reasons: DuplicateReason[] = [];
    let baseScore = 0;

    const name1 = item1.name.toLowerCase().trim();
    const name2 = item2.name.toLowerCase().trim();

    // Check for exact name match
    if (name1 === name2) {
      baseScore = 95;
      reasons.push({
        type: 'exact_name',
        description: `Exact name match: "${item1.name}"`,
        score: 95,
      });
    } else {
      // Calculate name similarity
      const similarity = this.calculateNameSimilarity(name1, name2);

      if (similarity > 0.9) {
        baseScore = 80 + Math.round((similarity - 0.9) * 100);
        reasons.push({
          type: 'name_similarity',
          description: `Very high name similarity (${Math.round(similarity * 100)}%): "${item1.name}" vs "${item2.name}"`,
          score: baseScore,
        });
      } else if (similarity > 0.75) {
        baseScore = 70 + Math.round((similarity - 0.75) * 66);
        reasons.push({
          type: 'name_similarity',
          description: `High name similarity (${Math.round(similarity * 100)}%): "${item1.name}" vs "${item2.name}"`,
          score: baseScore,
        });
      } else if (similarity > 0.6) {
        baseScore = 50 + Math.round((similarity - 0.6) * 133);
        reasons.push({
          type: 'name_similarity',
          description: `Medium name similarity (${Math.round(similarity * 100)}%): "${item1.name}" vs "${item2.name}"`,
          score: baseScore,
        });
      }
    }

    // Photo similarity placeholder (future implementation)
    if (includePhotoSimilarity) {
      const photoScore = this.calculatePhotoSimilarity(
        item1.images as string[] | null,
        item2.images as string[] | null
      );
      if (photoScore > 0) {
        reasons.push({
          type: 'photo_similarity',
          description: 'Photo similarity detected (placeholder)',
          score: photoScore,
        });
        baseScore = Math.min(100, baseScore + photoScore);
      }
    }

    // Category bonus: same category makes duplicates more likely
    if (
      item1.category &&
      item2.category &&
      item1.category.toLowerCase() === item2.category.toLowerCase()
    ) {
      baseScore = Math.min(100, baseScore + 5);
    }

    // Location penalty: items at the exact same location are less likely to be duplicates
    // (user would notice if two identical items are next to each other)
    if (
      item1.currentLocationId &&
      item2.currentLocationId &&
      item1.currentLocationId === item2.currentLocationId
    ) {
      baseScore = Math.max(0, baseScore - 10);
    }

    return {
      confidence: Math.max(0, Math.min(100, Math.round(baseScore))),
      reasons,
    };
  }

  /**
   * Calculate name similarity using Levenshtein distance
   * Returns value 0-1 where 1 is identical
   */
  private calculateNameSimilarity(str1: string, str2: string): number {
    if (str1 === str2) return 1;

    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1;

    // Check for substring containment (e.g., "TV" contained in "Samsung TV")
    if (longer.includes(shorter) && shorter.length >= 3) {
      // Bonus for containment, scaled by length ratio
      return 0.7 + (shorter.length / longer.length) * 0.3;
    }

    // Check word overlap
    const words1 = new Set(str1.split(/\s+/).filter((w) => w.length > 1));
    const words2 = new Set(str2.split(/\s+/).filter((w) => w.length > 1));
    const intersection = new Set([...words1].filter((w) => words2.has(w)));

    if (intersection.size > 0 && (words1.size > 0 || words2.size > 0)) {
      const unionSize = new Set([...words1, ...words2]).size;
      const jaccardSimilarity = intersection.size / unionSize;

      // If significant word overlap, boost similarity
      if (jaccardSimilarity > 0.5) {
        return 0.6 + jaccardSimilarity * 0.4;
      }
    }

    // Levenshtein distance-based similarity
    const editDistance = this.levenshteinDistance(str1, str2);
    return (longer.length - editDistance) / longer.length;
  }

  /**
   * Calculate Levenshtein edit distance between two strings
   */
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
   * Calculate photo similarity (placeholder for future implementation)
   *
   * In the future, this could use:
   * - Perceptual hashing (pHash)
   * - CLIP embeddings
   * - Image fingerprinting
   *
   * For now, returns 0 (no contribution)
   */
  private calculatePhotoSimilarity(
    images1: string[] | null,
    images2: string[] | null
  ): number {
    // Placeholder: Photo similarity comparison planned for future
    // This method signature exists to support the includePhotoSimilarity option
    // and will be implemented when we add image comparison capabilities

    // For now, check if both items have photos (minimal signal)
    const hasPhotos1 = images1 && images1.length > 0;
    const hasPhotos2 = images2 && images2.length > 0;

    // If both have photos, give minimal bonus (actual comparison TBD)
    if (hasPhotos1 && hasPhotos2) {
      return 0; // Future: return actual similarity score
    }

    return 0;
  }

  /**
   * Convert database item to DuplicateItemInfo
   */
  private toItemInfo(item: {
    id: string;
    name: string;
    category: string | null;
    images: unknown;
    value: string | null;
    state: string | null;
    currentBuildingId: string | null;
    currentLocationId: string | null;
    createdAt: Date;
  }): DuplicateItemInfo {
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      images: (item.images as string[]) ?? [],
      value: item.value?.toString() ?? null,
      state: item.state,
      currentBuildingId: item.currentBuildingId,
      currentLocationId: item.currentLocationId,
      createdAt: item.createdAt,
    };
  }

  /**
   * Get the count of potential duplicate pairs for a user
   * Useful for showing in UI without fetching full details
   */
  async getDuplicateCount(
    userId: string,
    options?: { minConfidence?: number }
  ): Promise<number> {
    const result = await this.detectDuplicates(userId, {
      minConfidence: options?.minConfidence ?? 70,
      limit: 10000, // High limit to count all
    });
    return result.totalPairs;
  }
}
