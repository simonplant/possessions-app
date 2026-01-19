import Anthropic from '@anthropic-ai/sdk';
import { Database } from '@/db/client';
import { items, buildings, locations, containers } from '@/db/schema';
import { eq, ilike, or, and } from 'drizzle-orm';
import { logError } from '@/lib/error-logger';
import { AI_MODELS } from '@/lib/ai-models';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

interface ChatResponse {
  response: string;
  toolsUsed: string[];
  tokenUsage: TokenUsage;
  itemLinks: ItemLink[];
}

interface ItemLink {
  itemId: string;
  itemName: string;
  url: string;
}

const API_TIMEOUT_MS = 30000; // 30 second timeout

/**
 * Chat Service
 * Handles natural language queries about items using Claude API with tool use
 * Enables users to ask questions like "Where's my camping gear?" or "What's in storage?"
 */
export class ChatService {
  private client: Anthropic;

  constructor(
    private db: Database,
    apiKey: string
  ) {
    this.client = new Anthropic({ apiKey });
  }

  /**
   * Tool definitions for inventory queries
   */
  private getTools(): Anthropic.Tool[] {
    return [
      {
        name: 'search_items',
        description:
          "Search for items in the user's inventory by name, category, or description. Use this to find specific items or groups of items.",
        input_schema: {
          type: 'object' as const,
          properties: {
            query: {
              type: 'string',
              description: 'Search query (item name, category, or description)',
            },
            category: {
              type: 'string',
              description: 'Optional category filter',
            },
            state: {
              type: 'string',
              enum: ['ACTIVE', 'PACKED', 'IN_TRANSIT', 'STORED', 'LOANED', 'UNKNOWN'],
              description: 'Optional state filter',
            },
            limit: {
              type: 'number',
              description: 'Maximum number of results (default 10)',
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'get_item_details',
        description:
          'Get detailed information about a specific item including its location, history, and value.',
        input_schema: {
          type: 'object' as const,
          properties: {
            item_id: {
              type: 'string',
              description: 'The ID of the item to get details for',
            },
          },
          required: ['item_id'],
        },
      },
      {
        name: 'list_buildings',
        description: 'List all buildings (homes, storage units, etc.) the user has registered.',
        input_schema: {
          type: 'object' as const,
          properties: {},
          required: [],
        },
      },
      {
        name: 'list_locations',
        description: 'List all locations (rooms, areas) within a specific building.',
        input_schema: {
          type: 'object' as const,
          properties: {
            building_id: {
              type: 'string',
              description: 'The ID of the building to list locations for',
            },
          },
          required: ['building_id'],
        },
      },
      {
        name: 'list_containers',
        description:
          'List all containers (boxes, bins, cases) the user has, optionally filtered by building or location.',
        input_schema: {
          type: 'object' as const,
          properties: {
            building_id: {
              type: 'string',
              description: 'Optional building filter',
            },
            location_id: {
              type: 'string',
              description: 'Optional location filter',
            },
          },
          required: [],
        },
      },
      {
        name: 'get_items_in_location',
        description: 'Get all items in a specific building, location, or container.',
        input_schema: {
          type: 'object' as const,
          properties: {
            building_id: {
              type: 'string',
              description: 'Building ID to filter by',
            },
            location_id: {
              type: 'string',
              description: 'Location ID to filter by',
            },
            container_id: {
              type: 'string',
              description: 'Container ID to filter by',
            },
          },
          required: [],
        },
      },
      {
        name: 'get_inventory_summary',
        description:
          "Get a summary of the user's entire inventory including total items, value, and breakdown by category/location.",
        input_schema: {
          type: 'object' as const,
          properties: {},
          required: [],
        },
      },
    ];
  }

  /**
   * Execute a tool call and return the result
   */
  private async executeTool(
    userId: string,
    toolName: string,
    toolInput: Record<string, unknown>
  ): Promise<string> {
    try {
      switch (toolName) {
        case 'search_items':
          return await this.toolSearchItems(
            userId,
            toolInput as { query: string; category?: string; state?: string; limit?: number }
          );
        case 'get_item_details':
          return await this.toolGetItemDetails(userId, toolInput as { item_id: string });
        case 'list_buildings':
          return await this.toolListBuildings(userId);
        case 'list_locations':
          return await this.toolListLocations(userId, toolInput as { building_id: string });
        case 'list_containers':
          return await this.toolListContainers(
            userId,
            toolInput as { building_id?: string; location_id?: string }
          );
        case 'get_items_in_location':
          return await this.toolGetItemsInLocation(
            userId,
            toolInput as { building_id?: string; location_id?: string; container_id?: string }
          );
        case 'get_inventory_summary':
          return await this.toolGetInventorySummary(userId);
        default:
          return JSON.stringify({ error: `Unknown tool: ${toolName}` });
      }
    } catch (error) {
      logError(error, { componentName: 'ChatService', userAction: 'executeTool', metadata: { toolName } });
      return JSON.stringify({ error: `Failed to execute ${toolName}` });
    }
  }

  /**
   * Tool: Search items by query
   */
  private async toolSearchItems(
    userId: string,
    input: { query: string; category?: string; state?: string; limit?: number }
  ): Promise<string> {
    const limit = input.limit || 10;
    const searchPattern = `%${input.query}%`;

    const whereConditions = [
      eq(items.userId, userId),
      or(
        ilike(items.name, searchPattern),
        ilike(items.description, searchPattern),
        ilike(items.category, searchPattern)
      ),
    ];

    if (input.category) {
      whereConditions.push(eq(items.category, input.category));
    }

    if (input.state) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      whereConditions.push(eq(items.state, input.state as any));
    }

    const results = await this.db.query.items.findMany({
      where: and(...whereConditions),
      limit,
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
    });

    if (results.length === 0) {
      return JSON.stringify({
        message: `No items found matching "${input.query}"`,
        items: [],
      });
    }

    return JSON.stringify({
      message: `Found ${results.length} item(s)`,
      items: results.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        state: item.state,
        value: item.value,
        building: item.currentBuilding?.name,
        location: item.currentLocation?.name,
        container: item.currentContainer?.name,
        lastVerified: item.lastVerifiedAt,
      })),
    });
  }

  /**
   * Tool: Get item details
   */
  private async toolGetItemDetails(userId: string, input: { item_id: string }): Promise<string> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, input.item_id), eq(items.userId, userId)),
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
    });

    if (!item) {
      return JSON.stringify({ error: 'Item not found' });
    }

    return JSON.stringify({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      subCategory: item.subCategory,
      state: item.state,
      value: item.value,
      quantity: item.quantity,
      building: item.currentBuilding
        ? { id: item.currentBuilding.id, name: item.currentBuilding.name }
        : null,
      location: item.currentLocation
        ? { id: item.currentLocation.id, name: item.currentLocation.name }
        : null,
      container: item.currentContainer
        ? { id: item.currentContainer.id, name: item.currentContainer.name }
        : null,
      purchaseDate: item.purchaseDate,
      purchasePrice: item.purchasePrice,
      lastVerified: item.lastVerifiedAt,
      needsReview: item.needsReview,
      notes: item.notes,
      images: item.images,
    });
  }

  /**
   * Tool: List buildings
   */
  private async toolListBuildings(userId: string): Promise<string> {
    const userBuildings = await this.db.query.buildings.findMany({
      where: eq(buildings.userId, userId),
    });

    return JSON.stringify({
      buildings: userBuildings.map((b) => ({
        id: b.id,
        name: b.name,
        type: b.type,
        address: b.address,
        monthlyCost: b.monthlyCost,
      })),
    });
  }

  /**
   * Tool: List locations in a building
   */
  private async toolListLocations(userId: string, input: { building_id: string }): Promise<string> {
    // Verify building belongs to user
    const building = await this.db.query.buildings.findFirst({
      where: and(eq(buildings.id, input.building_id), eq(buildings.userId, userId)),
    });

    if (!building) {
      return JSON.stringify({ error: 'Building not found' });
    }

    const buildingLocations = await this.db.query.locations.findMany({
      where: eq(locations.buildingId, input.building_id),
    });

    return JSON.stringify({
      building: building.name,
      locations: buildingLocations.map((l) => ({
        id: l.id,
        name: l.name,
        type: l.type,
        description: l.description,
      })),
    });
  }

  /**
   * Tool: List containers
   */
  private async toolListContainers(
    userId: string,
    input: { building_id?: string; location_id?: string }
  ): Promise<string> {
    const whereConditions = [eq(containers.userId, userId)];

    if (input.building_id) {
      whereConditions.push(eq(containers.currentBuildingId, input.building_id));
    }
    if (input.location_id) {
      whereConditions.push(eq(containers.currentLocationId, input.location_id));
    }

    const userContainers = await this.db.query.containers.findMany({
      where: and(...whereConditions),
      with: {
        currentBuilding: true,
        currentLocation: true,
      },
    });

    return JSON.stringify({
      containers: userContainers.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        isSealed: c.isSealed,
        isPacked: c.isPacked,
        building: c.currentBuilding?.name,
        location: c.currentLocation?.name,
      })),
    });
  }

  /**
   * Tool: Get items in a specific location
   */
  private async toolGetItemsInLocation(
    userId: string,
    input: { building_id?: string; location_id?: string; container_id?: string }
  ): Promise<string> {
    const whereConditions = [eq(items.userId, userId)];

    if (input.building_id) {
      whereConditions.push(eq(items.currentBuildingId, input.building_id));
    }
    if (input.location_id) {
      whereConditions.push(eq(items.currentLocationId, input.location_id));
    }
    if (input.container_id) {
      whereConditions.push(eq(items.currentContainerId, input.container_id));
    }

    const locationItems = await this.db.query.items.findMany({
      where: and(...whereConditions),
      with: {
        currentBuilding: true,
        currentLocation: true,
        currentContainer: true,
      },
    });

    return JSON.stringify({
      total: locationItems.length,
      items: locationItems.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        state: item.state,
        value: item.value,
        container: item.currentContainer?.name,
      })),
    });
  }

  /**
   * Tool: Get inventory summary
   */
  private async toolGetInventorySummary(userId: string): Promise<string> {
    const allItems = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });

    const allBuildings = await this.db.query.buildings.findMany({
      where: eq(buildings.userId, userId),
    });

    // Calculate totals
    let totalValue = 0;
    const categoryBreakdown: Record<string, { count: number; value: number }> = {};
    const stateBreakdown: Record<string, number> = {};

    for (const item of allItems) {
      const value = parseFloat(item.value?.toString() || '0');
      totalValue += value;

      const category = item.category || 'Uncategorized';
      if (!categoryBreakdown[category]) {
        categoryBreakdown[category] = { count: 0, value: 0 };
      }
      categoryBreakdown[category].count++;
      categoryBreakdown[category].value += value;

      const state = item.state || 'UNKNOWN';
      stateBreakdown[state] = (stateBreakdown[state] || 0) + 1;
    }

    return JSON.stringify({
      totalItems: allItems.length,
      totalValue: totalValue.toFixed(2),
      totalBuildings: allBuildings.length,
      categoryBreakdown,
      stateBreakdown,
    });
  }

  /**
   * Build system prompt with user context
   */
  private async buildSystemPrompt(userId: string): Promise<string> {
    // Get basic inventory stats for context
    const itemCount = await this.db.query.items.findMany({
      where: eq(items.userId, userId),
      columns: { id: true },
    });

    const buildingCount = await this.db.query.buildings.findMany({
      where: eq(buildings.userId, userId),
      columns: { id: true, name: true },
    });

    const buildingNames = buildingCount.map((b) => b.name).join(', ');

    return `You are a helpful assistant for a personal possession inventory app. You help users find items, understand where their belongings are, and manage their inventory.

The user has:
- ${itemCount.length} items in their inventory
- ${buildingCount.length} buildings${buildingNames ? ` (${buildingNames})` : ''}

You have access to tools to search and query the user's inventory. Use them to answer questions about:
- Where specific items are located
- What items are in certain locations or containers
- Summary information about their possessions
- Item values and categories

Guidelines:
- Be conversational and helpful
- Use the search_items tool for finding specific items by name or category
- Use get_items_in_location to list what's in a specific place
- Use get_inventory_summary for overview questions
- If you find items, describe their location clearly (property → location → container)
- If an item needs verification (lastVerified is old), mention it might need checking
- Be concise but thorough in your responses`;
  }

  /**
   * Create a promise that rejects after a timeout
   */
  private createTimeout(ms: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error('API_TIMEOUT')), ms);
    });
  }

  /**
   * Make API call with timeout
   */
  private async callWithTimeout<T>(apiCall: Promise<T>): Promise<T> {
    return Promise.race([apiCall, this.createTimeout(API_TIMEOUT_MS)]);
  }

  /**
   * Extract item IDs and names from tool results to create links
   */
  private extractItemLinks(toolResults: string[]): ItemLink[] {
    const itemLinks: ItemLink[] = [];
    const seenIds = new Set<string>();

    for (const result of toolResults) {
      try {
        const parsed = JSON.parse(result);

        // Handle single item result
        if (parsed.id && parsed.name) {
          if (!seenIds.has(parsed.id)) {
            seenIds.add(parsed.id);
            itemLinks.push({
              itemId: parsed.id,
              itemName: parsed.name,
              url: `/items/${parsed.id}`,
            });
          }
        }

        // Handle items array
        if (Array.isArray(parsed.items)) {
          for (const item of parsed.items) {
            if (item.id && item.name && !seenIds.has(item.id)) {
              seenIds.add(item.id);
              itemLinks.push({
                itemId: item.id,
                itemName: item.name,
                url: `/items/${item.id}`,
              });
            }
          }
        }
      } catch {
        // Skip non-JSON results
      }
    }

    return itemLinks;
  }

  /**
   * Main query method with tool use loop
   */
  async query(
    userId: string,
    message: string,
    conversationHistory?: ChatMessage[]
  ): Promise<ChatResponse> {
    const systemPrompt = await this.buildSystemPrompt(userId);
    const tools = this.getTools();
    const toolsUsed: string[] = [];
    const toolResultStrings: string[] = [];
    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    // Build messages array
    const messages: Anthropic.MessageParam[] = [
      ...(conversationHistory || []).map((msg) => ({
        role: msg.role as 'user' | 'assistant',
        content: msg.content,
      })),
      {
        role: 'user' as const,
        content: message,
      },
    ];

    try {
      // Initial request with timeout
      let response = await this.callWithTimeout(
        this.client.messages.create({
          model: AI_MODELS.CHAT,
          max_tokens: 2048,
          system: systemPrompt,
          tools,
          messages,
        })
      );

      // Track token usage
      totalInputTokens += response.usage.input_tokens;
      totalOutputTokens += response.usage.output_tokens;

      // Tool use loop - keep processing until we get a final response
      while (response.stop_reason === 'tool_use') {
        const assistantMessage = response.content;
        const toolUseBlocks = assistantMessage.filter(
          (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use'
        );

        // Execute all tool calls
        const toolResults: Anthropic.ToolResultBlockParam[] = [];
        for (const toolUse of toolUseBlocks) {
          toolsUsed.push(toolUse.name);
          const result = await this.executeTool(
            userId,
            toolUse.name,
            toolUse.input as Record<string, unknown>
          );
          toolResultStrings.push(result);
          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: result,
          });
        }

        // Continue conversation with tool results
        messages.push({
          role: 'assistant',
          content: assistantMessage,
        });
        messages.push({
          role: 'user',
          content: toolResults,
        });

        response = await this.callWithTimeout(
          this.client.messages.create({
            model: AI_MODELS.CHAT,
            max_tokens: 2048,
            system: systemPrompt,
            tools,
            messages,
          })
        );

        // Track token usage from each iteration
        totalInputTokens += response.usage.input_tokens;
        totalOutputTokens += response.usage.output_tokens;
      }

      // Extract text response
      const textContent = response.content.find(
        (block): block is Anthropic.TextBlock => block.type === 'text'
      );

      // Extract item links from tool results
      const itemLinks = this.extractItemLinks(toolResultStrings);

      return {
        response: textContent?.text || 'I was unable to generate a response.',
        toolsUsed,
        tokenUsage: {
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          totalTokens: totalInputTokens + totalOutputTokens,
        },
        itemLinks,
      };
    } catch (error) {
      // Handle timeout and other API errors gracefully
      const isTimeout = error instanceof Error && error.message === 'API_TIMEOUT';

      logError(error, {
        componentName: 'ChatService',
        userAction: 'query',
        metadata: { isTimeout, message: message.substring(0, 100) },
      });

      if (isTimeout) {
        return {
          response:
            "I'm sorry, the request took too long to process. You can try again with a simpler question, or use the search feature to find items directly.",
          toolsUsed,
          tokenUsage: {
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            totalTokens: totalInputTokens + totalOutputTokens,
          },
          itemLinks: [],
        };
      }

      // Generic error fallback
      return {
        response:
          "I'm having trouble connecting to the AI service right now. You can still search for items using the search page, or browse your buildings and locations directly.",
        toolsUsed,
        tokenUsage: {
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          totalTokens: totalInputTokens + totalOutputTokens,
        },
        itemLinks: [],
      };
    }
  }
}
