import { Database } from '@/db/client';
import { apiKeys, ApiKey, users } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { createHash, randomBytes } from 'crypto';

// Re-export ApiKeyScope for external use
export type ApiKeyScope = 'read' | 'write' | 'read_write';

/**
 * API Key Service
 * INT-001: REST API - External access to inventory
 *
 * Handles:
 * - API key generation with secure hashing
 * - Key validation and authentication
 * - Rate limiting with Redis
 * - Usage tracking
 */

// Rate limiting configuration
export interface RateLimitConfig {
  perMinute: number;
  perHour: number;
}

// Rate limit check result
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  limit: number;
}

// API key validation result
export interface ApiKeyValidationResult {
  valid: boolean;
  userId?: string;
  scope?: ApiKeyScope;
  error?: string;
  rateLimitResult?: RateLimitResult;
}

// Generated key info (returned only on creation)
export interface GeneratedApiKey {
  id: string;
  key: string; // Full key - only available once at creation
  keyPrefix: string;
  name: string;
  scope: ApiKeyScope;
  expiresAt: Date | null;
  rateLimitPerMinute: number;
  rateLimitPerHour: number;
}

export class ApiKeyService {
  constructor(private db: Database) {}

  /**
   * Generate a secure API key
   * Returns the full key only once - it cannot be retrieved later
   */
  async generateKey(params: {
    userId: string;
    name: string;
    scope?: ApiKeyScope;
    expiresInDays?: number;
    rateLimitPerMinute?: number;
    rateLimitPerHour?: number;
  }): Promise<GeneratedApiKey> {
    // Generate a secure random key: pos_<32 random chars>
    const randomPart = randomBytes(24).toString('base64url');
    const fullKey = `pos_${randomPart}`;
    const keyPrefix = fullKey.substring(0, 8);

    // Hash the key for storage (SHA-256)
    const keyHash = this.hashKey(fullKey);

    // Calculate expiration
    const expiresAt = params.expiresInDays
      ? new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000)
      : null;

    // Create the key record
    const [apiKey] = await this.db
      .insert(apiKeys)
      .values({
        userId: params.userId,
        keyPrefix,
        keyHash,
        name: params.name,
        scope: params.scope || 'read',
        expiresAt,
        rateLimitPerMinute: params.rateLimitPerMinute || 60,
        rateLimitPerHour: params.rateLimitPerHour || 1000,
      })
      .returning();

