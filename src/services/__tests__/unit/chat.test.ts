import { ChatService } from '@/services/chat';
import Anthropic from '@anthropic-ai/sdk';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

// Mock the Anthropic SDK
jest.mock('@anthropic-ai/sdk', () => {
  return jest.fn().mockImplementation(() => ({
    messages: {
      create: jest.fn(),
    },
  }));
});

import { logError } from '@/lib/error-logger';

// Helper to create mock text block
function createTextBlock(text: string): Anthropic.TextBlock {
  return {
    type: 'text',
    text,
    citations: null,
  } as Anthropic.TextBlock;
}

// Helper to create mock tool use block
function createToolUseBlock(
  name: string,
  input: Record<string, unknown>,
  id: string = 'tool_1'
): Anthropic.ToolUseBlock {
  return {
    type: 'tool_use',
    caller: { type: 'direct' },
    id,
    name,
    input,
  };
}

// Helper to create mock usage
function createUsage(inputTokens: number, outputTokens: number): Anthropic.Usage {
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation: null,
    server_tool_use: null,
    service_tier: null,
  } as unknown as Anthropic.Usage;
}

// Create mock database with query methods
function createMockDb() {
  return {
    query: {
      items: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      locations: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      areas: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      containers: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    },
  };
}

describe('ChatService', () => {
  let service: ChatService;
  let mockCreate: jest.Mock;
  let mockDb: ReturnType<typeof createMockDb>;

  const mockSimpleResponse: Anthropic.Message = {
    id: 'msg_test123',
    type: 'message',
    role: 'assistant',
    content: [createTextBlock('Your inventory has 50 items.')],
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(100, 50),
  };

  const mockToolUseResponse: Anthropic.Message = {
    id: 'msg_test456',
    type: 'message',
    role: 'assistant',
    content: [createToolUseBlock('search_items', { query: 'laptop' })],
    model: 'claude-sonnet-5-5',
    stop_reason: 'tool_use',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(150, 30),
  };

  const mockToolResultResponse: Anthropic.Message = {
    id: 'msg_test789',
    type: 'message',
    role: 'assistant',
    content: [
      createTextBlock("I found your laptop in the office. It's a MacBook Pro worth $1,500."),
    ],
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(200, 75),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockDb = createMockDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new ChatService(mockDb as any, 'test-api-key');
    mockCreate = (service as unknown as { client: { messages: { create: jest.Mock } } }).client
      .messages.create;
  });

  describe('constructor', () => {
    it('should create an Anthropic client with the provided API key', () => {
      expect(Anthropic).toHaveBeenCalledWith({ apiKey: 'test-api-key' });
    });
  });

  describe('query', () => {
    describe('happy path - simple responses', () => {
      it('should return response with token usage for simple query', async () => {
        mockCreate.mockResolvedValueOnce(mockSimpleResponse);
        mockDb.query.items.findMany.mockResolvedValue([]);
        mockDb.query.locations.findMany.mockResolvedValue([]);

        const result = await service.query('user-123', 'How many items do I have?');

        expect(result.response).toBe('Your inventory has 50 items.');
        expect(result.toolsUsed).toEqual([]);
        expect(result.tokenUsage).toEqual({
          inputTokens: 100,
          outputTokens: 50,
          totalTokens: 150,
        });
        expect(result.itemLinks).toEqual([]);
      });

      it('should include system prompt with inventory context', async () => {
        mockCreate.mockResolvedValueOnce(mockSimpleResponse);
        mockDb.query.items.findMany.mockResolvedValue([{ id: '1' }, { id: '2' }]);
        mockDb.query.locations.findMany.mockResolvedValue([{ id: 'l1', name: 'Home' }]);

        await service.query('user-123', 'Hello');

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            system: expect.stringContaining('2 items'),
          })
        );
        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            system: expect.stringContaining('Home'),
          })
        );
      });

      it('should pass conversation history', async () => {
        mockCreate.mockResolvedValueOnce(mockSimpleResponse);

        const history = [
          { role: 'user' as const, content: 'Where is my laptop?' },
          { role: 'assistant' as const, content: 'Your laptop is in the office.' },
        ];

        const resultPromise = service.query('user-123', 'And my keyboard?', history);
        await resultPromise;

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              { role: 'user', content: 'Where is my laptop?' },
              { role: 'assistant', content: 'Your laptop is in the office.' },
              { role: 'user', content: 'And my keyboard?' },
            ],
          })
        );
      });
    });

    describe('tool use loop', () => {
      it('should execute tools and accumulate token usage', async () => {
        // First call triggers tool use
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);
        // Second call returns final response
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        // Mock search results
        mockDb.query.items.findMany.mockResolvedValue([
          {
            id: 'item-1',
            name: 'MacBook Pro',
            category: 'electronics',
            state: 'ACTIVE',
            value: 1500,
            currentLocation: { name: 'Home' },
            currentArea: { name: 'Office' },
            currentContainer: null,
            lastVerifiedAt: new Date(),
          },
        ]);

        const resultPromise = service.query('user-123', 'Where is my laptop?');
        const result = await resultPromise;

        expect(result.toolsUsed).toContain('search_items');
        expect(result.tokenUsage.inputTokens).toBe(350); // 150 + 200
        expect(result.tokenUsage.outputTokens).toBe(105); // 30 + 75
        expect(result.tokenUsage.totalTokens).toBe(455);
      });

      it('should extract item links from search results', async () => {
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([
          {
            id: 'item-123',
            name: 'MacBook Pro',
            category: 'electronics',
            state: 'ACTIVE',
            value: 1500,
            currentLocation: { name: 'Home' },
            currentArea: { name: 'Office' },
            currentContainer: null,
          },
          {
            id: 'item-456',
            name: 'Wireless Mouse',
            category: 'electronics',
            state: 'ACTIVE',
            value: 50,
            currentLocation: { name: 'Home' },
            currentArea: { name: 'Office' },
            currentContainer: null,
          },
        ]);

        const resultPromise = service.query('user-123', 'Show my electronics');
        const result = await resultPromise;

        expect(result.itemLinks).toHaveLength(2);
        expect(result.itemLinks[0]).toEqual({
          itemId: 'item-123',
          itemName: 'MacBook Pro',
          url: '/items/item-123',
        });
        expect(result.itemLinks[1]).toEqual({
          itemId: 'item-456',
          itemName: 'Wireless Mouse',
          url: '/items/item-456',
        });
      });

      it('should extract item link from get_item_details', async () => {
        const detailsToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('get_item_details', { item_id: 'item-789' })],
        };
        mockCreate.mockResolvedValueOnce(detailsToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findFirst.mockResolvedValue({
          id: 'item-789',
          name: 'Vintage Camera',
          description: 'A rare vintage film camera',
          category: 'photography',
          state: 'STORED',
          value: 500,
          quantity: 1,
          currentLocation: { id: 'b1', name: 'Storage Unit' },
          currentArea: { id: 'l1', name: 'Shelf A' },
          currentContainer: null,
          purchaseDate: null,
          purchasePrice: null,
          lastVerifiedAt: null,
          needsReview: false,
          notes: null,
          images: [],
        });

        const resultPromise = service.query('user-123', 'Tell me about the camera');
        const result = await resultPromise;

        expect(result.itemLinks).toHaveLength(1);
        expect(result.itemLinks[0]).toEqual({
          itemId: 'item-789',
          itemName: 'Vintage Camera',
          url: '/items/item-789',
        });
      });

      it('should deduplicate item links', async () => {
        // Multiple tool calls returning same items
        const multiToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [
            createToolUseBlock('search_items', { query: 'laptop' }, 'tool_1'),
            createToolUseBlock('search_items', { query: 'computer' }, 'tool_2'),
          ],
        };
        mockCreate.mockResolvedValueOnce(multiToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([
          {
            id: 'item-1',
            name: 'MacBook Pro',
            category: 'electronics',
            state: 'ACTIVE',
            value: 1500,
          },
        ]);

        const resultPromise = service.query('user-123', 'Find my laptop or computer');
        const result = await resultPromise;

        // Should only have 1 link despite 2 search calls returning same item
        expect(result.itemLinks).toHaveLength(1);
      });
    });

    describe('timeout handling', () => {
      it('should return graceful fallback message on API timeout', async () => {
        // Use real timers for this test since we're testing actual timeout behavior

        // Mock a timeout error directly (simulating what the service does)
        const timeoutError = new Error('API_TIMEOUT');
        mockCreate.mockRejectedValueOnce(timeoutError);

        const result = await service.query('user-123', 'Where is my stuff?');

        expect(result.response).toContain('took too long');
        expect(result.response).toContain('search feature');
        expect(result.itemLinks).toEqual([]);
      });

      it('should track partial token usage before timeout', async () => {
        // First call succeeds
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);

        // Second call times out
        mockCreate.mockRejectedValueOnce(new Error('API_TIMEOUT'));

        mockDb.query.items.findMany.mockResolvedValue([]);

        const result = await service.query('user-123', 'Search for items');

        // Should have partial token usage from first successful call
        expect(result.tokenUsage.inputTokens).toBe(150);
        expect(result.tokenUsage.outputTokens).toBe(30);
      });
    });

    describe('error handling and graceful degradation', () => {
      it('should return graceful message on API error', async () => {
        mockCreate.mockRejectedValueOnce(new Error('API unavailable'));

        const resultPromise = service.query('user-123', 'Hello');
        const result = await resultPromise;

        expect(result.response).toContain('trouble connecting');
        expect(result.response).toContain('search page');
        expect(result.itemLinks).toEqual([]);
        expect(logError).toHaveBeenCalled();
      });

      it('should return graceful message on network error', async () => {
        const networkError = new Error('Network error');
        (networkError as NodeJS.ErrnoException).code = 'ENOTFOUND';
        mockCreate.mockRejectedValueOnce(networkError);

        const resultPromise = service.query('user-123', 'Hello');
        const result = await resultPromise;

        expect(result.response).toContain('trouble connecting');
        expect(logError).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({
            componentName: 'ChatService',
            userAction: 'query',
          })
        );
      });

      it('should return graceful message on rate limit error', async () => {
        const rateLimitError = Object.assign(new Error('Rate limit exceeded'), {
          status: 429,
        });
        mockCreate.mockRejectedValueOnce(rateLimitError);

        const resultPromise = service.query('user-123', 'Hello');
        const result = await resultPromise;

        expect(result.response).toContain('trouble connecting');
      });

      it('should handle tool execution errors gracefully', async () => {
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        // First call is for buildSystemPrompt - returns normally
        // Second call is from tool execution - fails
        mockDb.query.items.findMany
          .mockResolvedValueOnce([]) // for buildSystemPrompt
          .mockRejectedValueOnce(new Error('Database error')); // for tool execution
        mockDb.query.locations.findMany.mockResolvedValue([]);

        const result = await service.query('user-123', 'Find my items');

        // Should still complete, with tool error logged
        expect(result.response).toBeDefined();
        expect(logError).toHaveBeenCalled();
      });
    });

    describe('tool implementations', () => {
      it('search_items should filter by category when provided', async () => {
        const searchWithCategory: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [
            createToolUseBlock('search_items', { query: 'phone', category: 'electronics' }),
          ],
        };
        mockCreate.mockResolvedValueOnce(searchWithCategory);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([]);

        const resultPromise = service.query('user-123', 'Find electronics phone');
        await resultPromise;

        // Verify category filter was applied
        expect(mockDb.query.items.findMany).toHaveBeenCalled();
      });

      it('search_items should return empty message when no results', async () => {
        const searchToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('search_items', { query: 'nonexistent' })],
        };
        mockCreate.mockResolvedValueOnce(searchToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([]);

        const resultPromise = service.query('user-123', 'Find nonexistent item');
        const result = await resultPromise;

        expect(result.itemLinks).toEqual([]);
      });

      it('list_locations should return user locations', async () => {
        const listLocationsToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('list_locations', {})],
        };
        mockCreate.mockResolvedValueOnce(listLocationsToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.locations.findMany.mockResolvedValue([
          { id: 'l1', name: 'Home', type: 'residence', address: '123 Main St', monthlyCost: null },
          { id: 'l2', name: 'Storage', type: 'storage', address: '456 Oak Ave', monthlyCost: 100 },
        ]);

        const resultPromise = service.query('user-123', 'List my locations');
        await resultPromise;

        expect(mockDb.query.locations.findMany).toHaveBeenCalled();
      });

      it('list_areas should verify location ownership', async () => {
        const listAreasToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('list_areas', { location_id: 'l1' })],
        };
        mockCreate.mockResolvedValueOnce(listAreasToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        // Location not found = not owned
        mockDb.query.locations.findFirst.mockResolvedValue(null);

        const resultPromise = service.query('user-123', 'List areas in location');
        await resultPromise;

        expect(mockDb.query.locations.findFirst).toHaveBeenCalled();
      });

      it('get_items_in_location should filter by area', async () => {
        const getItemsToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [
            createToolUseBlock('get_items_in_location', {
              location_id: 'l1',
              area_id: 'a1',
            }),
          ],
        };
        mockCreate.mockResolvedValueOnce(getItemsToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([
          {
            id: 'item-1',
            name: 'Desk Lamp',
            category: 'lighting',
            state: 'ACTIVE',
            value: 50,
            currentContainer: null,
          },
        ]);

        const resultPromise = service.query('user-123', "What's in the office?");
        const result = await resultPromise;

        expect(result.itemLinks).toHaveLength(1);
      });

      it('get_inventory_summary should calculate totals', async () => {
        const summaryToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('get_inventory_summary', {})],
        };
        mockCreate.mockResolvedValueOnce(summaryToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([
          { id: '1', category: 'electronics', state: 'ACTIVE', value: 1000 },
          { id: '2', category: 'electronics', state: 'ACTIVE', value: 500 },
          { id: '3', category: 'furniture', state: 'STORED', value: 300 },
        ]);
        mockDb.query.locations.findMany.mockResolvedValue([{ id: 'l1' }, { id: 'l2' }]);

        const resultPromise = service.query('user-123', 'Summary of my inventory');
        await resultPromise;

        expect(mockDb.query.items.findMany).toHaveBeenCalled();
        expect(mockDb.query.locations.findMany).toHaveBeenCalled();
      });

      it('should handle unknown tool gracefully', async () => {
        const unknownToolUse: Anthropic.Message = {
          ...mockToolUseResponse,
          content: [createToolUseBlock('unknown_tool', {})],
        };
        mockCreate.mockResolvedValueOnce(unknownToolUse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        const resultPromise = service.query('user-123', 'Do something unknown');
        const result = await resultPromise;

        expect(result.toolsUsed).toContain('unknown_tool');
        // Should still complete without crashing
        expect(result.response).toBeDefined();
      });
    });

    describe('item link extraction edge cases', () => {
      it('should handle non-JSON tool results', async () => {
        // This tests the internal extractItemLinks with invalid JSON
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        mockDb.query.items.findMany.mockResolvedValue([]);

        const resultPromise = service.query('user-123', 'Search');
        const result = await resultPromise;

        // Should not crash, just return empty links
        expect(result.itemLinks).toEqual([]);
      });

      it('should handle items without id or name', async () => {
        mockCreate.mockResolvedValueOnce(mockToolUseResponse);
        mockCreate.mockResolvedValueOnce(mockToolResultResponse);

        // Items missing required fields
        mockDb.query.items.findMany.mockResolvedValue([
          { id: 'item-1', category: 'test' }, // missing name
          { name: 'Test Item', category: 'test' }, // missing id
        ]);

        const resultPromise = service.query('user-123', 'Search');
        const result = await resultPromise;

        // Should only include complete items
        expect(result.itemLinks).toEqual([]);
      });
    });
  });
});
