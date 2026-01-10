#!/usr/bin/env node

/**
 * MCP Server for Possessions App (INT-003)
 *
 * Enables Claude Desktop and other MCP clients to interact with the inventory system.
 *
 * Tools provided:
 * - search: Search for items by query
 * - getItem: Get details of a specific item
 * - listByLocation: List items in a building/location/container
 * - generateReport: Generate inventory summaries
 * - requestAdd: Request to add a new item (creates pending action)
 * - requestMove: Request to move an item (creates pending action)
 *
 * Usage:
 *   npm run mcp:server
 *
 * Or in Claude Desktop config:
 *   {
 *     "mcpServers": {
 *       "possessions": {
 *         "command": "node",
 *         "args": ["path/to/dist/mcp/server.js"],
 *         "env": {
 *           "DATABASE_URL": "...",
 *           "POSSESSIONS_USER_ID": "..."
 *         }
 *       }
 *     }
 *   }
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { db } from '@/db/client';
import { items, buildings, locations, containers, pendingActions } from '@/db/schema';
import { eq, and, desc, sql, gte } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';

// ============================================================================
// Rate Limiting
// ============================================================================

interface RateLimitState {
  requests: number[];
  lastCleanup: number;
}

const rateLimiters: Map<string, RateLimitState> = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute window
const MAX_REQUESTS_PER_MINUTE = 100;

/**
 * Check if a tool request should be rate limited.
 * Implements sliding window rate limiting with 100 requests per minute.
 */
function checkRateLimit(toolName: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  // Get or create rate limit state for this tool
  let state = rateLimiters.get(toolName);
  if (!state) {
    state = { requests: [], lastCleanup: now };
    rateLimiters.set(toolName, state);
  }

  // Clean up old entries periodically (every 10 seconds)
  if (now - state.lastCleanup > 10000) {
    state.requests = state.requests.filter((t) => t > windowStart);
    state.lastCleanup = now;
  }

  // Count requests in current window
  const recentRequests = state.requests.filter((t) => t > windowStart).length;

  // Check if over limit
  if (recentRequests >= MAX_REQUESTS_PER_MINUTE) {
    return false; // Rate limited
  }

  // Add this request
  state.requests.push(now);
  return true; // Allowed
}

/**
 * Create rate-limited error response
 */
function rateLimitResponse(toolName: string) {
  return {
    content: [
      {
        type: 'text' as const,
        text: `Rate limit exceeded for ${toolName}. Please wait before making more requests. Limit: ${MAX_REQUESTS_PER_MINUTE} requests per minute.`,
      },
    ],
    isError: true,
  };
}

// Get user ID from environment
const userId = process.env.POSSESSIONS_USER_ID;

if (!userId) {
  console.error('Error: POSSESSIONS_USER_ID environment variable is required');
  process.exit(1);
}

// Initialize MCP server
const server = new McpServer(
  {
    name: 'possessions',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
    instructions: `
This MCP server provides access to a personal inventory management system.

You can search for items, get item details, list items by location, and generate reports.
For modifications (adding or moving items), you can create pending actions that the user
must confirm in the app before they are executed.

The user has granted you read access to their inventory. Use the search and listing tools
to help them find items and understand their inventory. For modifications, use requestAdd
or requestMove to queue changes for user approval.
    `.trim(),
  }
);

