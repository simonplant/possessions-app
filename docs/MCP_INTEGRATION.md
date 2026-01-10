# MCP Integration Guide

This document describes how to integrate the Possessions App with Claude Desktop and other MCP-compatible clients using the Model Context Protocol (MCP).

## Overview

The Possessions MCP Server provides Claude with access to your personal inventory system. It enables AI-powered queries and controlled modifications through a permission-based workflow.

**Capabilities:**
- Search items by name, category, or notes
- Get detailed item information
- Browse inventory by location hierarchy
- Generate inventory reports
- Request item additions (requires user approval)
- Request item moves (requires user approval)

## Setup

### Prerequisites

1. Node.js 18+ installed
2. Possessions App configured with PostgreSQL database
3. A valid user account in the system

### Claude Desktop Configuration

Add the following to your Claude Desktop configuration file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "possessions": {
      "command": "node",
      "args": ["/path/to/possessions-app/dist/mcp/server.js"],
      "env": {
        "DATABASE_URL": "postgres://user:pass@localhost:5432/possessions",
        "POSSESSIONS_USER_ID": "your-user-id-here"
      }
    }
  }
}
```

For development, you can run the server directly with tsx:

```json
{
  "mcpServers": {
    "possessions": {
      "command": "npx",
      "args": ["tsx", "/path/to/possessions-app/src/mcp/server.ts"],
      "env": {
        "DATABASE_URL": "postgres://user:pass@localhost:5432/possessions",
        "POSSESSIONS_USER_ID": "your-user-id-here"
      }
    }
  }
}
```

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `POSSESSIONS_USER_ID` | Yes | UUID of the user whose inventory to access |

### Running the Server

```bash
# Development mode
npm run mcp:server

# Or with custom env file
POSSESSIONS_USER_ID=your-user-id npm run mcp:server
```

## Tools Reference

### search

Search for items by name, category, or notes.

**Parameters:**
- `query` (required): Search query string
- `limit` (optional): Maximum results (default: 20, max: 100)
- `category` (optional): Filter by category
- `state` (optional): Filter by item state (ACTIVE, PACKED, IN_TRANSIT, STORED, LOANED, LISTED, SOLD, DONATED, DISPOSED, UNKNOWN)

**Example:**
```
Search for "camera" in Electronics
```

**Response:**
```json
{
  "count": 1,
  "query": "camera",
  "items": [
    {
      "id": "uuid",
      "name": "Canon Camera",
      "category": "Electronics",
      "state": "ACTIVE",
      "value": "1299.99",
      "location": "Home > Living Room > Storage Box A"
    }
  ]
}
```

### getItem

Get detailed information about a specific item.

**Parameters:**
- `itemId` (required): UUID of the item

**Example:**
```
Get details for item abc123
```

**Response:**
```json
{
  "id": "uuid",
  "name": "Canon Camera",
  "category": "Electronics",
  "description": "DSLR camera for photography",
  "notes": "Family photos",
  "state": "ACTIVE",
  "value": "1299.99",
  "images": ["camera.jpg"],
  "buildingName": "Home",
  "locationName": "Living Room",
  "containerName": "Storage Box A",
  "location": "Home > Living Room > Storage Box A",
  "createdAt": "2024-01-08T00:00:00.000Z",
  "updatedAt": "2024-01-08T00:00:00.000Z"
}
```

### listByLocation

Browse items by building, location, or container.

**Parameters:**
- `buildingId` (optional): UUID of building to filter by
- `locationId` (optional): UUID of location to filter by
- `containerId` (optional): UUID of container to filter by
- `limit` (optional): Maximum items (default: 50, max: 200)
- `includeEmpty` (optional): Include empty locations (default: false)

**Example:**
```
List items in the Living Room
```

**Response:**
```json
{
  "building": { "id": "uuid", "name": "Home", "type": "HOUSE" },
  "location": { "id": "uuid", "name": "Living Room" },
  "container": null,
  "subLocations": [],
  "subContainers": [
    { "id": "uuid", "name": "Storage Box A", "state": "OPEN" }
  ],
  "itemCount": 5,
  "items": [
    {
      "id": "uuid",
      "name": "Blue Sofa",
      "category": "Furniture",
      "state": "ACTIVE",
      "value": "599.99"
    }
  ]
}
```

### generateReport

Generate inventory summary reports.

**Parameters:**
- `type` (required): Report type (summary, byCategory, byLocation, byState, highValue)
- `minValue` (optional): Minimum value filter for highValue report (default: 100)

**Report Types:**

| Type | Description |
|------|-------------|
| `summary` | Overall inventory statistics |
| `byCategory` | Items grouped by category |
| `byLocation` | Items grouped by building |
| `byState` | Items grouped by state |
| `highValue` | Items above minimum value threshold |

**Example:**
```
Generate a summary report of my inventory
```

**Response (summary):**
```json
{
  "reportType": "summary",
  "totalItems": 150,
  "totalValue": 25000.00,
  "totalBuildings": 3,
  "itemsByState": [
    { "state": "ACTIVE", "count": 120 },
    { "state": "STORED", "count": 25 },
    { "state": "PACKED", "count": 5 }
  ]
}
```

### requestAdd

Request to add a new item. Creates a pending action that requires user approval in the app.

**Parameters:**
- `name` (required): Name of the item
- `category` (optional): Category
- `description` (optional): Description
- `buildingId` (optional): UUID of building
- `locationId` (optional): UUID of location
- `containerId` (optional): UUID of container
- `notes` (optional): Notes about the item
- `reason` (optional): Reason for adding (shown to user)

**Example:**
```
Add a new "Standing Desk" to my Home Office
```

**Response:**
```json
{
  "success": true,
  "message": "Pending action created. User must confirm in the app.",
  "pendingActionId": "uuid",
  "expiresAt": "2024-01-16T00:00:00.000Z",
  "data": {
    "name": "Standing Desk",
    "category": "Furniture",
    "buildingId": "uuid"
  }
}
```

### requestMove

Request to move an item to a new location. Creates a pending action that requires user approval.

**Parameters:**
- `itemId` (required): UUID of item to move
- `toBuildingId` (required): UUID of destination building
- `toLocationId` (optional): UUID of destination location
- `toContainerId` (optional): UUID of destination container
- `reason` (optional): Reason for moving (shown to user)

**Example:**
```
Move the Canon Camera to the Storage Unit
```

**Response:**
```json
{
  "success": true,
  "message": "Pending action created. User must confirm in the app.",
  "pendingActionId": "uuid",
  "expiresAt": "2024-01-16T00:00:00.000Z",
  "data": {
    "itemId": "uuid",
    "itemName": "Canon Camera",
    "fromBuildingId": "uuid",
    "toBuildingId": "uuid"
  }
}
```

## Pending Actions

When Claude requests modifications (requestAdd or requestMove), a pending action is created with:

- **24-hour expiration**: Actions must be approved within 24 hours
- **User approval required**: The user must explicitly approve in the app
- **Full context**: The action includes all relevant details and the agent's reason

### Approval Workflow

1. Claude calls requestAdd or requestMove
2. Pending action is created in the database
3. User sees notification in the app
4. User reviews the request with full details
5. User approves or rejects
6. If approved, the action is executed

### Pending Action Statuses

| Status | Description |
|--------|-------------|
| `PENDING` | Awaiting user review |
| `APPROVED` | User approved, ready for execution |
| `REJECTED` | User rejected the request |
| `EXPIRED` | 24-hour window passed |
| `EXECUTED` | Action was successfully completed |

## Security Considerations

### User Isolation

The MCP server only accesses data belonging to the user specified by `POSSESSIONS_USER_ID`. All queries are automatically filtered by user ID.

### Read vs Write Operations

- **Read operations** (search, getItem, listByLocation, generateReport): Immediate access to inventory data
- **Write operations** (requestAdd, requestMove): Create pending actions requiring user approval

### Environment Security

- Never commit `.env` files with credentials
- Use secure methods to pass DATABASE_URL and user ID
- Consider using a dedicated read-only database user for MCP access

## Rate Limits

The MCP server enforces reasonable rate limits:

- **100 requests per minute** per tool
- Burst allowance for interactive sessions
- Graceful degradation under load

## Error Handling

All errors are returned in the MCP response format:

```json
{
  "content": [{ "type": "text", "text": "Error message" }],
  "isError": true
}
```

Common error scenarios:
- Item not found
- Invalid UUID format
- Database connection issues
- Rate limit exceeded

## Examples

### Conversation Examples

**Finding items:**
```
User: Where is my camera?
Claude: [Uses search tool with query "camera"]
Claude: I found your Canon Camera in Home > Living Room > Storage Box A.
        It's valued at $1,299.99 and was last updated on January 8th.
