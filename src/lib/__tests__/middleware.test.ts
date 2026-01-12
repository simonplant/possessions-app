/**
 * Tests for Next.js Rate Limiting Proxy
 *
 * Verifies:
 * - Auth endpoints limited to 5 req/min per IP
 * - API endpoints limited to 100 req/min per user
 * - Health check endpoint is exempt
 * - Proper 429 response with Retry-After header
 * - Rate limit headers on all responses
 * - Limits configurable via environment variables
 */

import { NextRequest } from 'next/server';

// Mock next-auth modules before importing proxy
jest.mock('next-auth/jwt', () => ({
  getToken: jest.fn(),
}));

jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn().mockResolvedValue({ user: { id: 'test-user' } }),
}));

import { proxy, config } from '@/proxy';
import { getToken } from 'next-auth/jwt';

const mockGetToken = getToken as jest.MockedFunction<typeof getToken>;

describe('Rate Limiting Proxy', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    // Enable rate limiting by default for tests
    delete process.env.RATE_LIMIT_ENABLED;
    // Mock AUTH_SECRET
    process.env.AUTH_SECRET = 'test-secret';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  function createMockRequest(
    pathname: string,
    options?: {
      headers?: Record<string, string>;
      ip?: string;
    }
  ): NextRequest {
    const url = new URL(`http://localhost:3000${pathname}`);
    const headers = new Headers(options?.headers ?? {});

    return {
      nextUrl: { pathname },
      url: url.toString(),
      headers: {
        get: (name: string) => headers.get(name),
      },
      ip: options?.ip,
    } as unknown as NextRequest;
  }

  describe('config matcher', () => {
    it('matches all routes except static assets', () => {
      expect(config.matcher).toEqual([
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      ]);
    });
  });

  describe('health check exemption', () => {
    it('exempts /api/health from rate limiting', async () => {
      const request = createMockRequest('/api/health');

      const response = await proxy(request);

      // Should pass through without rate limit headers
      expect(response.status).not.toBe(429);
      expect(response.headers.get('X-RateLimit-Limit')).toBeNull();
    });
  });

  describe('auth endpoint rate limiting', () => {
    it('limits auth endpoints to 5 requests per minute by default', async () => {
      const request = createMockRequest('/api/auth/signup', {
        headers: { 'x-forwarded-for': '1.2.3.4' },
      });

      // Make 5 requests - should all be allowed
      for (let i = 0; i < 5; i++) {
        const response = await proxy(request);
        expect(response.status).not.toBe(429);
      }

      // 6th request should be rate limited
      const response = await proxy(request);
      expect(response.status).toBe(429);
    });

    it('returns 429 with proper error body', async () => {
      const request = createMockRequest('/api/auth/login', {
        headers: { 'x-forwarded-for': '5.6.7.8' },
      });

      // Exhaust rate limit
      for (let i = 0; i < 6; i++) {
        await proxy(request);
      }

      const response = await proxy(request);
      expect(response.status).toBe(429);

      // Check response body
      const body = await response.json();
      expect(body.error).toBe('Too Many Requests');
      expect(body.retryAfter).toBeGreaterThan(0);
    });

    it('includes Retry-After header when rate limited', async () => {
      const request = createMockRequest('/api/auth/reset-password', {
        headers: { 'x-forwarded-for': '9.10.11.12' },
      });

      // Exhaust rate limit
      for (let i = 0; i < 6; i++) {
        await proxy(request);
      }

      const response = await proxy(request);
      expect(response.headers.get('Retry-After')).toBeTruthy();
    });

    it('keys auth requests by IP, not user', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-123' });

      // Two different IPs with same user should have separate limits
      const request1 = createMockRequest('/api/auth/forgot-password', {
        headers: { 'x-forwarded-for': '100.0.0.1' },
      });
      const request2 = createMockRequest('/api/auth/forgot-password', {
        headers: { 'x-forwarded-for': '100.0.0.2' },
      });

      // Exhaust limit for IP1
      for (let i = 0; i < 6; i++) {
        await proxy(request1);
      }

      // IP2 should still be allowed
      const response = await proxy(request2);
      expect(response.status).not.toBe(429);
    });
  });

  describe('API endpoint rate limiting', () => {
    it('limits API endpoints to configured limit per user', async () => {
      // Set a lower limit for testing and re-import
      process.env.RATE_LIMIT_API_LIMIT = '10';
      jest.resetModules();
      const { proxy: freshMiddleware } = await import('@/proxy');
      const { getToken: freshGetToken } = await import('next-auth/jwt');
      (freshGetToken as jest.Mock).mockResolvedValue({ sub: 'user-api-test-1' });

      const request = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '200.0.0.1' },
      });

      // Make requests up to limit
      for (let i = 0; i < 10; i++) {
        const response = await freshMiddleware(request);
        expect(response.status).not.toBe(429);
      }

      // Next request should be rate limited
      const response = await freshMiddleware(request);
      expect(response.status).toBe(429);
    });

    it('keys API requests by user ID when authenticated', async () => {
      // Two different users from same IP should have separate limits
      const request = createMockRequest('/api/containers', {
        headers: { 'x-forwarded-for': '200.0.0.5' },
      });

      // User 1 exhausts limit (default 100)
      mockGetToken.mockResolvedValue({ sub: 'user-separate-1' });
      for (let i = 0; i < 101; i++) {
        await proxy(request);
      }

      // User 2 should still be allowed
      mockGetToken.mockResolvedValue({ sub: 'user-separate-2' });
      const response = await proxy(request);
      expect(response.status).not.toBe(429);
    });

    it('falls back to IP when user is not authenticated', async () => {
      mockGetToken.mockResolvedValue(null);

      const request1 = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '200.0.0.10' },
      });
      const request2 = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '200.0.0.11' },
      });

      // Exhaust limit for IP1 (default 100)
      for (let i = 0; i < 101; i++) {
        await proxy(request1);
      }

      // IP2 should still be allowed
      const response = await proxy(request2);
      expect(response.status).not.toBe(429);
    });
  });

  describe('rate limit headers', () => {
    it('includes X-RateLimit-Limit header', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-headers-1' });

      const request = createMockRequest('/api/buildings', {
        headers: { 'x-forwarded-for': '50.0.0.1' },
      });

      const response = await proxy(request);
      // Default API limit is 100
      expect(response.headers.get('X-RateLimit-Limit')).toBe('100');
    });

    it('includes X-RateLimit-Remaining header', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-headers-2' });

      const request = createMockRequest('/api/locations', {
        headers: { 'x-forwarded-for': '50.0.0.2' },
      });

      const response = await proxy(request);
      const remaining = response.headers.get('X-RateLimit-Remaining');
      expect(remaining).toBeTruthy();
      expect(parseInt(remaining!)).toBeGreaterThanOrEqual(0);
    });

    it('includes X-RateLimit-Reset header as Unix timestamp', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-headers-3' });

      const request = createMockRequest('/api/search', {
        headers: { 'x-forwarded-for': '50.0.0.3' },
      });

      const before = Math.ceil(Date.now() / 1000);
      const response = await proxy(request);
      const after = Math.ceil(Date.now() / 1000);

      const reset = parseInt(response.headers.get('X-RateLimit-Reset')!, 10);
      expect(reset).toBeGreaterThanOrEqual(before);
      expect(reset).toBeLessThanOrEqual(after + 61); // window + 1 second buffer
    });

    it('decrements remaining count with each request', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-headers-4' });

      const request = createMockRequest('/api/moves', {
        headers: { 'x-forwarded-for': '50.0.0.4' },
      });

      const response1 = await proxy(request);
      const remaining1 = parseInt(response1.headers.get('X-RateLimit-Remaining')!, 10);

      const response2 = await proxy(request);
      const remaining2 = parseInt(response2.headers.get('X-RateLimit-Remaining')!, 10);

      expect(remaining2).toBe(remaining1 - 1);
    });
  });

  describe('rate limit disabled', () => {
    it('allows all requests when RATE_LIMIT_ENABLED=false', async () => {
      process.env.RATE_LIMIT_ENABLED = 'false';

      const request = createMockRequest('/api/auth/signup', {
        headers: { 'x-forwarded-for': '30.0.0.1' },
      });

      // Make many requests - should all be allowed
      for (let i = 0; i < 100; i++) {
        const response = await proxy(request);
        expect(response.status).not.toBe(429);
      }
    });

    it('does not add rate limit headers when disabled', async () => {
      process.env.RATE_LIMIT_ENABLED = 'false';

      const request = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '30.0.0.2' },
      });

      const response = await proxy(request);
      expect(response.headers.get('X-RateLimit-Limit')).toBeNull();
    });
  });

  describe('environment variable configuration', () => {
    it('respects RATE_LIMIT_AUTH_LIMIT', async () => {
      process.env.RATE_LIMIT_AUTH_LIMIT = '3';

      // Need to re-import to pick up new env vars
      jest.resetModules();
      const { proxy: freshMiddleware } = await import('@/proxy');

      const request = createMockRequest('/api/auth/signup', {
        headers: { 'x-forwarded-for': '40.0.0.1' },
      });

      // Make 3 requests - should all be allowed
      for (let i = 0; i < 3; i++) {
        const response = await freshMiddleware(request);
        expect(response.status).not.toBe(429);
      }

      // 4th request should be rate limited
      const response = await freshMiddleware(request);
      expect(response.status).toBe(429);
    });

    it('respects RATE_LIMIT_API_LIMIT', async () => {
      process.env.RATE_LIMIT_API_LIMIT = '5';

      jest.resetModules();
      const { proxy: freshMiddleware } = await import('@/proxy');
      const { getToken: freshGetToken } = await import('next-auth/jwt');
      (freshGetToken as jest.Mock).mockResolvedValue({ sub: 'user-config-1' });

      const request = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '40.0.0.2' },
      });

      // Make 5 requests - should all be allowed
      for (let i = 0; i < 5; i++) {
        const response = await freshMiddleware(request);
        expect(response.status).not.toBe(429);
      }

      // 6th request should be rate limited
      const response = await freshMiddleware(request);
      expect(response.status).toBe(429);
    });
  });

  describe('client identifier extraction', () => {
    it('uses x-forwarded-for when present', async () => {
      const request1 = createMockRequest('/api/auth/signup', {
        headers: { 'x-forwarded-for': '60.0.0.1' },
      });
      const request2 = createMockRequest('/api/auth/signup', {
        headers: { 'x-forwarded-for': '60.0.0.2' },
      });

      // Exhaust limit for first IP
      for (let i = 0; i < 6; i++) {
        await proxy(request1);
      }

      // Second IP should be unaffected
      const response = await proxy(request2);
      expect(response.status).not.toBe(429);
    });

    it('uses x-real-ip as fallback', async () => {
      const request1 = createMockRequest('/api/auth/signup', {
        headers: { 'x-real-ip': '70.0.0.1' },
      });
      const request2 = createMockRequest('/api/auth/signup', {
        headers: { 'x-real-ip': '70.0.0.2' },
      });

      // Exhaust limit for first IP
      for (let i = 0; i < 6; i++) {
        await proxy(request1);
      }

      // Second IP should be unaffected
      const response = await proxy(request2);
      expect(response.status).not.toBe(429);
    });

    it('prefers x-forwarded-for over x-real-ip', async () => {
      const request = createMockRequest('/api/auth/signup', {
        headers: {
          'x-forwarded-for': '80.0.0.1',
          'x-real-ip': '80.0.0.2',
        },
      });

      // Exhaust limit for x-forwarded-for IP
      for (let i = 0; i < 5; i++) {
        await proxy(request);
      }

      // Request with different x-forwarded-for should work
      const differentRequest = createMockRequest('/api/auth/signup', {
        headers: {
          'x-forwarded-for': '80.0.0.3',
          'x-real-ip': '80.0.0.1', // Same as first x-forwarded-for
        },
      });

      const response = await proxy(differentRequest);
      expect(response.status).not.toBe(429);
    });
  });

  describe('non-API routes', () => {
    it('passes through non-API routes without rate limiting', async () => {
      const request = createMockRequest('/dashboard', {
        headers: { 'x-forwarded-for': '90.0.0.1' },
      });

      // Should pass through (config.matcher would prevent this from running,
      // but the function itself also handles it)
      const response = await proxy(request);
      expect(response.status).not.toBe(429);
      expect(response.headers.get('X-RateLimit-Limit')).toBeNull();
    });
  });

  describe('latency requirements', () => {
    it('adds less than 10ms latency to requests', async () => {
      mockGetToken.mockResolvedValue({ sub: 'user-latency-test' });

      const request = createMockRequest('/api/items', {
        headers: { 'x-forwarded-for': '95.0.0.1' },
      });

      // Measure multiple requests
      const latencies: number[] = [];
      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        await proxy(request);
        const end = performance.now();
        latencies.push(end - start);
      }

      // Average latency should be under 10ms
      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(10);
    });
  });
});
