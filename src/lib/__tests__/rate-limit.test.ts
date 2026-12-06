import {
  parseEnvInt,
  isRateLimitEnabled,
  RATE_LIMITS,
  checkRateLimit,
  getRateLimitHeaders,
  getClientIdentifier,
  RateLimitResult,
} from '../rate-limit';

describe('rate-limit', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('parseEnvInt', () => {
    it('returns default value when env var is not set', () => {
      delete process.env.TEST_VAR;
      expect(parseEnvInt('TEST_VAR', 42)).toBe(42);
    });

    it('returns parsed value when env var is valid integer', () => {
      process.env.TEST_VAR = '100';
      expect(parseEnvInt('TEST_VAR', 42)).toBe(100);
    });

    it('returns default value when env var is invalid', () => {
      process.env.TEST_VAR = 'not-a-number';
      expect(parseEnvInt('TEST_VAR', 42)).toBe(42);
    });

    it('returns default value when env var is empty string', () => {
      process.env.TEST_VAR = '';
      expect(parseEnvInt('TEST_VAR', 42)).toBe(42);
    });

    it('handles negative numbers', () => {
      process.env.TEST_VAR = '-5';
      expect(parseEnvInt('TEST_VAR', 42)).toBe(-5);
    });

    it('handles zero', () => {
      process.env.TEST_VAR = '0';
      expect(parseEnvInt('TEST_VAR', 42)).toBe(0);
    });
  });

  describe('isRateLimitEnabled', () => {
    it('returns true by default when env var is not set', () => {
      delete process.env.RATE_LIMIT_ENABLED;
      expect(isRateLimitEnabled()).toBe(true);
    });

    it('returns true when env var is "true"', () => {
      process.env.RATE_LIMIT_ENABLED = 'true';
      expect(isRateLimitEnabled()).toBe(true);
    });

    it('returns false when env var is "false"', () => {
      process.env.RATE_LIMIT_ENABLED = 'false';
      expect(isRateLimitEnabled()).toBe(false);
    });

    it('returns false when env var is "FALSE" (case insensitive)', () => {
      process.env.RATE_LIMIT_ENABLED = 'FALSE';
      expect(isRateLimitEnabled()).toBe(false);
    });

    it('returns true for any other value', () => {
      process.env.RATE_LIMIT_ENABLED = 'yes';
      expect(isRateLimitEnabled()).toBe(true);
    });
  });

  describe('RATE_LIMITS', () => {
    describe('auth', () => {
      it('returns default auth limits', () => {
        delete process.env.RATE_LIMIT_AUTH_LIMIT;
        delete process.env.RATE_LIMIT_AUTH_WINDOW;

        const config = RATE_LIMITS.auth;
        expect(config.limit).toBe(5);
        expect(config.windowSeconds).toBe(60);
        expect(config.keyPrefix).toBe('rl:auth');
      });

      it('respects env var overrides for auth', () => {
        process.env.RATE_LIMIT_AUTH_LIMIT = '10';
        process.env.RATE_LIMIT_AUTH_WINDOW = '120';

        const config = RATE_LIMITS.auth;
        expect(config.limit).toBe(10);
        expect(config.windowSeconds).toBe(120);
      });
    });

    describe('api', () => {
      it('returns default API limits', () => {
        delete process.env.RATE_LIMIT_API_LIMIT;
        delete process.env.RATE_LIMIT_API_WINDOW;

        const config = RATE_LIMITS.api;
        expect(config.limit).toBe(100);
        expect(config.windowSeconds).toBe(60);
        expect(config.keyPrefix).toBe('rl:api');
      });

      it('respects env var overrides for API', () => {
        process.env.RATE_LIMIT_API_LIMIT = '200';
        process.env.RATE_LIMIT_API_WINDOW = '30';

        const config = RATE_LIMITS.api;
        expect(config.limit).toBe(200);
        expect(config.windowSeconds).toBe(30);
      });
    });

    describe('upload', () => {
      it('returns default upload limits', () => {
        delete process.env.RATE_LIMIT_UPLOAD_LIMIT;
        delete process.env.RATE_LIMIT_UPLOAD_WINDOW;

        const config = RATE_LIMITS.upload;
        expect(config.limit).toBe(20);
        expect(config.windowSeconds).toBe(60);
        expect(config.keyPrefix).toBe('rl:upload');
      });

      it('respects env var overrides for upload', () => {
        process.env.RATE_LIMIT_UPLOAD_LIMIT = '50';
        process.env.RATE_LIMIT_UPLOAD_WINDOW = '300';

        const config = RATE_LIMITS.upload;
        expect(config.limit).toBe(50);
        expect(config.windowSeconds).toBe(300);
      });
    });

    describe('ai', () => {
      it('returns default AI limits', () => {
        delete process.env.RATE_LIMIT_AI_LIMIT;
        delete process.env.RATE_LIMIT_AI_WINDOW;

        const config = RATE_LIMITS.ai;
        expect(config.limit).toBe(30);
        expect(config.windowSeconds).toBe(60);
        expect(config.keyPrefix).toBe('rl:ai');
      });

      it('respects env var overrides for AI', () => {
        process.env.RATE_LIMIT_AI_LIMIT = '60';
        process.env.RATE_LIMIT_AI_WINDOW = '120';

        const config = RATE_LIMITS.ai;
        expect(config.limit).toBe(60);
        expect(config.windowSeconds).toBe(120);
      });
    });
  });

  describe('checkRateLimit', () => {
    it('allows requests when rate limiting is disabled', async () => {
      process.env.RATE_LIMIT_ENABLED = 'false';

      const result = await checkRateLimit('test-id', RATE_LIMITS.api);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(100);
      expect(result.limit).toBe(100);
    });

    it('allows up to the limit, then denies within the window', async () => {
      process.env.RATE_LIMIT_ENABLED = 'true';
      const config = { limit: 3, windowSeconds: 60, keyPrefix: 'rl:test-window' };

      const results = [];
      for (let i = 0; i < 4; i++) {
        results.push(await checkRateLimit('window-id', config));
      }

      expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
      expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
      expect(results[3].resetIn).toBeGreaterThan(0);
      expect(results[3].resetIn).toBeLessThanOrEqual(60);
    });

    it('counts identifiers independently', async () => {
      process.env.RATE_LIMIT_ENABLED = 'true';
      const config = { limit: 1, windowSeconds: 60, keyPrefix: 'rl:test-ids' };

      expect((await checkRateLimit('a', config)).allowed).toBe(true);
      expect((await checkRateLimit('a', config)).allowed).toBe(false);
      expect((await checkRateLimit('b', config)).allowed).toBe(true);
    });

    it('starts a new window after the previous one expires', async () => {
      process.env.RATE_LIMIT_ENABLED = 'true';
      const config = { limit: 1, windowSeconds: 60, keyPrefix: 'rl:test-expiry' };
      const nowSpy = jest.spyOn(Date, 'now');
      try {
        nowSpy.mockReturnValue(1_000_000);
        expect((await checkRateLimit('x', config)).allowed).toBe(true);
        expect((await checkRateLimit('x', config)).allowed).toBe(false);
        nowSpy.mockReturnValue(1_000_000 + 61_000);
        expect((await checkRateLimit('x', config)).allowed).toBe(true);
      } finally {
        nowSpy.mockRestore();
      }
    });

    it('returns correct structure in result', async () => {
      process.env.RATE_LIMIT_ENABLED = 'false';

      const result = await checkRateLimit('test-id', {
        limit: 50,
        windowSeconds: 120,
        keyPrefix: 'rl:test',
      });

      expect(result).toHaveProperty('allowed');
      expect(result).toHaveProperty('remaining');
      expect(result).toHaveProperty('resetIn');
      expect(result).toHaveProperty('limit');
      expect(result.limit).toBe(50);
      expect(result.resetIn).toBe(120);
    });
  });

  describe('getRateLimitHeaders', () => {
    it('returns correct headers for allowed request', () => {
      const result: RateLimitResult = {
        allowed: true,
        remaining: 95,
        resetIn: 45,
        limit: 100,
      };

      const headers = getRateLimitHeaders(result);

      expect(headers['X-RateLimit-Limit']).toBe('100');
      expect(headers['X-RateLimit-Remaining']).toBe('95');
      expect(headers['X-RateLimit-Reset']).toBeDefined();
      expect(headers['Retry-After']).toBeUndefined();
    });

    it('includes Retry-After header when request is not allowed', () => {
      const result: RateLimitResult = {
        allowed: false,
        remaining: 0,
        resetIn: 30,
        limit: 100,
      };

      const headers = getRateLimitHeaders(result);

      expect(headers['X-RateLimit-Limit']).toBe('100');
      expect(headers['X-RateLimit-Remaining']).toBe('0');
      expect(headers['Retry-After']).toBe('30');
    });

    it('calculates X-RateLimit-Reset as Unix timestamp', () => {
      const result: RateLimitResult = {
        allowed: true,
        remaining: 50,
        resetIn: 60,
        limit: 100,
      };

      const before = Math.ceil(Date.now() / 1000);
      const headers = getRateLimitHeaders(result);
      const after = Math.ceil(Date.now() / 1000);

      const reset = parseInt(headers['X-RateLimit-Reset'], 10);
      expect(reset).toBeGreaterThanOrEqual(before + 60);
      expect(reset).toBeLessThanOrEqual(after + 61);
    });
  });

  describe('getClientIdentifier', () => {
    function createMockRequest(headers: Record<string, string>): Request {
      return {
        headers: {
          get: (name: string) => headers[name.toLowerCase()] ?? null,
        },
      } as unknown as Request;
    }

    it('returns the x-forwarded-for entry the trusted proxy appended (rightmost by default)', () => {
      const request = createMockRequest({
        'x-forwarded-for': '192.168.1.1, 10.0.0.1, 172.16.0.1',
      });

      expect(getClientIdentifier(request)).toBe('172.16.0.1');
    });

    it('trims whitespace from forwarded IP', () => {
      const request = createMockRequest({
        'x-forwarded-for': '10.0.0.1 ,  192.168.1.1  ',
      });

      expect(getClientIdentifier(request)).toBe('192.168.1.1');
    });

    it('returns x-real-ip when x-forwarded-for is not present', () => {
      const request = createMockRequest({
        'x-real-ip': '10.0.0.100',
      });

      expect(getClientIdentifier(request)).toBe('10.0.0.100');
    });

    it('prefers x-forwarded-for over x-real-ip', () => {
      const request = createMockRequest({
        'x-forwarded-for': '192.168.1.1',
        'x-real-ip': '10.0.0.100',
      });

      expect(getClientIdentifier(request)).toBe('192.168.1.1');
    });

    it('returns anonymous hash when no IP headers present', () => {
      const request = createMockRequest({
        'user-agent': 'Mozilla/5.0',
        accept: 'text/html',
      });

      const identifier = getClientIdentifier(request);
      expect(identifier).toMatch(/^anon-[a-z0-9]+$/);
    });

    it('returns consistent hash for same user-agent and accept', () => {
      const request1 = createMockRequest({
        'user-agent': 'Mozilla/5.0',
        accept: 'text/html',
      });
      const request2 = createMockRequest({
        'user-agent': 'Mozilla/5.0',
        accept: 'text/html',
      });

      expect(getClientIdentifier(request1)).toBe(getClientIdentifier(request2));
    });

    it('returns different hash for different user-agents', () => {
      const request1 = createMockRequest({
        'user-agent': 'Mozilla/5.0',
        accept: 'text/html',
      });
      const request2 = createMockRequest({
        'user-agent': 'Chrome/100.0',
        accept: 'text/html',
      });

      expect(getClientIdentifier(request1)).not.toBe(getClientIdentifier(request2));
    });

    it('handles missing user-agent and accept headers', () => {
      const request = createMockRequest({});

      const identifier = getClientIdentifier(request);
      expect(identifier).toMatch(/^anon-[a-z0-9]+$/);
    });
  });
});
