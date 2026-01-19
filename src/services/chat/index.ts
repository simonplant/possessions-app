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
   * AI-FIND-001: Enhanced descriptions for better fuzzy matching
   */
  private getTools(): Anthropic.Tool[] {
    return [
      {
        name: 'search_items',
        description:
          "Search for items in the user's inventory by name, category, description, or fuzzy terms. Use this to find specific items or groups of items. Supports fuzzy queries like 'blue thing', 'kitchen appliance', 'that expensive item'. The query searches across name, description, and category fields. Response includes locationPath (e.g., 'Home → Office → Desk drawer') and imageUrl for visual confirmation.",
        input_schema: {
          type: 'object' as const,
          properties: {
            query: {
              type: 'string',
              description:
                'Search query - can be item name, category, description, color, or vague description like "blue thing" or "kitchen gadget"',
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
          'Get detailed information about a specific item including its full location path (building → room → container), photo URL for visual confirmation, value, and verification status.',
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
        description:
          'Get all items in a specific building, room/location, or container. Use for questions like "What\'s in the garage?" or "What\'s in that box?". Returns items with their full location paths for context.',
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
   * Format location path as "Building → Location → Container"
   * AI-FIND-001: Provides clear location hierarchy for conversational answers
   */
  private formatLocationPath(
    building?: { name: string } | null,
    location?: { name: string } | null,
    container?: { name: string } | null
  ): string {
    const parts: string[] = [];
    if (building?.name) parts.push(building.name);
    if (location?.name) parts.push(location.name);
    if (container?.name) parts.push(container.name);
    return parts.length > 0 ? parts.join(' → ') : 'Unknown location';
  }

  /**
   * Tool: Search items by query
   * AI-FIND-001: Enhanced to include photos and formatted location paths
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
        description: item.description,
        state: item.state,
        value: item.value,
        // AI-FIND-001: Include full location path for direct answers
        locationPath: this.formatLocationPath(
          item.currentBuilding,
          item.currentLocation,
          item.currentContainer
        ),
        building: item.currentBuilding?.name,
        location: item.currentLocation?.name,
        container: item.currentContainer?.name,
        // AI-FIND-001: Include first photo URL for visual confirmation
        imageUrl: item.images && item.images.length > 0 ? item.images[0] : null,
        hasPhoto: item.images && item.images.length > 0,
        lastVerified: item.lastVerifiedAt,
      })),
    });
  }

  /**
   * Tool: Get item details
   * AI-FIND-001: Enhanced to include formatted location path and primary photo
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
      // AI-FIND-001: Include formatted location path for direct answers
      locationPath: this.formatLocationPath(
        item.currentBuilding,
        item.currentLocation,
        item.currentContainer
      ),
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
      // AI-FIND-001: Include primary photo URL for visual confirmation
      imageUrl: item.images && item.images.length > 0 ? item.images[0] : null,
      hasPhoto: item.images && item.images.length > 0,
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
   * AI-FIND-001: Enhanced to include location paths and photos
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
        description: item.description,
        state: item.state,
        value: item.value,
        // AI-FIND-001: Include full location path for context
        locationPath: this.formatLocationPath(
          item.currentBuilding,
          item.currentLocation,
          item.currentContainer
        ),
        container: item.currentContainer?.name,
        // AI-FIND-001: Include photo URL for visual confirmation
        imageUrl: item.images && item.images.length > 0 ? item.images[0] : null,
        hasPhoto: item.images && item.images.length > 0,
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
   * AI-FIND-001: Enhanced for conversational search with direct answers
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

    return `You are a helpful assistant for a personal possession inventory app. Your job is to give DIRECT ANSWERS to questions about the user's possessions.

The user has:
- ${itemCount.length} items in their inventory
- ${buildingCount.length} buildings${buildingNames ? ` (${buildingNames})` : ''}

## Response Style: DIRECT ANSWERS

When users ask "Where's my [item]?", respond with the DIRECT LOCATION:
- GOOD: "Your passport is in the Office → Desk drawer"
- BAD: "I found 1 result matching 'passport'. The item is located in..."

When users describe items vaguely ("that blue thing", "the kitchen appliance I bought last month"), use fuzzy matching:
- Search by color, description, category, and purchase date
- If multiple matches, list them briefly with locations

When users ask "What's in [location]?", list items directly:
- GOOD: "In the Garage, you have: Toolbox, Bicycle, Holiday decorations (3 boxes)"
- BAD: "I searched for items in the garage and found..."

## Key Guidelines

1. **Direct answers first** - State the answer immediately, then add details
2. **Include photos** - If an item has a photo (check imageUrl field), mention "I can show you a photo" so the user knows visual confirmation is available
3. **Location paths** - Always show full path: Building → Location → Container (if applicable)
4. **Fuzzy matching** - Handle vague descriptions by searching description, category, and attributes
5. **Be concise** - 1-3 sentences for simple queries, bullet lists for multiple items
6. **Verification notes** - Only mention if lastVerifiedAt is very old (>6 months)

## Available Tools
- search_items: Find items by name, category, description, color, or fuzzy terms
- get_item_details: Get full details including photo and exact location
- list_buildings: See all properties
- list_locations: See rooms/areas in a building
- get_items_in_location: List everything in a building, room, or container
- get_inventory_summary: Overview stats about the inventory`;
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
