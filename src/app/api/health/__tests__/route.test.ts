/**
 * Health Check API Route Tests
 *
 * - 200 healthy when the database answers, 503 unhealthy when it does not
 * - Unauthenticated: status, timestamp and check names only
 * - Authenticated: version, uptime and per-check detail
 */

jest.mock('@/db/client', () => ({
  db: {
    execute: jest.fn(),
  },
}));

jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn(),
}));

describe('/api/health', () => {
  let GET: () => Promise<Response>;
  let mockDbExecute: jest.Mock;
  let mockAuth: jest.Mock;

  beforeEach(async () => {
    jest.resetModules();
    jest.clearAllMocks();

    const dbClient = await import('@/db/client');
    mockDbExecute = dbClient.db.execute as jest.Mock;
    mockDbExecute.mockResolvedValue([{ '?column?': 1 }]);

    const authConfig = await import('@/lib/auth/config');
    mockAuth = authConfig.auth as jest.Mock;
    mockAuth.mockResolvedValue(null);

    const route = await import('../route');
    GET = route.GET;
  });

  describe('Unauthenticated (public) response', () => {
    it('returns 200 healthy when the database answers', async () => {
      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('healthy');
    });

    it('includes timestamp in ISO 8601 format', async () => {
      const response = await GET();
      const data = await response.json();

      expect(new Date(data.timestamp).toISOString()).toBe(data.timestamp);
    });

    it('returns only status, timestamp and check names', async () => {
      const response = await GET();
      const data = await response.json();

      expect(Object.keys(data).sort()).toEqual(['checks', 'status', 'timestamp']);
      expect(data.checks).toEqual([{ name: 'database', status: 'healthy' }]);
    });

    it('returns 503 unhealthy without error details when the database is unreachable', async () => {
      mockDbExecute.mockRejectedValue(new Error('Connection refused'));

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(503);
      expect(data.status).toBe('unhealthy');
      expect(data.checks[0]).not.toHaveProperty('error');
    });

    it('still answers when auth throws', async () => {
      mockAuth.mockRejectedValue(new Error('UntrustedHost'));

      const response = await GET();

      expect(response.status).toBe(200);
    });
  });

  describe('Authenticated (detailed) response', () => {
    beforeEach(() => {
      mockAuth.mockResolvedValue({
        user: { id: 'user-123', email: 'test@example.com' },
      });
    });

    it('includes version, uptime and database check with latency', async () => {
      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(typeof data.version).toBe('string');
      expect(data.uptime).toBeGreaterThanOrEqual(0);
      const dbCheck = data.checks.find((c: { name: string }) => c.name === 'database');
      expect(dbCheck.status).toBe('healthy');
      expect(typeof dbCheck.latencyMs).toBe('number');
    });

    it('includes the error message and latency for a database failure', async () => {
      mockDbExecute.mockRejectedValue(new Error('Connection refused'));

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(503);
      const dbCheck = data.checks.find((c: { name: string }) => c.name === 'database');
      expect(dbCheck.status).toBe('unhealthy');
      expect(dbCheck.error).toBe('Connection refused');
      expect(typeof dbCheck.latencyMs).toBe('number');
    });
  });
});
