import { Database } from '@/db/client';
import { apiKeys, ApiKey } from '@/db/schema';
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
 * - Usage tracking
 */

// API key validation result
export interface ApiKeyValidationResult {
  valid: boolean;
  userId?: string;
  scope?: ApiKeyScope;
  keyId?: string;
  name?: string;
  error?: string;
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

    return {
      valid: true,
      userId: apiKey.userId,
      scope: apiKey.scope as ApiKeyScope,
      keyId: apiKey.id,
      name: apiKey.name,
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
