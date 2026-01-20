import { NextResponse } from 'next/server';

/**
 * OpenAPI 3.1 Specification
 * INT-001: REST API - External access to inventory
 *
 * GET /api/v1/openapi - Returns OpenAPI specification
 */

const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Possessions API',
    description: 'REST API for managing personal inventory. Requires Premium subscription and API key authentication.',
    version: '1.0.0',
    contact: {
      name: 'Possessions Support',
    },
  },
  servers: [
    {
      url: '/api/v1',
      description: 'API v1',
    },
  ],
  security: [
    {
      bearerAuth: [],
    },
    {
      apiKeyHeader: [],
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        description: 'API key in Bearer format: Authorization: Bearer pos_xxx',
      },
      apiKeyHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description: 'API key in header: X-API-Key: pos_xxx',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: { type: 'object' },
            },
            required: ['code', 'message'],
          },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer' },
          limit: { type: 'integer' },
          total: { type: 'integer' },
          hasMore: { type: 'boolean' },
        },
      },
      Item: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          category: { type: 'string', nullable: true },
          state: { type: 'string', enum: ['ACTIVE', 'PACKED', 'IN_TRANSIT', 'STORED', 'LOANED', 'LISTED', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'] },
          estimatedValue: { type: 'string', nullable: true },
          purchaseDate: { type: 'string', format: 'date-time', nullable: true },
          notes: { type: 'string', nullable: true },
          locationId: { type: 'string', format: 'uuid', nullable: true },
          areaId: { type: 'string', format: 'uuid', nullable: true },
          containerId: { type: 'string', format: 'uuid', nullable: true },
          photoUrls: { type: 'array', items: { type: 'string' } },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Location: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          type: { type: 'string' },
          address: { type: 'string', nullable: true },
          notes: { type: 'string', nullable: true },
          monthlyCost: { type: 'string', nullable: true },
          costStartDate: { type: 'string', format: 'date', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Area: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          locationId: { type: 'string', format: 'uuid' },
          parentAreaId: { type: 'string', format: 'uuid', nullable: true },
          floor: { type: 'string', nullable: true },
          notes: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Container: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          type: { type: 'string' },
          state: { type: 'string' },
          locationId: { type: 'string', format: 'uuid', nullable: true },
          areaId: { type: 'string', format: 'uuid', nullable: true },
          qrCodeId: { type: 'string', nullable: true },
          notes: { type: 'string', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Authentication required or invalid API key',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
          },
        },
      },
      Forbidden: {
        description: 'Insufficient permissions',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
          },
        },
      },
      NotFound: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
          },
        },
      },
      RateLimited: {
        description: 'Rate limit exceeded',
        headers: {
          'Retry-After': {
            description: 'Seconds until rate limit resets',
            schema: { type: 'integer' },
          },
          'X-RateLimit-Limit': {
            description: 'Rate limit per minute',
            schema: { type: 'integer' },
          },
          'X-RateLimit-Remaining': {
            description: 'Remaining requests in current window',
            schema: { type: 'integer' },
          },
        },
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/Error' },
          },
        },
      },
    },
  },
  paths: {
    '/items': {
      get: {
        summary: 'List items',
        description: 'Get all items for the authenticated user with optional filtering and pagination',
        operationId: 'listItems',
        tags: ['Items'],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 100 } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'state', in: 'query', schema: { type: 'string' } },
          { name: 'locationId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'areaId', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'List of items',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Item' } },
                    pagination: { $ref: '#/components/schemas/Pagination' },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      post: {
        summary: 'Create item',
        description: 'Create a new item',
        operationId: 'createItem',
        tags: ['Items'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  category: { type: 'string' },
                  state: { type: 'string' },
                  estimatedValue: { type: 'string' },
                  purchaseDate: { type: 'string', format: 'date' },
                  notes: { type: 'string' },
                  locationId: { type: 'string', format: 'uuid' },
                  areaId: { type: 'string', format: 'uuid' },
                  containerId: { type: 'string', format: 'uuid' },
                  photoUrls: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created item',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Item' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
    '/items/{id}': {
      get: {
        summary: 'Get item',
        description: 'Get a single item by ID',
        operationId: 'getItem',
        tags: ['Items'],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Item details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Item' },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { $ref: '#/components/responses/NotFound' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      put: {
        summary: 'Update item',
        description: 'Update an existing item',
        operationId: 'updateItem',
        tags: ['Items'],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  category: { type: 'string' },
                  state: { type: 'string' },
                  estimatedValue: { type: 'string' },
                  purchaseDate: { type: 'string', format: 'date' },
                  notes: { type: 'string' },
                  locationId: { type: 'string', format: 'uuid', nullable: true },
                  areaId: { type: 'string', format: 'uuid', nullable: true },
                  containerId: { type: 'string', format: 'uuid', nullable: true },
                  photoUrls: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Updated item',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Item' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '404': { $ref: '#/components/responses/NotFound' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      delete: {
        summary: 'Delete item',
        description: 'Delete an item',
        operationId: 'deleteItem',
        tags: ['Items'],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'Item deleted',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'object',
                      properties: {
                        deleted: { type: 'boolean' },
                      },
                    },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '404': { $ref: '#/components/responses/NotFound' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
    '/locations': {
      get: {
        summary: 'List locations',
        description: 'Get all locations (homes, storage units, offices) for the authenticated user',
        operationId: 'listLocations',
        tags: ['Locations'],
        responses: {
          '200': {
            description: 'List of locations',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Location' } },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      post: {
        summary: 'Create location',
        description: 'Create a new location (home, storage unit, office)',
        operationId: 'createLocation',
        tags: ['Locations'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  type: { type: 'string', default: 'home' },
                  address: { type: 'string' },
                  notes: { type: 'string' },
                  monthlyCost: { type: 'string' },
                  costStartDate: { type: 'string', format: 'date' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created location',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Location' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
    '/areas': {
      get: {
        summary: 'List areas',
        description: 'Get all areas (rooms, zones) for the authenticated user, optionally filtered by location',
        operationId: 'listAreas',
        tags: ['Areas'],
        parameters: [
          { name: 'locationId', in: 'query', schema: { type: 'string', format: 'uuid' }, description: 'Filter by location ID' },
        ],
        responses: {
          '200': {
            description: 'List of areas',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Area' } },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      post: {
        summary: 'Create area',
        description: 'Create a new area (room, zone) within a location',
        operationId: 'createArea',
        tags: ['Areas'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'locationId'],
                properties: {
                  name: { type: 'string' },
                  locationId: { type: 'string', format: 'uuid' },
                  parentAreaId: { type: 'string', format: 'uuid' },
                  floor: { type: 'string' },
                  notes: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created area',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Area' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
    '/containers': {
      get: {
        summary: 'List containers',
        description: 'Get all containers for the authenticated user with optional filtering',
        operationId: 'listContainers',
        tags: ['Containers'],
        parameters: [
          { name: 'locationId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'areaId', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: {
          '200': {
            description: 'List of containers',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { type: 'array', items: { $ref: '#/components/schemas/Container' } },
                  },
                },
              },
            },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
      post: {
        summary: 'Create container',
        description: 'Create a new container',
        operationId: 'createContainer',
        tags: ['Containers'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  type: { type: 'string', default: 'box' },
                  locationId: { type: 'string', format: 'uuid' },
                  areaId: { type: 'string', format: 'uuid' },
                  notes: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Created container',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: { $ref: '#/components/schemas/Container' },
                  },
                },
              },
            },
          },
          '400': { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '429': { $ref: '#/components/responses/RateLimited' },
        },
      },
    },
  },
  tags: [
    { name: 'Items', description: 'Manage inventory items' },
    { name: 'Locations', description: 'Manage locations (homes, storage units, offices)' },
    { name: 'Areas', description: 'Manage areas (rooms, zones) within locations' },
    { name: 'Containers', description: 'Manage containers/boxes' },
  ],
};

export async function GET() {
  return NextResponse.json(openApiSpec, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
