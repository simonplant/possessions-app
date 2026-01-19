import { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, sql, desc } from 'drizzle-orm';
import Fuse from 'fuse.js';
import { logWarning } from '@/lib/error-logger';
import { getPerformanceMonitoringService } from '@/services/performance-monitoring';

/**
 * Synonym dictionary for common household items
 * Maps terms to their synonyms and alternative names
 */
const SYNONYM_DICTIONARY: Record<string, string[]> = {
  // Furniture
  couch: ['sofa', 'settee', 'loveseat', 'davenport'],
  sofa: ['couch', 'settee', 'loveseat', 'davenport'],
  wardrobe: ['closet', 'armoire', 'cupboard'],
  dresser: ['drawer', 'chest', 'bureau'],

  // Electronics
  tv: ['television', 'monitor', 'screen', 'flatscreen'],
  television: ['tv', 'monitor', 'screen', 'flatscreen'],
  laptop: ['notebook', 'computer', 'macbook', 'chromebook'],
  computer: ['pc', 'desktop', 'laptop', 'mac'],
  phone: ['mobile', 'cell', 'smartphone', 'iphone', 'android'],
  tablet: ['ipad', 'kindle', 'e-reader'],

  // Kitchen
  fridge: ['refrigerator', 'freezer', 'icebox'],
  refrigerator: ['fridge', 'freezer', 'icebox'],
  stove: ['oven', 'range', 'cooktop'],
  oven: ['stove', 'range', 'cooktop'],
  microwave: ['microwave oven'],

  // Miscellaneous
  lamp: ['light', 'lighting', 'lantern'],
  rug: ['carpet', 'mat', 'runner'],
  blanket: ['throw', 'comforter', 'quilt', 'duvet'],
  pillow: ['cushion'],
  bicycle: ['bike', 'cycle'],
  bike: ['bicycle', 'cycle'],
  vacuum: ['hoover', 'dyson', 'cleaner'],
  camera: ['cam', 'dslr', 'webcam'],

  // Containers
  box: ['carton', 'crate', 'container'],
  bag: ['sack', 'pouch', 'tote'],
  suitcase: ['luggage', 'case', 'trunk'],
};

/**
 * Get all synonyms for a term (including the term itself)
 */
function getSynonyms(term: string): string[] {
  const lowerTerm = term.toLowerCase();
  const synonyms = new Set<string>([lowerTerm]);

  // Check if term is in dictionary
  if (SYNONYM_DICTIONARY[lowerTerm]) {
    SYNONYM_DICTIONARY[lowerTerm].forEach((s) => synonyms.add(s));
  }

  // Check if term is a synonym of another term
  for (const [key, values] of Object.entries(SYNONYM_DICTIONARY)) {
    if (values.includes(lowerTerm)) {
      synonyms.add(key);
      values.forEach((s) => synonyms.add(s));
    }
  }

  return Array.from(synonyms);
}

/**
 * Search result item
 */
export interface SearchResult {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  notes: string | null;
  images: string[];
  state: string | null;
  value: string | null;
  currentBuildingId: string | null;
  currentLocationId: string | null;
  currentContainerId: string | null;
  createdAt: Date;
  updatedAt: Date;
  matchType: 'exact' | 'prefix' | 'fuzzy' | 'synonym';
  matchScore: number; // 0-100, higher is better
  matchedField?: string;
}

/**
 * Search filter options for narrowing results
 */
export interface SearchFilters {
  buildingId?: string; // Filter by building (location)
  locationId?: string; // Filter by specific location within building
  containerId?: string; // Filter by container
  category?: string; // Filter by category
  minValue?: number; // Minimum estimated value
  maxValue?: number; // Maximum estimated value
}

/**
 * Search options
 */
export interface SearchOptions {
  limit?: number; // Default 20, max 100
  includeState?: string[]; // Filter by item states (default: all non-terminal)
  fuzzyThreshold?: number; // 0.0 (exact) to 1.0 (loose), default 0.4
  filters?: SearchFilters; // Additional filters for location, category, value
}

