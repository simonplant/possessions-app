/**
 * API Key Service Unit Tests
 * INT-001: REST API - External access to inventory
 *
 * Tests cover:
 * - API key generation with secure hashing
 * - Key validation and authentication
 * - Rate limiting
 * - Scope checking
 * - Key management (revoke, delete)
 */

import { ApiKeyService } from '@/services/api-key';
import type { ApiKeyScope } from '@/services/api-key';

// Mock crypto
jest.mock('crypto', () => ({
  createHash: jest.fn().mockReturnValue({
    update: jest.fn().mockReturnThis(),
    digest: jest.fn().mockReturnValue('mocked_hash_value'),
  }),
  randomBytes: jest.fn().mockReturnValue({
    toString: jest.fn().mockReturnValue('mocked_random_bytes_24char'),
  }),
}));

// Mock database - needs full chain support
const mockReturning = jest.fn();
const mockWhere = jest.fn().mockReturnValue({ returning: mockReturning });
const mockSet = jest.fn().mockReturnValue({ where: mockWhere });
const mockUpdateFn = jest.fn().mockReturnValue({ set: mockSet });
const mockDeleteFn = jest.fn().mockReturnValue({ where: mockWhere });
const mockValuesFn = jest.fn().mockReturnValue({ returning: mockReturning });
const mockInsertFn = jest.fn().mockReturnValue({ values: mockValuesFn });

const mockDb = {
  insert: mockInsertFn,
  values: mockValuesFn,
  returning: mockReturning,
  update: mockUpdateFn,
  set: mockSet,
  where: mockWhere,
  delete: mockDeleteFn,
  query: {
    apiKeys: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    users: {
      findFirst: jest.fn(),
    },
  },
};

