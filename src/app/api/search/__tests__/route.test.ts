/**
 * Tests for /api/search endpoint
 *
 * Covers:
 * - GET /api/search - Search items with fuzzy matching
 * - POST /api/search - Get synonyms for a term
 * - Query parameter validation
 * - Filters
 */

import { NextResponse } from 'next/server';
import {
  createGetRequest,
  createPostRequest,
  createMockItem,
  parseResponse,
  TEST_USER_ID,
  TEST_LOCATION_ID,
} from '@/lib/test-utils/api-route';

// Type for search response
interface SearchResponse {
  results: unknown[];
  searchTimeMs: number;
  activeFilterCount: number;
  suggestions: string[];
  data: unknown[];
  meta: {
    query: string | null;
    count: number;
    limit: number;
    searchTimeMs: number;
    activeFilterCount: number;
    filters?: Record<string, unknown>;
  };
  error?: string;
}

interface SynonymResponse {
  data: {
    term: string;
    synonyms: string[];
  };
  error?: string;
}

// Mock the domain search functions the route calls
const mockSearchService = {
  searchItems: jest.fn(),
  getSuggestions: jest.fn(),
  getSynonymsForTerm: jest.fn(),
};

jest.mock('@/db/client', () => ({
  db: {},
}));

jest.mock('@/domain/search', () => ({
  webSearch: (...args: unknown[]) => mockSearchService.searchItems(...args),
  webSuggestions: (...args: unknown[]) => mockSearchService.getSuggestions(...args),
  synonymsFor: (...args: unknown[]) => mockSearchService.getSynonymsForTerm(...args),
}));

// Mock middleware
jest.mock('@/lib/api', () => ({
  withAuth: jest.fn((handler) => async (request: Request) => {
    return handler(request, { userId: TEST_USER_ID, session: { user: { id: TEST_USER_ID } } });
  }),
  ApiError: {
    badRequest: (message = 'Bad request') =>
      NextResponse.json({ error: message }, { status: 400 }),
  },
}));

describe('GET /api/search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should search items with query', async () => {
    const mockResults = [
      createMockItem({ name: 'Camera' }),
      createMockItem({ name: 'Camera Lens' }),
    ];
    mockSearchService.searchItems.mockResolvedValueOnce(mockResults);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'camera' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(200);
    expect(data.results).toHaveLength(2);
    expect(data.meta.query).toBe('camera');
    expect(data.meta.count).toBe(2);
    expect(mockSearchService.searchItems).toHaveBeenCalledWith(
      TEST_USER_ID,
      'camera',
      expect.objectContaining({ limit: 20 })
    );
  });

  it('should return recent items when query is empty', async () => {
    const mockResults = [createMockItem({ name: 'Recent Item' })];
    mockSearchService.searchItems.mockResolvedValueOnce(mockResults);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: '' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(200);
    expect(data.results).toHaveLength(1);
    expect(data.meta.query).toBe(null);
  });

  it('should apply limit parameter', async () => {
    mockSearchService.searchItems.mockResolvedValueOnce([]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', limit: '50' });
    const response = await GET(request);

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockSearchService.searchItems).toHaveBeenCalledWith(
      TEST_USER_ID,
      'test',
      expect.objectContaining({ limit: 50 })
    );
  });

  it('should return 400 when limit is invalid', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', limit: 'invalid' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('limit must be a number');
  });

  it('should return 400 when limit is out of range', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', limit: '101' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('limit must be between 1 and 100');
  });

  it('should apply fuzzyThreshold parameter', async () => {
    mockSearchService.searchItems.mockResolvedValueOnce([]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', fuzzyThreshold: '0.6' });
    const response = await GET(request);

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockSearchService.searchItems).toHaveBeenCalledWith(
      TEST_USER_ID,
      'test',
      expect.objectContaining({ fuzzyThreshold: 0.6 })
    );
  });

  it('should return 400 when fuzzyThreshold is invalid', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', fuzzyThreshold: 'high' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('fuzzyThreshold must be a number');
  });

  it('should return 400 when fuzzyThreshold is out of range', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', fuzzyThreshold: '1.5' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('fuzzyThreshold must be between 0.0 and 1.0');
  });

  it('should apply filters', async () => {
    mockSearchService.searchItems.mockResolvedValueOnce([]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', {
      q: 'test',
      locationId: TEST_LOCATION_ID,
      category: 'electronics',
      minValue: '100',
      maxValue: '500',
    });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(200);
    expect(data.activeFilterCount).toBe(4);
    expect(mockSearchService.searchItems).toHaveBeenCalledWith(
      TEST_USER_ID,
      'test',
      expect.objectContaining({
        filters: {
          locationId: TEST_LOCATION_ID,
          category: 'electronics',
          minValue: 100,
          maxValue: 500,
        },
      })
    );
  });

  it('should return 400 when minValue is invalid', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', minValue: 'cheap' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('minValue must be a number');
  });

  it('should return 400 when minValue is negative', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', minValue: '-10' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('minValue must be non-negative');
  });

  it('should return 400 when maxValue is less than minValue', async () => {
    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', minValue: '100', maxValue: '50' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('maxValue must be greater than or equal to minValue');
  });

  it('should return suggestions for zero results', async () => {
    mockSearchService.searchItems.mockResolvedValueOnce([]);
    mockSearchService.getSuggestions.mockResolvedValueOnce(['camera', 'camcorder']);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'camra' });
    const response = await GET(request);

    const { status, data } = await parseResponse<SearchResponse>(response);
    expect(status).toBe(200);
    expect(data.suggestions).toEqual(['camera', 'camcorder']);
    expect(mockSearchService.getSuggestions).toHaveBeenCalledWith(TEST_USER_ID, 'camra');
  });

  it('should parse state filter', async () => {
    mockSearchService.searchItems.mockResolvedValueOnce([]);

    const { GET } = await import('../route');
    const request = createGetRequest('/api/search', { q: 'test', includeState: 'active,packed' });
    const response = await GET(request);

    const { status } = await parseResponse(response);
    expect(status).toBe(200);
    expect(mockSearchService.searchItems).toHaveBeenCalledWith(
      TEST_USER_ID,
      'test',
      expect.objectContaining({ includeState: ['ACTIVE', 'PACKED'] })
    );
  });
});

describe('POST /api/search', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return synonyms for a term', async () => {
    mockSearchService.getSynonymsForTerm.mockReturnValue(['sofa', 'settee']);

    const { POST } = await import('../route');
    const request = createPostRequest('/api/search', { term: 'couch' });
    const response = await POST(request);

    const { status, data } = await parseResponse<SynonymResponse>(response);
    expect(status).toBe(200);
    expect(data.data.term).toBe('couch');
    expect(data.data.synonyms).toEqual(['sofa', 'settee']);
  });

  it('should return 400 when term is missing', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/search', {});
    const response = await POST(request);

    const { status, data } = await parseResponse<SynonymResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('term is required and must be a string');
  });

  it('should return 400 when term is not a string', async () => {
    const { POST } = await import('../route');
    const request = createPostRequest('/api/search', { term: 123 });
    const response = await POST(request);

    const { status, data } = await parseResponse<SynonymResponse>(response);
    expect(status).toBe(400);
    expect(data.error).toBe('term is required and must be a string');
  });
});