/**
 * Fuzzy Search Service
 * Provides intelligent search with typo tolerance, synonym support, and ranking
 *
 * Features:
 * - Fuzzy matching using Fuse.js (handles typos within 2 characters)
 * - Synonym mapping (couch/sofa, TV/television, etc.)
 * - Result ranking (exact > prefix > synonym > fuzzy)
 * - Partial word matching (cam finds camera)
 * - Special character escaping
 */
export class SearchService {
  constructor(private db: Database) {}

  /**
   * Search items with fuzzy matching and synonym support
   *
   * @param userId - The user ID to search for
   * @param query - The search query
   * @param options - Search configuration options
   * @returns Array of search results sorted by relevance
   */
  async searchItems(
    userId: string,
    query: string,
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    const startTime = performance.now();

    const limit = Math.min(Math.max(1, options.limit ?? 20), 100);
    const fuzzyThreshold = Math.min(Math.max(0, options.fuzzyThreshold ?? 0.4), 1);

    // Handle empty query - return recent items
    if (!query || query.trim().length === 0) {
      return this.getRecentItems(userId, limit);
    }

    const trimmedQuery = query.trim();
    const lowerQuery = trimmedQuery.toLowerCase();
    const synonyms = getSynonyms(trimmedQuery);

    // Get all user items for fuzzy search
    const userItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        description: items.description,
        notes: items.notes,
        images: items.images,
        state: items.state,
        value: items.value,
        currentBuildingId: items.currentBuildingId,
        currentLocationId: items.currentLocationId,
        currentContainerId: items.currentContainerId,
        createdAt: items.createdAt,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(eq(items.userId, userId))
      .orderBy(desc(items.updatedAt));

    // Filter by state if specified
    let filteredItems = userItems;
    if (options.includeState && options.includeState.length > 0) {
      const states = new Set(options.includeState);
      filteredItems = userItems.filter((item) => states.has(item.state ?? 'UNKNOWN'));
    } else {
      // Default: exclude terminal states
      const terminalStates = new Set(['SOLD', 'DONATED', 'DISPOSED']);
      filteredItems = userItems.filter((item) => !terminalStates.has(item.state ?? ''));
    }

    // Apply additional filters (D1-004)
    const filters = options.filters;
    if (filters) {
      if (filters.buildingId) {
        filteredItems = filteredItems.filter(
          (item) => item.currentBuildingId === filters.buildingId
        );
      }
      if (filters.locationId) {
        filteredItems = filteredItems.filter(
          (item) => item.currentLocationId === filters.locationId
        );
      }
      if (filters.containerId) {
        filteredItems = filteredItems.filter(
          (item) => item.currentContainerId === filters.containerId
        );
      }
      if (filters.category) {
        filteredItems = filteredItems.filter(
          (item) => item.category?.toLowerCase() === filters.category?.toLowerCase()
        );
      }
      if (filters.minValue !== undefined) {
        filteredItems = filteredItems.filter((item) => {
          const itemValue = item.value ? parseFloat(item.value) : 0;
          return itemValue >= filters.minValue!;
        });
      }
      if (filters.maxValue !== undefined) {
        filteredItems = filteredItems.filter((item) => {
          const itemValue = item.value ? parseFloat(item.value) : 0;
          return itemValue <= filters.maxValue!;
        });
      }
    }

    // Results with match info
    const results: SearchResult[] = [];
    const seenIds = new Set<string>();

    // 1. Find exact matches (name, category, notes)
    for (const item of filteredItems) {
      if (seenIds.has(item.id)) continue;

      const nameLower = (item.name ?? '').toLowerCase();
      const categoryLower = (item.category ?? '').toLowerCase();

      // Check for exact match
      if (nameLower === lowerQuery) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'exact', 100, 'name'));
        continue;
      }

      if (categoryLower === lowerQuery) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'exact', 95, 'category'));
        continue;
      }
    }

    // 2. Find prefix matches (starts with query)
    for (const item of filteredItems) {
      if (seenIds.has(item.id)) continue;

      const nameLower = (item.name ?? '').toLowerCase();
      const categoryLower = (item.category ?? '').toLowerCase();

      // Prefix match on name
      if (nameLower.startsWith(lowerQuery)) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 90, 'name'));
        continue;
      }

      // Word within name starts with query (partial word match)
      const nameWords = nameLower.split(/\s+/);
      if (nameWords.some((word) => word.startsWith(lowerQuery))) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 85, 'name'));
        continue;
      }

      // Prefix match on category
      if (categoryLower.startsWith(lowerQuery)) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 80, 'category'));
        continue;
      }
    }

    // 3. Find synonym matches
    if (synonyms.length > 1) {
      for (const item of filteredItems) {
        if (seenIds.has(item.id)) continue;

        const nameLower = (item.name ?? '').toLowerCase();
        const categoryLower = (item.category ?? '').toLowerCase();
        const notesLower = (item.notes ?? '').toLowerCase();

        for (const synonym of synonyms) {
          if (synonym === lowerQuery) continue; // Skip original query

          if (nameLower.includes(synonym)) {
            seenIds.add(item.id);
            results.push(this.createSearchResult(item, 'synonym', 75, 'name'));
            break;
          }

          if (categoryLower.includes(synonym)) {
            seenIds.add(item.id);
            results.push(this.createSearchResult(item, 'synonym', 70, 'category'));
            break;
          }

          if (notesLower.includes(synonym)) {
            seenIds.add(item.id);
            results.push(this.createSearchResult(item, 'synonym', 65, 'notes'));
            break;
          }
        }
      }
    }

    // 4. Find contains matches (query appears anywhere)
    for (const item of filteredItems) {
      if (seenIds.has(item.id)) continue;

      const nameLower = (item.name ?? '').toLowerCase();
      const notesLower = (item.notes ?? '').toLowerCase();
      const descLower = (item.description ?? '').toLowerCase();

      if (nameLower.includes(lowerQuery)) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 70, 'name'));
        continue;
      }

      if (notesLower.includes(lowerQuery)) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 60, 'notes'));
        continue;
      }

      if (descLower.includes(lowerQuery)) {
        seenIds.add(item.id);
        results.push(this.createSearchResult(item, 'prefix', 55, 'description'));
        continue;
      }
    }

    // 5. Fuzzy search using Fuse.js for remaining items
    const remainingItems = filteredItems.filter((item) => !seenIds.has(item.id));

    if (remainingItems.length > 0) {
      const fuse = new Fuse(remainingItems, {
        keys: [
          { name: 'name', weight: 0.5 },
          { name: 'category', weight: 0.3 },
          { name: 'notes', weight: 0.15 },
          { name: 'description', weight: 0.05 },
        ],
        includeScore: true,
        includeMatches: true,
        threshold: fuzzyThreshold,
        minMatchCharLength: 2,
        ignoreLocation: true,
        findAllMatches: true,
      });

      const fuseResults = fuse.search(trimmedQuery);

      for (const result of fuseResults) {
        if (seenIds.has(result.item.id)) continue;

        // Fuse score is 0-1 where 0 is perfect match
        // Convert to 0-100 where 100 is best
        const score = Math.round((1 - (result.score ?? 0)) * 50); // Max 50 for fuzzy

        // Get matched field
        const matchedField = result.matches?.[0]?.key ?? 'name';

        seenIds.add(result.item.id);
        results.push(this.createSearchResult(result.item, 'fuzzy', score, matchedField));
      }
    }

    // Sort by score (descending)
    results.sort((a, b) => b.matchScore - a.matchScore);

    // Performance check and metrics recording
    const endTime = performance.now();
    const duration = endTime - startTime;

    // Record metric to PerformanceMonitoringService
    const perfService = getPerformanceMonitoringService();
    perfService.recordMetric('search', duration, { query, resultCount: results.length });

    if (duration > 200) {
      logWarning(`Search exceeded target time: ${duration.toFixed(2)}ms`, { componentName: 'SearchService', metadata: { query, durationMs: duration } });
    }

    return results.slice(0, limit);
  }

  /**
   * Get recent items when search query is empty
   */
  private async getRecentItems(userId: string, limit: number): Promise<SearchResult[]> {
    const recentItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        category: items.category,
        description: items.description,
        notes: items.notes,
        images: items.images,
        state: items.state,
        value: items.value,
        currentBuildingId: items.currentBuildingId,
        currentLocationId: items.currentLocationId,
        currentContainerId: items.currentContainerId,
        createdAt: items.createdAt,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(eq(items.userId, userId))
      .orderBy(desc(sql`COALESCE(${items.lastAccessedAt}, ${items.createdAt})`))
      .limit(limit);

    return recentItems.map((item) => this.createSearchResult(item, 'exact', 100, 'recent'));
  }

  /**
   * Create a search result object
   */
  private createSearchResult(
    item: {
      id: string;
      name: string;
      category: string | null;
      description: string | null;
      notes: string | null;
      images: unknown;
      state: string | null;
      value: string | null;
      currentBuildingId: string | null;
      currentLocationId: string | null;
      currentContainerId: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
    matchType: 'exact' | 'prefix' | 'fuzzy' | 'synonym',
    matchScore: number,
    matchedField: string
  ): SearchResult {
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      notes: item.notes,
      images: (item.images as string[]) ?? [],
      state: item.state,
      value: item.value,
      currentBuildingId: item.currentBuildingId,
      currentLocationId: item.currentLocationId,
      currentContainerId: item.currentContainerId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      matchType,
      matchScore,
      matchedField,
    };
  }

  /**
   * Get synonyms for a term (public utility method)
   */
  getSynonymsForTerm(term: string): string[] {
    return getSynonyms(term);
  }

  /**
   * SEARCH-001: Get search suggestions for zero results ("Did you mean...")
   * Returns alternative search terms based on:
   * 1. Similar item names from user's inventory
   * 2. Synonyms from the dictionary
   */
  async getSuggestions(userId: string, query: string): Promise<string[]> {
    const suggestions: string[] = [];
    const queryLower = query.toLowerCase().trim();
    const terms = queryLower.split(/\s+/).filter(Boolean);

    // Check for synonyms first
    for (const term of terms) {
      const synonyms = getSynonyms(term);
      // Only add if there are synonyms different from the original term
      const otherSynonyms = synonyms.filter(s => s !== term);
      if (otherSynonyms.length > 0) {
        // Replace the term with a synonym in the query
        suggestions.push(...otherSynonyms.slice(0, 2));
      }
    }

    // Fetch a sample of item names from user's inventory for fuzzy matching
    const userItems = await this.db
      .select({ name: items.name })
      .from(items)
      .where(eq(items.userId, userId))
      .limit(100);

    if (userItems.length > 0) {
      // Use Fuse.js for fuzzy matching against item names
      const fuse = new Fuse(userItems, {
        keys: ['name'],
        threshold: 0.6, // More lenient for suggestions
        includeScore: true,
      });

      const fuzzyResults = fuse.search(query);
      // Add top fuzzy matches as suggestions (if not too similar to query)
      for (const result of fuzzyResults.slice(0, 3)) {
        const name = result.item.name;
        const nameLower = name.toLowerCase();
        // Only suggest if sufficiently different from original query
        if (nameLower !== queryLower && !suggestions.includes(nameLower)) {
          suggestions.push(name);
        }
      }
    }

    // Deduplicate and limit to 4 suggestions
    const uniqueSuggestions = [...new Set(suggestions)].slice(0, 4);
    return uniqueSuggestions;
  }
}