```

**Getting inventory summary:**
```
User: How much is all my stuff worth?
Claude: [Uses generateReport with type "summary"]
Claude: Your inventory contains 150 items with a total value of $25,000.
        Most items (120) are active, with 25 in storage and 5 packed for moving.
```

**Adding an item:**
```
User: I just bought a new laptop for the office
Claude: [Uses requestAdd with name "Laptop" and location details]
Claude: I've created a request to add "Laptop" to your inventory.
        Please open the app to confirm this addition. The request expires in 24 hours.
```

**Moving an item:**
```
User: I want to move the vintage watch to the bank safe deposit box
Claude: [Uses requestMove with item and destination]
Claude: I've created a request to move "Vintage Watch" from Home to Bank Safe Deposit Box.
        Please confirm this move in the app within 24 hours.
```

## Troubleshooting

### Server won't start

1. Check that `POSSESSIONS_USER_ID` is set
2. Verify `DATABASE_URL` is correct
3. Ensure the user exists in the database
4. Check that the database is running

### No results returned

1. Verify the user has items in their inventory
2. Check that items are in a searchable state (not SOLD/DONATED/DISPOSED)
3. Try broader search queries

### Pending actions not appearing

1. Check the `pending_actions` table in the database
2. Verify the user ID matches
3. Ensure actions haven't expired (24-hour window)

## Architecture

```
Claude Desktop
     |
     | MCP Protocol (stdio)
     v
+----------------+
| MCP Server     |
| (server.ts)    |
+----------------+
     |
     | Drizzle ORM
     v
+----------------+
| PostgreSQL     |
| - items        |
| - buildings    |
| - locations    |
| - containers   |
| - pending_actions |
+----------------+
```

The MCP server runs as a separate process, communicating with Claude Desktop via stdio. It connects directly to the PostgreSQL database using Drizzle ORM.