// ============================================================================
// Tool: search
// ============================================================================
server.registerTool(
  'search',
  {
    description:
      'Search for items in the inventory by name, category, or notes. Returns matching items with their locations.',
    inputSchema: z.object({
      query: z.string().describe('Search query (name, category, or notes)'),
      limit: z
        .number()
        .optional()
        .default(20)
        .describe('Maximum number of results (default 20, max 100)'),
      category: z.string().optional().describe('Filter by category'),
      state: z
        .enum([
          'ACTIVE',
          'PACKED',
          'IN_TRANSIT',
          'STORED',
          'LOANED',
          'LISTED',
          'SOLD',
          'DONATED',
          'DISPOSED',
          'UNKNOWN',
        ])
        .optional()
        .describe('Filter by item state'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('search')) {
      return rateLimitResponse('search');
    }

    try {
      const { query, limit = 20, category, state } = args;
      const actualLimit = Math.min(Math.max(1, limit), 100);

      // Build search conditions
      const conditions = [eq(items.userId, userId!)];

      if (category) {
        conditions.push(eq(items.category, category));
      }

      if (state) {
        conditions.push(eq(items.state, state));
      }

      // Get items with fuzzy matching via ILIKE
      const searchPattern = `%${query}%`;
      const results = await db
        .select({
          id: items.id,
          name: items.name,
          category: items.category,
          state: items.state,
          value: items.value,
          notes: items.notes,
          buildingId: items.currentBuildingId,
          locationId: items.currentLocationId,
          containerId: items.currentContainerId,
          images: items.images,
          createdAt: items.createdAt,
          updatedAt: items.updatedAt,
        })
        .from(items)
        .where(
          and(
            ...conditions,
            sql`(
              ${items.name} ILIKE ${searchPattern} OR
              ${items.category} ILIKE ${searchPattern} OR
              ${items.notes} ILIKE ${searchPattern} OR
              ${items.description} ILIKE ${searchPattern}
            )`
          )
        )
        .orderBy(desc(items.updatedAt))
        .limit(actualLimit);

      // Get location names for results
      const resultWithLocations = await Promise.all(
        results.map(async (item) => {
          let buildingName: string | null = null;
          let locationName: string | null = null;
          let containerName: string | null = null;

          if (item.buildingId) {
            const [building] = await db
              .select({ name: buildings.name })
              .from(buildings)
              .where(eq(buildings.id, item.buildingId))
              .limit(1);
            buildingName = building?.name ?? null;
          }

          if (item.locationId) {
            const [location] = await db
              .select({ name: locations.name })
              .from(locations)
              .where(eq(locations.id, item.locationId))
              .limit(1);
            locationName = location?.name ?? null;
          }

          if (item.containerId) {
            const [container] = await db
              .select({ name: containers.name })
              .from(containers)
              .where(eq(containers.id, item.containerId))
              .limit(1);
            containerName = container?.name ?? null;
          }

          return {
            ...item,
            buildingName,
            locationName,
            containerName,
            location: [buildingName, locationName, containerName]
              .filter(Boolean)
              .join(' > '),
          };
        })
      );

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                count: resultWithLocations.length,
                query,
                items: resultWithLocations,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'search',
        userId: userId!,
      });
      return {
        content: [{ type: 'text' as const, text: `Error searching items: ${error}` }],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Tool: getItem
// ============================================================================
server.registerTool(
  'getItem',
  {
    description: 'Get detailed information about a specific item by ID.',
    inputSchema: z.object({
      itemId: z.string().uuid().describe('The ID of the item to retrieve'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('getItem')) {
      return rateLimitResponse('getItem');
    }

    try {
      const { itemId } = args;

      const [item] = await db
        .select()
        .from(items)
        .where(and(eq(items.id, itemId), eq(items.userId, userId!)))
        .limit(1);

      if (!item) {
        return {
          content: [{ type: 'text' as const, text: 'Item not found' }],
          isError: true,
        };
      }

      // Get location details
      let buildingName: string | null = null;
      let locationName: string | null = null;
      let containerName: string | null = null;

      if (item.currentBuildingId) {
        const [building] = await db
          .select({ name: buildings.name })
          .from(buildings)
          .where(eq(buildings.id, item.currentBuildingId))
          .limit(1);
        buildingName = building?.name ?? null;
      }

      if (item.currentLocationId) {
        const [location] = await db
          .select({ name: locations.name })
          .from(locations)
          .where(eq(locations.id, item.currentLocationId))
          .limit(1);
        locationName = location?.name ?? null;
      }

      if (item.currentContainerId) {
        const [container] = await db
          .select({ name: containers.name })
          .from(containers)
          .where(eq(containers.id, item.currentContainerId))
          .limit(1);
        containerName = container?.name ?? null;
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                ...item,
                buildingName,
                locationName,
                containerName,
                location: [buildingName, locationName, containerName]
                  .filter(Boolean)
                  .join(' > '),
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'getItem',
        userId: userId!,
        metadata: { itemId: args.itemId },
      });
      return {
        content: [{ type: 'text' as const, text: `Error getting item: ${error}` }],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Tool: listByLocation
// ============================================================================
server.registerTool(
  'listByLocation',
  {
    description:
      'List all items in a specific building, location, or container. Use this to browse inventory by physical location.',
    inputSchema: z.object({
      buildingId: z.string().uuid().optional().describe('Filter by building ID'),
      locationId: z.string().uuid().optional().describe('Filter by location ID'),
      containerId: z.string().uuid().optional().describe('Filter by container ID'),
      includeEmpty: z
        .boolean()
        .optional()
        .default(false)
        .describe('Include empty locations/containers'),
      limit: z
        .number()
        .optional()
        .default(50)
        .describe('Maximum number of items (default 50)'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('listByLocation')) {
      return rateLimitResponse('listByLocation');
    }

    try {
      const { buildingId, locationId, containerId, limit = 50 } = args;
      const actualLimit = Math.min(Math.max(1, limit), 200);

      // Build conditions
      const conditions = [eq(items.userId, userId!)];

      if (containerId) {
        conditions.push(eq(items.currentContainerId, containerId));
      } else if (locationId) {
        conditions.push(eq(items.currentLocationId, locationId));
      } else if (buildingId) {
        conditions.push(eq(items.currentBuildingId, buildingId));
      }

      // Get items at the specified location
      const itemsList = await db
        .select({
          id: items.id,
          name: items.name,
          category: items.category,
          state: items.state,
          value: items.value,
          containerId: items.currentContainerId,
          locationId: items.currentLocationId,
        })
        .from(items)
        .where(and(...conditions))
        .orderBy(items.name)
        .limit(actualLimit);

      // Get location hierarchy info
      let buildingInfo = null;
      let locationInfo = null;
      let containerInfo = null;

      if (buildingId) {
        const [building] = await db
          .select({ id: buildings.id, name: buildings.name, type: buildings.type })
          .from(buildings)
          .where(eq(buildings.id, buildingId))
          .limit(1);
        buildingInfo = building;
      }

      if (locationId) {
        const [location] = await db
          .select({
            id: locations.id,
            name: locations.name,
            buildingId: locations.buildingId,
          })
          .from(locations)
          .where(eq(locations.id, locationId))
          .limit(1);
        locationInfo = location;
      }

      if (containerId) {
        const [container] = await db
          .select({
            id: containers.id,
            name: containers.name,
            isSealed: containers.isSealed,
            locationId: containers.currentLocationId,
          })
          .from(containers)
          .where(eq(containers.id, containerId))
          .limit(1);
        containerInfo = container;
      }

      // Get list of sub-locations and containers if browsing a building/location
      let subLocations: { id: string; name: string }[] = [];
      let subContainers: { id: string; name: string; isSealed: boolean }[] = [];

      if (buildingId && !locationId) {
        subLocations = await db
          .select({ id: locations.id, name: locations.name })
          .from(locations)
          .where(eq(locations.buildingId, buildingId))
          .orderBy(locations.name);
      }

      if (locationId && !containerId) {
        subContainers = await db
          .select({
            id: containers.id,
            name: containers.name,
            isSealed: containers.isSealed,
          })
          .from(containers)
          .where(eq(containers.currentLocationId, locationId))
          .orderBy(containers.name);
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                building: buildingInfo,
                location: locationInfo,
                container: containerInfo,
                subLocations,
                subContainers,
                itemCount: itemsList.length,
                items: itemsList,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'listByLocation',
        userId: userId!,
        metadata: args,
      });
      return {
        content: [{ type: 'text' as const, text: `Error listing items: ${error}` }],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Tool: generateReport
// ============================================================================
server.registerTool(
  'generateReport',
  {
    description:
      'Generate a summary report of the inventory. Can include item counts by category, location, or state, as well as total values.',
    inputSchema: z.object({
      type: z
        .enum(['summary', 'byCategory', 'byLocation', 'byState', 'highValue'])
        .describe('Type of report to generate'),
      minValue: z
        .number()
        .optional()
        .describe('Minimum value filter for highValue report'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('generateReport')) {
      return rateLimitResponse('generateReport');
    }

    try {
      const { type, minValue } = args;

      switch (type) {
        case 'summary': {
          // Overall inventory summary
          const totalCount = await db
            .select({ count: sql<number>`count(*)` })
            .from(items)
            .where(eq(items.userId, userId!));

          const totalValue = await db
            .select({ sum: sql<string>`COALESCE(SUM(${items.value}), 0)` })
            .from(items)
            .where(eq(items.userId, userId!));

          const byState = await db
            .select({
              state: items.state,
              count: sql<number>`count(*)`,
            })
            .from(items)
            .where(eq(items.userId, userId!))
            .groupBy(items.state);

          const buildingCount = await db
            .select({ count: sql<number>`count(*)` })
            .from(buildings)
            .where(eq(buildings.userId, userId!));

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'summary',
                    totalItems: Number(totalCount[0]?.count ?? 0),
                    totalValue: Number(totalValue[0]?.sum ?? 0),
                    totalBuildings: Number(buildingCount[0]?.count ?? 0),
                    itemsByState: byState.map((s) => ({
                      state: s.state,
                      count: Number(s.count),
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        case 'byCategory': {
          const byCategory = await db
            .select({
              category: items.category,
              count: sql<number>`count(*)`,
              totalValue: sql<string>`COALESCE(SUM(${items.value}), 0)`,
            })
            .from(items)
            .where(eq(items.userId, userId!))
            .groupBy(items.category)
            .orderBy(sql`count(*) DESC`);

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'byCategory',
                    categories: byCategory.map((c) => ({
                      category: c.category ?? 'Uncategorized',
                      count: Number(c.count),
                      totalValue: Number(c.totalValue),
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        case 'byLocation': {
          const byBuilding = await db
            .select({
              buildingId: items.currentBuildingId,
              buildingName: buildings.name,
              count: sql<number>`count(*)`,
              totalValue: sql<string>`COALESCE(SUM(${items.value}), 0)`,
            })
            .from(items)
            .leftJoin(buildings, eq(items.currentBuildingId, buildings.id))
            .where(eq(items.userId, userId!))
            .groupBy(items.currentBuildingId, buildings.name)
            .orderBy(sql`count(*) DESC`);

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'byLocation',
                    locations: byBuilding.map((b) => ({
                      buildingId: b.buildingId,
                      buildingName: b.buildingName ?? 'Unknown',
                      count: Number(b.count),
                      totalValue: Number(b.totalValue),
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        case 'byState': {
          const byState = await db
            .select({
              state: items.state,
              count: sql<number>`count(*)`,
              totalValue: sql<string>`COALESCE(SUM(${items.value}), 0)`,
            })
            .from(items)
            .where(eq(items.userId, userId!))
            .groupBy(items.state)
            .orderBy(sql`count(*) DESC`);

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'byState',
                    states: byState.map((s) => ({
                      state: s.state ?? 'Unknown',
                      count: Number(s.count),
                      totalValue: Number(s.totalValue),
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        case 'highValue': {
          const threshold = minValue ?? 100;
          const highValueItems = await db
            .select({
              id: items.id,
              name: items.name,
              category: items.category,
              value: items.value,
              state: items.state,
              buildingId: items.currentBuildingId,
            })
            .from(items)
            .where(
              and(eq(items.userId, userId!), gte(items.value, String(threshold)))
            )
            .orderBy(desc(items.value))
            .limit(50);

          const totalHighValue = highValueItems.reduce(
            (sum, item) => sum + Number(item.value ?? 0),
            0
          );

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'highValue',
                    threshold,
                    count: highValueItems.length,
                    totalValue: totalHighValue,
                    items: highValueItems.map((item) => ({
                      id: item.id,
                      name: item.name,
                      category: item.category,
                      value: Number(item.value),
                      state: item.state,
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }

        default:
          return {
            content: [{ type: 'text' as const, text: 'Unknown report type' }],
            isError: true,
          };
      }
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'generateReport',
        userId: userId!,
        metadata: args,
      });
      return {
        content: [{ type: 'text' as const, text: `Error generating report: ${error}` }],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Tool: requestAdd
// ============================================================================
server.registerTool(
  'requestAdd',
  {
    description:
      'Request to add a new item to the inventory. Creates a pending action that the user must confirm in the app before the item is created.',
    inputSchema: z.object({
      name: z.string().describe('Name of the item to add'),
      category: z.string().optional().describe('Category of the item'),
      description: z.string().optional().describe('Description of the item'),
      buildingId: z.string().uuid().optional().describe('Building to place the item in'),
      locationId: z
        .string()
        .uuid()
        .optional()
        .describe('Location within building to place the item'),
      containerId: z.string().uuid().optional().describe('Container to place the item in'),
      notes: z.string().optional().describe('Notes about the item'),
      reason: z
        .string()
        .optional()
        .describe('Reason for adding this item (shown to user)'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('requestAdd')) {
      return rateLimitResponse('requestAdd');
    }

    try {
      const { name, category, description, buildingId, locationId, containerId, notes, reason } =
        args;

      // Calculate expiration (24 hours from now)
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Create pending action
      const [action] = await db
        .insert(pendingActions)
        .values({
          userId: userId!,
          actionType: 'ADD_ITEM',
          data: {
            name,
            category,
            description,
            buildingId,
            locationId,
            containerId,
            notes,
          },
          agentMessage:
            reason ?? `Agent requested to add item: ${name}`,
          expiresAt,
        })
        .returning();

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                success: true,
                message: 'Pending action created. User must confirm in the app.',
                pendingActionId: action.id,
                expiresAt: action.expiresAt.toISOString(),
                data: {
                  name,
                  category,
                  buildingId,
                  locationId,
                  containerId,
                },
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'requestAdd',
        userId: userId!,
        metadata: args,
      });
      return {
        content: [
          { type: 'text' as const, text: `Error creating pending action: ${error}` },
        ],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Tool: requestMove
// ============================================================================
server.registerTool(
  'requestMove',
  {
    description:
      'Request to move an item to a different location. Creates a pending action that the user must confirm in the app before the item is moved.',
    inputSchema: z.object({
      itemId: z.string().uuid().describe('ID of the item to move'),
      toBuildingId: z.string().uuid().describe('Destination building ID'),
      toLocationId: z.string().uuid().optional().describe('Destination location ID'),
      toContainerId: z.string().uuid().optional().describe('Destination container ID'),
      reason: z
        .string()
        .optional()
        .describe('Reason for moving this item (shown to user)'),
    }),
  },
  async (args) => {
    // Rate limit check
    if (!checkRateLimit('requestMove')) {
      return rateLimitResponse('requestMove');
    }

    try {
      const { itemId, toBuildingId, toLocationId, toContainerId, reason } = args;

      // Get the current item to verify it exists and capture current location
      const [item] = await db
        .select({
          id: items.id,
          name: items.name,
          currentBuildingId: items.currentBuildingId,
          currentLocationId: items.currentLocationId,
          currentContainerId: items.currentContainerId,
        })
        .from(items)
        .where(and(eq(items.id, itemId), eq(items.userId, userId!)))
        .limit(1);

      if (!item) {
        return {
          content: [
            { type: 'text' as const, text: 'Item not found or not owned by user' },
          ],
          isError: true,
        };
      }

      // Calculate expiration (24 hours from now)
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Create pending action
      const [action] = await db
        .insert(pendingActions)
        .values({
          userId: userId!,
          actionType: 'MOVE_ITEM',
          data: {
            itemId,
            itemName: item.name,
            fromBuildingId: item.currentBuildingId ?? undefined,
            fromLocationId: item.currentLocationId ?? undefined,
            fromContainerId: item.currentContainerId ?? undefined,
            toBuildingId,
            toLocationId,
            toContainerId,
            reason,
          },
          agentMessage:
            reason ?? `Agent requested to move item: ${item.name}`,
          expiresAt,
        })
        .returning();

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              {
                success: true,
                message: 'Pending action created. User must confirm in the app.',
                pendingActionId: action.id,
                expiresAt: action.expiresAt.toISOString(),
                data: {
                  itemId,
                  itemName: item.name,
                  fromBuildingId: item.currentBuildingId,
                  toBuildingId,
                  toLocationId,
                  toContainerId,
                },
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      logError(error, {
        componentName: 'MCP Server',
        userAction: 'requestMove',
        userId: userId!,
        metadata: args,
      });
      return {
        content: [
          { type: 'text' as const, text: `Error creating pending action: ${error}` },
        ],
        isError: true,
      };
    }
  }
);

// ============================================================================
// Start server
// ============================================================================
async function main() {
  try {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    logWarning('MCP Server started', {
      componentName: 'MCP Server',
      metadata: { userId },
    });
  } catch (error) {
    logError(error, {
      componentName: 'MCP Server',
      userAction: 'startup',
    });
    process.exit(1);
  }
}

main();
