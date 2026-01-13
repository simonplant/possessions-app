import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db/client';
import { SearchService, SearchFilters } from '@/services/search';
import { withAuth, ApiError } from '@/lib/api';

const searchService = new SearchService(db);

/**
 * GET /api/search
 * Search items with fuzzy matching and synonym support
 *
 * Query params:
 * - q: string - The search query (required, but empty returns recent items)
 * - limit: number (1-100, default 20)
 * - includeState: string (comma-separated states to include)
 * - fuzzyThreshold: number (0.0-1.0, default 0.4)
 * - buildingId: string - Filter by building ID (location filter)
 * - locationId: string - Filter by location ID
 * - containerId: string - Filter by container ID
 * - category: string - Filter by category
 * - minValue: number - Minimum estimated value
 * - maxValue: number - Maximum estimated value
 *
 * Features:
 * - Fuzzy matching (handles typos within 2 characters)
 * - Synonym support (couch/sofa, TV/television, etc.)
 * - Partial word matching (cam finds camera)
 * - Ranking (exact > prefix > synonym > fuzzy)
 * - Empty query returns recent items
 * - Filters for location, category, and value range (D1-004)
 */
export const GET = withAuth(async (request: NextRequest, { userId }) => {
  const searchParams = request.nextUrl.searchParams;

  // Get search query (can be empty)
  const query = searchParams.get('q') ?? '';

  // Parse and validate limit
  const limitParam = searchParams.get('limit');
  let limit = 20;
  if (limitParam) {
    const parsedLimit = parseInt(limitParam, 10);
    if (isNaN(parsedLimit)) {
      return ApiError.badRequest('limit must be a number');
    }
    if (parsedLimit < 1 || parsedLimit > 100) {
      return ApiError.badRequest('limit must be between 1 and 100');
    }
    limit = parsedLimit;
  }

  // Parse state filter
  let includeState: string[] | undefined;
  const stateParam = searchParams.get('includeState');
  if (stateParam) {
    includeState = stateParam
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (includeState.length === 0) {
      includeState = undefined;
    }
  }

  // Parse fuzzy threshold
  let fuzzyThreshold = 0.4;
  const thresholdParam = searchParams.get('fuzzyThreshold');
  if (thresholdParam) {
    const parsedThreshold = parseFloat(thresholdParam);
    if (isNaN(parsedThreshold)) {
      return ApiError.badRequest('fuzzyThreshold must be a number');
    }
    if (parsedThreshold < 0 || parsedThreshold > 1) {
      return ApiError.badRequest('fuzzyThreshold must be between 0.0 and 1.0');
    }
    fuzzyThreshold = parsedThreshold;
  }

  // Parse filters (D1-004)
  const filters: SearchFilters = {};
  let activeFilterCount = 0;

  const buildingId = searchParams.get('buildingId');
  if (buildingId) {
    filters.buildingId = buildingId;
    activeFilterCount++;
  }

  const locationId = searchParams.get('locationId');
  if (locationId) {
    filters.locationId = locationId;
    activeFilterCount++;
  }

  const containerId = searchParams.get('containerId');
  if (containerId) {
    filters.containerId = containerId;
    activeFilterCount++;
  }

  const category = searchParams.get('category');
  if (category) {
    filters.category = category;
    activeFilterCount++;
  }

  const minValueParam = searchParams.get('minValue');
  if (minValueParam) {
    const parsedMinValue = parseFloat(minValueParam);
    if (isNaN(parsedMinValue)) {
      return ApiError.badRequest('minValue must be a number');
    }
    if (parsedMinValue < 0) {
      return ApiError.badRequest('minValue must be non-negative');
    }
    filters.minValue = parsedMinValue;
    activeFilterCount++;
  }

  const maxValueParam = searchParams.get('maxValue');
  if (maxValueParam) {
    const parsedMaxValue = parseFloat(maxValueParam);
    if (isNaN(parsedMaxValue)) {
      return ApiError.badRequest('maxValue must be a number');
    }
    if (parsedMaxValue < 0) {
      return ApiError.badRequest('maxValue must be non-negative');
    }
    if (filters.minValue !== undefined && parsedMaxValue < filters.minValue) {
      return ApiError.badRequest('maxValue must be greater than or equal to minValue');
    }
    filters.maxValue = parsedMaxValue;
    activeFilterCount++;
  }

  // Perform search
  const startTime = performance.now();
  const results = await searchService.searchItems(userId, query, {
    limit,
    includeState,
    fuzzyThreshold,
    filters: activeFilterCount > 0 ? filters : undefined,
  });
  const searchTime = performance.now() - startTime;

  // SEARCH-001: Generate suggestions for zero results
  let suggestions: string[] = [];
  if (results.length === 0 && query.trim()) {
    suggestions = await searchService.getSuggestions(userId, query);
  }

  // Return in format expected by frontend
  return NextResponse.json({
    results,
    searchTimeMs: Math.round(searchTime * 100) / 100,
    activeFilterCount,
    suggestions,
    // Also include structured format for consistency
    data: results,
    meta: {
      query: query || null,
      count: results.length,
      limit,
      searchTimeMs: Math.round(searchTime * 100) / 100,
      activeFilterCount,
      filters: activeFilterCount > 0 ? filters : undefined,
    },
  });
});

/**
 * GET /api/search/synonyms
 * Get synonyms for a term (utility endpoint)
 *
 * Query params:
 * - term: string - The term to get synonyms for
 */
export const POST = withAuth(async (request: NextRequest) => {
  try {
    const body = await request.json();
    const term = body.term;

    if (!term || typeof term !== 'string') {
      return ApiError.badRequest('term is required and must be a string');
    }

    const synonyms = searchService.getSynonymsForTerm(term);

    return NextResponse.json({
      data: {
        term: term.toLowerCase(),
        synonyms,
      },
    });
  } catch {
    return ApiError.badRequest('Invalid request body');
  }
});
