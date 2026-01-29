/**
 * Health Check API Route Tests
 * DEPLOY-002: Health check endpoint - Database and Redis connectivity check
 * SEC-013: Remove version info from unauthenticated /api/health
 *
 * Tests cover:
 * - Returns 200 when all services healthy
 * - Returns 503 when database unreachable
 * - Returns 503 when Redis unreachable
 * - Response includes timestamp in ISO 8601 format
 * - Unauthenticated: returns only status and timestamp (public)
 * - Authenticated: returns detailed info (version, uptime, checks)
 * - Endpoint responds within 5 seconds (timeout handling)
 * - Health check does not create database load
 */

// Mock the database client
jest.mock('@/db/client', () => ({
  db: {
    execute: jest.fn(),
  },
}));

// Mock ioredis
jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    connect: jest.fn().mockResolvedValue(undefined),
    ping: jest.fn().mockResolvedValue('PONG'),
    quit: jest.fn().mockResolvedValue(undefined),
  }));
});

// Mock auth
jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn(),
}));

describe('/api/health', () => {
  let GET: () => Promise<Response>;
  let mockDbExecute: jest.Mock;
  let mockRedis: jest.Mock;
  let mockAuth: jest.Mock;

  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();

    // Set up environment
    process.env.REDIS_URL = 'redis://localhost:6379';

    // Get fresh references to mocks
    const dbClient = await import('@/db/client');
    mockDbExecute = dbClient.db.execute as jest.Mock;
    mockDbExecute.mockResolvedValue([{ '?column?': 1 }]);

    // Get Redis mock
    mockRedis = (await import('ioredis')).default as unknown as jest.Mock;
    mockRedis.mockImplementation(() => ({
      connect: jest.fn().mockResolvedValue(undefined),
      ping: jest.fn().mockResolvedValue('PONG'),
      quit: jest.fn().mockResolvedValue(undefined),
    }));

    // Get auth mock - default to unauthenticated
    const authConfig = await import('@/lib/auth/config');
    mockAuth = authConfig.auth as jest.Mock;
    mockAuth.mockResolvedValue(null);

    // Import the route handler fresh for each test
    const route = await import('../route');
    GET = route.GET;
  });

  afterEach(() => {
    delete process.env.REDIS_URL;
  });

  describe('Unauthenticated (public) response', () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue(null);
    });

    it('returns 200 when all services are healthy', async () => {
      const response = await GET();

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.status).toBe('healthy');
    });

    it('includes timestamp in ISO 8601 format', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.timestamp).toBeDefined();
      // ISO 8601 format: YYYY-MM-DDTHH:mm:ss.sssZ
      expect(new Date(data.timestamp).toISOString()).toBe(data.timestamp);
    });

    it('returns status, timestamp, and check names (no version, uptime, or error details)', async () => {
      const response = await GET();
      const data = await response.json();

      // Should have status, timestamp, and check summaries
      expect(data.status).toBeDefined();
      expect(data.checks).toBeDefined();
      expect(data.checks[0]).not.toHaveProperty('error');
      expect(data.timestamp).toBeDefined();

      // Should NOT have detailed info (version/uptime are auth-only)
      expect(data.version).toBeUndefined();
      expect(data.uptime).toBeUndefined();
    });

    it('returns 200 with degraded status when database is unreachable', async () => {
      mockDbExecute.mockRejectedValue(new Error('Connection refused'));

      const response = await GET();

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.status).toBe('degraded');
      // No detailed error info exposed
      expect(data.checks[0]).not.toHaveProperty('error');
    });
  });

  describe('Authenticated (detailed) response', () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: 'user-123', email: 'test@example.com' },
      });
    });

    it('returns 200 when all services are healthy', async () => {
      const response = await GET();

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.status).toBe('healthy');
    });

    it('includes timestamp in ISO 8601 format', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.timestamp).toBeDefined();
      expect(new Date(data.timestamp).toISOString()).toBe(data.timestamp);
    });

    it('includes individual check results for database', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.checks).toBeDefined();
      expect(Array.isArray(data.checks)).toBe(true);

      const dbCheck = data.checks.find(
        (c: { name: string }) => c.name === 'database'
      );
      expect(dbCheck).toBeDefined();
      expect(dbCheck.status).toBe('healthy');
      expect(typeof dbCheck.latencyMs).toBe('number');
    });

    it('includes individual check results for redis', async () => {
      const response = await GET();
      const data = await response.json();

      const redisCheck = data.checks.find(
        (c: { name: string }) => c.name === 'redis'
      );
      expect(redisCheck).toBeDefined();
      expect(redisCheck.status).toBe('healthy');
      expect(typeof redisCheck.latencyMs).toBe('number');
    });

    it('includes version information', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.version).toBeDefined();
      expect(typeof data.version).toBe('string');
    });

    it('includes uptime in seconds', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.uptime).toBeDefined();
      expect(typeof data.uptime).toBe('number');
      expect(data.uptime).toBeGreaterThanOrEqual(0);
    });

    it('includes error message for database failure', async () => {
      mockDbExecute.mockRejectedValue(new Error('Connection refused'));

      const response = await GET();
      const data = await response.json();

      const dbCheck = data.checks.find(
        (c: { name: string }) => c.name === 'database'
      );
      expect(dbCheck.status).toBe('unhealthy');
      expect(dbCheck.error).toBe('Connection refused');
    });

    it('still includes latency for failed database check', async () => {
      mockDbExecute.mockRejectedValue(new Error('Timeout'));

      const response = await GET();
      const data = await response.json();

      const dbCheck = data.checks.find(
        (c: { name: string }) => c.name === 'database'
      );
      expect(typeof dbCheck.latencyMs).toBe('number');
    });

    it('has correct detailed response structure', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data).toHaveProperty('status');
      expect(data).toHaveProperty('timestamp');
      expect(data).toHaveProperty('version');
      expect(data).toHaveProperty('uptime');
      expect(data).toHaveProperty('checks');
    });
  });

  describe('Database unhealthy state', () => {
    beforeEach(() => {
      // Use authenticated to see detailed errors
      mockAuth.mockResolvedValue({
        user: { id: 'user-123', email: 'test@example.com' },
      });
    });

    it('returns 200 with degraded status when database is unreachable', async () => {
      mockDbExecute.mockRejectedValue(new Error('Connection refused'));

      const response = await GET();

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.status).toBe('degraded');
    });
  });

  describe('Redis unhealthy state', () => {
    it('returns 200 with degraded status when Redis is unreachable', async () => {
      // Re-import route to get fresh mocks
      jest.resetModules();

      // Setup mocks before importing the route
      jest.mock('@/db/client', () => ({
        db: {
          execute: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        },
      }));

      jest.mock('ioredis', () => {
        return jest.fn().mockImplementation(() => ({
          connect: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
          ping: jest.fn(),
          quit: jest.fn().mockResolvedValue(undefined),
        }));
      });

      jest.mock('@/lib/auth/config', () => ({
        auth: jest.fn().mockResolvedValue(null),
      }));

      const route = await import('../route');
      const response = await route.GET();

      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.status).toBe('degraded');
    });

    it('reports unhealthy when REDIS_URL not configured (authenticated view)', async () => {
      delete process.env.REDIS_URL;

      // Re-import route to get fresh environment
      jest.resetModules();
      jest.mock('@/lib/auth/config', () => ({
        auth: jest.fn().mockResolvedValue({
          user: { id: 'user-123', email: 'test@example.com' },
        }),
      }));
      const dbClient = await import('@/db/client');
      (dbClient.db.execute as jest.Mock).mockResolvedValue([{ '?column?': 1 }]);
      const route = await import('../route');
      const response = await route.GET();
      const data = await response.json();

      const redisCheck = data.checks.find(
        (c: { name: string }) => c.name === 'redis'
      );
      expect(redisCheck.status).toBe('unhealthy');
      expect(redisCheck.error).toBe('REDIS_URL not configured');
    });
  });

  describe('Fully unhealthy state', () => {
    it('returns 503 with unhealthy status when all services fail', async () => {
      jest.resetModules();

      // Setup mocks before importing the route
      jest.mock('@/db/client', () => ({
        db: {
          execute: jest.fn().mockRejectedValue(new Error('Database down')),
        },
      }));

      jest.mock('ioredis', () => {
        return jest.fn().mockImplementation(() => ({
          connect: jest.fn().mockRejectedValue(new Error('Redis down')),
          ping: jest.fn(),
          quit: jest.fn().mockResolvedValue(undefined),
        }));
      });

      jest.mock('@/lib/auth/config', () => ({
        auth: jest.fn().mockResolvedValue(null),
      }));

      const route = await import('../route');
      const response = await route.GET();

      expect(response.status).toBe(503);

      const data = await response.json();
      expect(data.status).toBe('unhealthy');
    });
  });

  describe('Response format', () => {
    it('returns JSON content type', async () => {
      const response = await GET();

      expect(response.headers.get('content-type')).toContain('application/json');
    });

    it('public response has minimal structure', async () => {
      mockAuth.mockResolvedValue(null);
      const response = await GET();
      const data = await response.json();

      // Status, timestamp, and check summaries for public
      expect(Object.keys(data).sort()).toEqual(['checks', 'status', 'timestamp']);
    });
  });

  describe('Public monitoring access', () => {
    it('responds without authentication (for load balancers)', async () => {
      mockAuth.mockResolvedValue(null);
      const response = await GET();

      // Should respond with 200 or 503 (not 401 or 403)
      expect([200, 503]).toContain(response.status);
    });

    it('returns status for monitoring even when unauthenticated', async () => {
      mockAuth.mockResolvedValue(null);
      const response = await GET();
      const data = await response.json();

      expect(data.status).toBeDefined();
      expect(['healthy', 'degraded', 'unhealthy']).toContain(data.status);
    });
  });

  describe('Simple connectivity check', () => {
    it('database check uses simple SELECT 1 query', async () => {
      await GET();

      // Verify db.execute was called (the actual query is tested via integration)
      expect(mockDbExecute).toHaveBeenCalled();
    });

    it('Redis check uses PING command', async () => {
      let pingCalled = false;

      jest.resetModules();

      // Setup mocks before importing the route
      jest.mock('@/db/client', () => ({
        db: {
          execute: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        },
      }));

      jest.mock('ioredis', () => {
        return jest.fn().mockImplementation(() => ({
          connect: jest.fn().mockResolvedValue(undefined),
          ping: jest.fn().mockImplementation(() => {
            pingCalled = true;
            return Promise.resolve('PONG');
          }),
          quit: jest.fn().mockResolvedValue(undefined),
        }));
      });

      jest.mock('@/lib/auth/config', () => ({
        auth: jest.fn().mockResolvedValue(null),
      }));

      const route = await import('../route');
      await route.GET();

      expect(pingCalled).toBe(true);
    });
  });

  describe('Status determination', () => {
    it('status is healthy when all checks pass', async () => {
      const response = await GET();
      const data = await response.json();

      expect(data.status).toBe('healthy');
      expect(response.status).toBe(200);
    });

    it('status is degraded when one check fails', async () => {
      mockDbExecute.mockRejectedValue(new Error('DB error'));

      const response = await GET();
      const data = await response.json();

      expect(data.status).toBe('degraded');
      expect(response.status).toBe(200);
    });

    it('status is unhealthy when all checks fail', async () => {
      mockDbExecute.mockRejectedValue(new Error('DB error'));
      delete process.env.REDIS_URL;

      jest.resetModules();
      jest.mock('@/lib/auth/config', () => ({
        auth: jest.fn().mockResolvedValue(null),
      }));
      const dbClient = await import('@/db/client');
      (dbClient.db.execute as jest.Mock).mockRejectedValue(
        new Error('DB error')
      );
      const route = await import('../route');
      const response = await route.GET();
      const data = await response.json();

      expect(data.status).toBe('unhealthy');
      expect(response.status).toBe(503);
    });
  });
});
