#!/usr/bin/env node

/**
 * MCP Server for Possessions App (INT-003)
 *
 * Enables Claude Desktop and other MCP clients to interact with the inventory system.
 *
 * Tools provided:
 * - search: Search for items by query
 * - getItem: Get details of a specific item
 * - listByArea: List items in a location/area/container
 * - generateReport: Generate inventory summaries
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
import { items, locations } from '@/db/schema';
import { eq, and, desc, sql, gte, isNull } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';
import { getItem, getPlace, listPlaces } from '@/domain';
import { DomainError } from '@/domain/errors';
import { SearchService } from '@/services/search';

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

The user has granted you read access to their inventory. Use the search and listing tools
to help them find items and understand their inventory.
    `.trim(),
  }
);

const liveItems = and(eq(items.userId, userId), isNull(items.deletedAt));

const json = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }],
});

/** Domain errors (NOT_FOUND for absent, deleted or foreign IDs) become tool errors. */
function toolError(error: unknown, action: string) {
  if (error instanceof DomainError) {
    return { content: [{ type: 'text' as const, text: error.message }], isError: true };
  }
  logError(error, { componentName: 'MCP Server', userAction: action, userId: userId! });
  return { content: [{ type: 'text' as const, text: `Error: ${action} failed` }], isError: true };
}

// ============================================================================
// Tool: search
// ============================================================================
server.registerTool(
  'search',
  {
    description:
      'Search for items in the inventory by name, category, or notes. Returns matching items with their place IDs.',
    inputSchema: z.object({
      query: z.string().describe('Search query (name, category, or notes)'),
      limit: z
        .number()
        .optional()
        .default(20)
        .describe('Maximum number of results (default 20, max 100)'),
      category: z.string().optional().describe('Filter by category'),
      state: z
        .enum(['ACTIVE', 'LOANED', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'])
        .optional()
        .describe('Filter by item state'),
    }),
  },
  async (args) => {
    if (!checkRateLimit('search')) return rateLimitResponse('search');
    try {
      const results = await new SearchService(db).searchItems(userId!, args.query, {
        limit: args.limit,
        includeState: args.state ? [args.state] : undefined,
        filters: args.category ? { category: args.category } : undefined,
      });
      return json({ count: results.length, query: args.query, items: results });
    } catch (error) {
      return toolError(error, 'search');
    }
  }
);

// ============================================================================
// Tool: getItem
// ============================================================================
server.registerTool(
  'getItem',
  {
    description: 'Get an item by ID: all fields, its place path and its files.',
    inputSchema: z.object({
      itemId: z.string().describe('The ID of the item to retrieve'),
    }),
  },
  async (args) => {
    if (!checkRateLimit('getItem')) return rateLimitResponse('getItem');
    try {
      return json(await getItem(userId!, args.itemId));
    } catch (error) {
      return toolError(error, 'getItem');
    }
  }
);

// ============================================================================
// Tool: listByArea
// ============================================================================
server.registerTool(
  'listByArea',
  {
    description:
      'List a place (location, area or container) with its child places and the items directly in it. With no placeId, returns the whole place tree with item counts.',
    inputSchema: z.object({
      placeId: z.string().optional().describe('A location, area or container ID'),
    }),
  },
  async (args) => {
    if (!checkRateLimit('listByArea')) return rateLimitResponse('listByArea');
    try {
      return json(args.placeId ? await getPlace(userId!, args.placeId) : await listPlaces(userId!));
    } catch (error) {
      return toolError(error, 'listByArea');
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
            .where(liveItems);

          const totalValue = await db
            .select({ sum: sql<string>`COALESCE(SUM(${items.value}), 0)` })
            .from(items)
            .where(liveItems);

          const byState = await db
            .select({
              state: items.state,
              count: sql<number>`count(*)`,
            })
            .from(items)
            .where(liveItems)
            .groupBy(items.state);

          const locationCount = await db
            .select({ count: sql<number>`count(*)` })
            .from(locations)
            .where(and(eq(locations.userId, userId!), isNull(locations.deletedAt)));

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'summary',
                    totalItems: Number(totalCount[0]?.count ?? 0),
                    totalValue: Number(totalValue[0]?.sum ?? 0),
                    totalLocations: Number(locationCount[0]?.count ?? 0),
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
            .where(liveItems)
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
          const byLocation = await db
            .select({
              locationId: items.currentLocationId,
              locationName: locations.name,
              count: sql<number>`count(*)`,
              totalValue: sql<string>`COALESCE(SUM(${items.value}), 0)`,
            })
            .from(items)
            .leftJoin(locations, eq(items.currentLocationId, locations.id))
            .where(liveItems)
            .groupBy(items.currentLocationId, locations.name)
            .orderBy(sql`count(*) DESC`);

          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(
                  {
                    reportType: 'byLocation',
                    locations: byLocation.map((l) => ({
                      locationId: l.locationId,
                      locationName: l.locationName ?? 'Unknown',
                      count: Number(l.count),
                      totalValue: Number(l.totalValue),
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
            .where(liveItems)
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
              locationId: items.currentLocationId,
            })
            .from(items)
            .where(
              and(liveItems, gte(items.value, String(threshold)))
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