describe('ApiKeyService', () => {
  let service: ApiKeyService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApiKeyService(mockDb as never);
  });

  describe('generateKey', () => {
    it('should generate a key with pos_ prefix', async () => {
      const mockApiKey = {
        id: 'key-id-123',
        keyPrefix: 'pos_mock',
        keyHash: 'hashed_key',
        name: 'Test Key',
        scope: 'read' as ApiKeyScope,
        expiresAt: null,
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([mockApiKey]);

      const result = await service.generateKey({
        userId: 'user-123',
        name: 'Test Key',
      });

      expect(result.key).toMatch(/^pos_/);
      expect(result.name).toBe('Test Key');
      expect(result.scope).toBe('read');
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('should set expiration date when expiresInDays is provided', async () => {
      const mockApiKey = {
        id: 'key-id-123',
        keyPrefix: 'pos_mock',
        keyHash: 'hashed_key',
        name: 'Test Key',
        scope: 'read' as ApiKeyScope,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([mockApiKey]);

      const result = await service.generateKey({
        userId: 'user-123',
        name: 'Test Key',
        expiresInDays: 30,
      });

      expect(result.expiresAt).toBeTruthy();
    });

    it('should use provided scope', async () => {
      const mockApiKey = {
        id: 'key-id-123',
        keyPrefix: 'pos_mock',
        keyHash: 'hashed_key',
        name: 'Test Key',
        scope: 'read_write' as ApiKeyScope,
        expiresAt: null,
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([mockApiKey]);

      const result = await service.generateKey({
        userId: 'user-123',
        name: 'Test Key',
        scope: 'read_write',
      });

      expect(result.scope).toBe('read_write');
    });

    it('should use custom rate limits when provided', async () => {
      const mockApiKey = {
        id: 'key-id-123',
        keyPrefix: 'pos_mock',
        keyHash: 'hashed_key',
        name: 'Test Key',
        scope: 'read' as ApiKeyScope,
        expiresAt: null,
        rateLimitPerMinute: 120,
        rateLimitPerHour: 2000,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockDb.returning.mockResolvedValue([mockApiKey]);

      const result = await service.generateKey({
        userId: 'user-123',
        name: 'Test Key',
        rateLimitPerMinute: 120,
        rateLimitPerHour: 2000,
      });

      expect(result.rateLimitPerMinute).toBe(120);
      expect(result.rateLimitPerHour).toBe(2000);
    });
  });

  describe('validateKey', () => {
    it('should return invalid for keys not starting with pos_', async () => {
      const result = await service.validateKey('invalid_key');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid API key format');
    });

    it('should return invalid for empty key', async () => {
      const result = await service.validateKey('');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid API key format');
    });

    it('should return invalid for non-existent key', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue(null);

      const result = await service.validateKey('pos_nonexistent');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid API key');
    });

    it('should return invalid for inactive key', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        userId: 'user-123',
        isActive: false,
        scope: 'read',
      });

      const result = await service.validateKey('pos_test_key');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('API key is disabled');
    });

    it('should return invalid for expired key', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        userId: 'user-123',
        isActive: true,
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
        scope: 'read',
      });

      const result = await service.validateKey('pos_test_key');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('API key has expired');
    });

    it('should return invalid for non-premium user', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        userId: 'user-123',
        isActive: true,
        expiresAt: null,
        scope: 'read',
      });

      mockDb.query.users.findFirst.mockResolvedValue({
        id: 'user-123',
        subscriptionTier: 'free',
      });

      const result = await service.validateKey('pos_test_key');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('API access requires Premium subscription');
    });

    it('should return valid for premium user with active key', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        userId: 'user-123',
        isActive: true,
        expiresAt: null,
        scope: 'read_write',
      });

      mockDb.query.users.findFirst.mockResolvedValue({
        id: 'user-123',
        subscriptionTier: 'premium',
      });

      const result = await service.validateKey('pos_test_key');
      expect(result.valid).toBe(true);
      expect(result.userId).toBe('user-123');
      expect(result.scope).toBe('read_write');
    });
  });

  describe('checkRateLimit', () => {
    const mockRedis = {
      incr: jest.fn(),
      expire: jest.fn(),
      ttl: jest.fn(),
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should return not allowed for non-existent key', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue(null);

      const result = await service.checkRateLimit('nonexistent-key', mockRedis);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it('should allow request within minute limit', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
      });

      mockRedis.incr.mockResolvedValue(5);
      mockRedis.expire.mockResolvedValue(1);
      mockRedis.ttl.mockResolvedValue(45);

      const result = await service.checkRateLimit('key-id', mockRedis);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBeGreaterThan(0);
    });

    it('should reject request exceeding minute limit', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
      });

      mockRedis.incr.mockResolvedValueOnce(61); // Exceeds minute limit
      mockRedis.ttl.mockResolvedValue(30);

      const result = await service.checkRateLimit('key-id', mockRedis);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.limit).toBe(60);
    });

    it('should reject request exceeding hour limit', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
      });

      mockRedis.incr
        .mockResolvedValueOnce(30) // Within minute limit
        .mockResolvedValueOnce(1001); // Exceeds hour limit
      mockRedis.expire.mockResolvedValue(1);
      mockRedis.ttl.mockResolvedValue(1800);

      const result = await service.checkRateLimit('key-id', mockRedis);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it('should set expire on first request', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
      });

      mockRedis.incr.mockResolvedValue(1); // First request
      mockRedis.expire.mockResolvedValue(1);
      mockRedis.ttl.mockResolvedValue(60);

      await service.checkRateLimit('key-id', mockRedis);
      expect(mockRedis.expire).toHaveBeenCalledWith(expect.any(String), 60);
    });
  });

  describe('getUserKeys', () => {
    it('should return keys without keyHash', async () => {
      mockDb.query.apiKeys.findMany.mockResolvedValue([
        {
          id: 'key-1',
          userId: 'user-123',
          keyPrefix: 'pos_abc1',
          keyHash: 'should_not_be_exposed',
          name: 'Key 1',
          scope: 'read',
          isActive: true,
          expiresAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'key-2',
          userId: 'user-123',
          keyPrefix: 'pos_def2',
          keyHash: 'should_not_be_exposed',
          name: 'Key 2',
          scope: 'write',
          isActive: true,
          expiresAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);

      const keys = await service.getUserKeys('user-123');

      expect(keys).toHaveLength(2);
      expect(keys[0]).not.toHaveProperty('keyHash');
      expect(keys[1]).not.toHaveProperty('keyHash');
      expect(keys[0].name).toBe('Key 1');
    });

    it('should return empty array if no keys', async () => {
      mockDb.query.apiKeys.findMany.mockResolvedValue([]);

      const keys = await service.getUserKeys('user-123');
      expect(keys).toHaveLength(0);
    });
  });

  describe('revokeKey', () => {
    it('should set isActive to false', async () => {
      mockReturning.mockResolvedValue([{ id: 'key-id' }]);

      const result = await service.revokeKey('key-id', 'user-123');
      expect(result).toBe(true);
      expect(mockUpdateFn).toHaveBeenCalled();
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({ isActive: false })
      );
    });

    it('should return false if key not found', async () => {
      mockReturning.mockResolvedValue([]);

      const result = await service.revokeKey('nonexistent', 'user-123');
      expect(result).toBe(false);
    });
  });

  describe('deleteKey', () => {
    it('should delete the key', async () => {
      mockReturning.mockResolvedValue([{ id: 'key-id' }]);

      const result = await service.deleteKey('key-id', 'user-123');
      expect(result).toBe(true);
      expect(mockDeleteFn).toHaveBeenCalled();
    });

    it('should return false if key not found', async () => {
      mockReturning.mockResolvedValue([]);

      const result = await service.deleteKey('nonexistent', 'user-123');
      expect(result).toBe(false);
    });
  });

  describe('scopeAllows', () => {
    it('should allow read for read scope', () => {
      expect(ApiKeyService.scopeAllows('read', 'read')).toBe(true);
    });

    it('should not allow write for read scope', () => {
      expect(ApiKeyService.scopeAllows('read', 'write')).toBe(false);
    });

    it('should allow write for write scope', () => {
      expect(ApiKeyService.scopeAllows('write', 'write')).toBe(true);
    });

    it('should not allow read for write scope', () => {
      expect(ApiKeyService.scopeAllows('write', 'read')).toBe(false);
    });

    it('should allow both read and write for read_write scope', () => {
      expect(ApiKeyService.scopeAllows('read_write', 'read')).toBe(true);
      expect(ApiKeyService.scopeAllows('read_write', 'write')).toBe(true);
    });
  });

  describe('recordUsage', () => {
    it('should update lastUsedAt and increment totalRequests', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue({
        id: 'key-id',
        totalRequests: 10,
      });

      await service.recordUsage('key-id');

      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          lastUsedAt: expect.any(Date),
          totalRequests: 11,
        })
      );
    });
  });

  describe('getKeyById', () => {
    it('should return key if found', async () => {
      const mockKey = {
        id: 'key-id',
        userId: 'user-123',
        name: 'Test Key',
      };
      mockDb.query.apiKeys.findFirst.mockResolvedValue(mockKey);

      const result = await service.getKeyById('key-id');
      expect(result).toEqual(mockKey);
    });

    it('should return null if not found', async () => {
      mockDb.query.apiKeys.findFirst.mockResolvedValue(null);

      const result = await service.getKeyById('nonexistent');
      expect(result).toBeNull();
    });
  });
});