    return {
      id: apiKey.id,
      key: fullKey,
      keyPrefix,
      name: apiKey.name,
      scope: apiKey.scope as ApiKeyScope,
      expiresAt: apiKey.expiresAt,
      rateLimitPerMinute: apiKey.rateLimitPerMinute,
      rateLimitPerHour: apiKey.rateLimitPerHour,
    };
  }

  /**
   * Validate an API key and return user info if valid
   */
  async validateKey(key: string): Promise<ApiKeyValidationResult> {
    // Basic format check
    if (!key || !key.startsWith('pos_')) {
      return { valid: false, error: 'Invalid API key format' };
    }

    // Hash the provided key
    const keyHash = this.hashKey(key);

    // Look up the key
    const apiKey = await this.db.query.apiKeys.findFirst({
      where: eq(apiKeys.keyHash, keyHash),
    });

    if (!apiKey) {
      return { valid: false, error: 'Invalid API key' };
    }

    // Check if key is active
    if (!apiKey.isActive) {
      return { valid: false, error: 'API key is disabled' };
    }

    // Check expiration
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return { valid: false, error: 'API key has expired' };
    }

    // Verify user has premium tier (API access is premium-only)
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, apiKey.userId),
    });

    if (!user || user.subscriptionTier !== 'premium') {
      return { valid: false, error: 'API access requires Premium subscription' };
    }

    return {
      valid: true,
      userId: apiKey.userId,
      scope: apiKey.scope as ApiKeyScope,
    };
  }

  /**
   * Check rate limits for an API key using Redis
   * Implements sliding window rate limiting
   */
  async checkRateLimit(
    keyId: string,
    redis: { incr: (key: string) => Promise<number>; expire: (key: string, seconds: number) => Promise<number>; ttl: (key: string) => Promise<number> }
  ): Promise<RateLimitResult> {
    // Get the key's rate limits
    const apiKey = await this.db.query.apiKeys.findFirst({
      where: eq(apiKeys.id, keyId),
    });

    if (!apiKey) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(),
        limit: 0,
      };
    }

    const minuteKey = `ratelimit:${keyId}:minute:${Math.floor(Date.now() / 60000)}`;
    const hourKey = `ratelimit:${keyId}:hour:${Math.floor(Date.now() / 3600000)}`;

    // Check minute limit
    const minuteCount = await redis.incr(minuteKey);
    if (minuteCount === 1) {
      await redis.expire(minuteKey, 60);
    }

    if (minuteCount > apiKey.rateLimitPerMinute) {
      const ttl = await redis.ttl(minuteKey);
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(Date.now() + ttl * 1000),
        limit: apiKey.rateLimitPerMinute,
      };
    }

    // Check hour limit
    const hourCount = await redis.incr(hourKey);
    if (hourCount === 1) {
      await redis.expire(hourKey, 3600);
    }

    if (hourCount > apiKey.rateLimitPerHour) {
      const ttl = await redis.ttl(hourKey);
      return {
        allowed: false,
        remaining: 0,
        resetAt: new Date(Date.now() + ttl * 1000),
        limit: apiKey.rateLimitPerHour,
      };
    }

    // Calculate remaining requests (use the more restrictive limit)
    const minuteRemaining = apiKey.rateLimitPerMinute - minuteCount;
    const hourRemaining = apiKey.rateLimitPerHour - hourCount;
    const remaining = Math.min(minuteRemaining, hourRemaining);

    const minuteTtl = await redis.ttl(minuteKey);
    const resetAt = new Date(Date.now() + minuteTtl * 1000);

    return {
      allowed: true,
      remaining: Math.max(0, remaining),
      resetAt,
      limit: apiKey.rateLimitPerMinute,
    };
  }

  /**
   * Record API key usage
   */
  async recordUsage(keyId: string): Promise<void> {
    const existingKey = await this.db.query.apiKeys.findFirst({ where: eq(apiKeys.id, keyId) });
    if (!existingKey) return;

    await this.db
      .update(apiKeys)
      .set({
        lastUsedAt: new Date(),
        totalRequests: existingKey.totalRequests + 1,
        updatedAt: new Date(),
      })
      .where(eq(apiKeys.id, keyId));
  }

  /**
   * Get all API keys for a user (without exposing the actual keys)
   */
  async getUserKeys(userId: string): Promise<Omit<ApiKey, 'keyHash'>[]> {
    const keys = await this.db.query.apiKeys.findMany({
      where: eq(apiKeys.userId, userId),
    });

    // Remove the keyHash from results
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    return keys.map(({ keyHash: _keyHash, ...rest }) => rest);
  }

  /**
   * Revoke an API key
   */
  async revokeKey(keyId: string, userId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(apiKeys)
      .set({
        isActive: false,
        updatedAt: new Date(),
      })
      .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId)))
      .returning({ id: apiKeys.id });

    return !!updated;
  }

  /**
   * Delete an API key
   */
  async deleteKey(keyId: string, userId: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId)))
      .returning({ id: apiKeys.id });

    return !!deleted;
  }

  /**
   * Get API key by ID (for internal use)
   */
  async getKeyById(keyId: string): Promise<ApiKey | null> {
    const key = await this.db.query.apiKeys.findFirst({
      where: eq(apiKeys.id, keyId),
    });
    return key || null;
  }

  /**
   * Hash an API key using SHA-256
   */
  private hashKey(key: string): string {
    return createHash('sha256').update(key).digest('hex');
  }

  /**
   * Check if a scope allows a specific operation
   */
  static scopeAllows(scope: ApiKeyScope, operation: 'read' | 'write'): boolean {
    if (scope === 'read_write') return true;
    return scope === operation;
  }
}
