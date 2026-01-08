import Anthropic from '@anthropic-ai/sdk';
import { Database } from '@/db/client';
import { items, properties, locations, containers } from '@/db/schema';
import { eq, ilike, or, and } from 'drizzle-orm';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ToolResult {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
}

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
          'Search for items in the user\'s inventory by name, category, or description. Use this to find specific items or groups of items.',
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
        name: 'list_properties',
        description:
          'List all properties (homes, storage units, etc.) the user has registered.',
        input_schema: {
          type: 'object' as const,
          properties: {},
          required: [],
        },
      },
      {
        name: 'list_locations',
        description:
          'List all locations (rooms, areas) within a specific property.',
        input_schema: {
          type: 'object' as const,
          properties: {
            property_id: {
              type: 'string',
              description: 'The ID of the property to list locations for',
            },
          },
          required: ['property_id'],
        },
      },
      {
        name: 'list_containers',
        description:
          'List all containers (boxes, bins, cases) the user has, optionally filtered by property or location.',
        input_schema: {
          type: 'object' as const,
          properties: {
            property_id: {
              type: 'string',
              description: 'Optional property filter',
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
          'Get all items in a specific property, location, or container.',
        input_schema: {
          type: 'object' as const,
          properties: {
            property_id: {
              type: 'string',
              description: 'Property ID to filter by',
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
          'Get a summary of the user\'s entire inventory including total items, value, and breakdown by category/location.',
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
          return await this.toolSearchItems(userId, toolInput as { query: string; category?: string; state?: string; limit?: number });
        case 'get_item_details':
          return await this.toolGetItemDetails(userId, toolInput as { item_id: string });
        case 'list_properties':
          return await this.toolListProperties(userId);
        case 'list_locations':
          return await this.toolListLocations(userId, toolInput as { property_id: string });
        case 'list_containers':
          return await this.toolListContainers(userId, toolInput as { property_id?: string; location_id?: string });
        case 'get_items_in_location':
          return await this.toolGetItemsInLocation(userId, toolInput as { property_id?: string; location_id?: string; container_id?: string });
        case 'get_inventory_summary':
          return await this.toolGetInventorySummary(userId);
        default:
          return JSON.stringify({ error: `Unknown tool: ${toolName}` });
      }
    } catch (error) {
      console.error(`Tool execution error for ${toolName}:`, error);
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
        currentProperty: true,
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
        property: item.currentProperty?.name,
        location: item.currentLocation?.name,
        container: item.currentContainer?.name,
        lastVerified: item.lastVerifiedAt,
      })),
    });
  }

  /**
   * Tool: Get item details
   */
  private async toolGetItemDetails(
    userId: string,
    input: { item_id: string }
  ): Promise<string> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, input.item_id), eq(items.userId, userId)),
      with: {
        currentProperty: true,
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
      property: item.currentProperty
        ? { id: item.currentProperty.id, name: item.currentProperty.name }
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
   * Tool: List properties
   */
  private async toolListProperties(userId: string): Promise<string> {
    const userProperties = await this.db.query.properties.findMany({
      where: eq(properties.userId, userId),
    });

    return JSON.stringify({
      properties: userProperties.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        address: p.address,
        monthlyCost: p.monthlyCost,
      })),
    });
  }

  /**
   * Tool: List locations in a property
   */
  private async toolListLocations(
    userId: string,
    input: { property_id: string }
  ): Promise<string> {
    // Verify property belongs to user
    const property = await this.db.query.properties.findFirst({
      where: and(eq(properties.id, input.property_id), eq(properties.userId, userId)),
    });

    if (!property) {
      return JSON.stringify({ error: 'Property not found' });
    }

    const propertyLocations = await this.db.query.locations.findMany({
      where: eq(locations.propertyId, input.property_id),
    });

    return JSON.stringify({
      property: property.name,
      locations: propertyLocations.map((l) => ({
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
    input: { property_id?: string; location_id?: string }
  ): Promise<string> {
    const whereConditions = [eq(containers.userId, userId)];

    if (input.property_id) {
      whereConditions.push(eq(containers.currentPropertyId, input.property_id));
    }
    if (input.location_id) {
      whereConditions.push(eq(containers.currentLocationId, input.location_id));
    }

    const userContainers = await this.db.query.containers.findMany({
      where: and(...whereConditions),
      with: {
        currentProperty: true,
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
        property: c.currentProperty?.name,
        location: c.currentLocation?.name,
      })),
    });
  }

  /**
   * Tool: Get items in a specific location
   */
  private async toolGetItemsInLocation(
    userId: string,
    input: { property_id?: string; location_id?: string; container_id?: string }
  ): Promise<string> {
    const whereConditions = [eq(items.userId, userId)];

    if (input.property_id) {
      whereConditions.push(eq(items.currentPropertyId, input.property_id));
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
        currentProperty: true,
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

    const allProperties = await this.db.query.properties.findMany({
      where: eq(properties.userId, userId),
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
      totalProperties: allProperties.length,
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

    const propertyCount = await this.db.query.properties.findMany({
      where: eq(properties.userId, userId),
      columns: { id: true, name: true },
    });

    const propertyNames = propertyCount.map((p) => p.name).join(', ');

    return `You are a helpful assistant for a personal possession inventory app. You help users find items, understand where their belongings are, and manage their inventory.

The user has:
- ${itemCount.length} items in their inventory
- ${propertyCount.length} properties${propertyNames ? ` (${propertyNames})` : ''}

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
   * Main query method with tool use loop
   */
  async query(
    userId: string,
    message: string,
    conversationHistory?: ChatMessage[]
  ): Promise<{
    response: string;
    toolsUsed: string[];
  }> {
    const systemPrompt = await this.buildSystemPrompt(userId);
    const tools = this.getTools();
    const toolsUsed: string[] = [];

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

    // Initial request
    let response = await this.client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 2048,
      system: systemPrompt,
      tools,
      messages,
    });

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

      response = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        system: systemPrompt,
        tools,
        messages,
      });
    }

    // Extract text response
    const textContent = response.content.find(
      (block): block is Anthropic.TextBlock => block.type === 'text'
    );

    return {
      response: textContent?.text || 'I was unable to generate a response.',
      toolsUsed,
    };
  }
}
