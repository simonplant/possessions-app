import { OAuthService } from '@/services/oauth';
import { OAuthScope } from '@/db/schema';
import { createHash } from 'crypto';

// Mock the database
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockDb: any = {
  insert: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  onConflictDoUpdate: jest.fn().mockReturnThis(),
  query: {
    oauthClients: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    oauthAuthorizationCodes: {
      findFirst: jest.fn(),
    },
    oauthAccessTokens: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    oauthRefreshTokens: {
      findFirst: jest.fn(),
    },
    oauthConsents: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    oauthGrantsLog: {
      findMany: jest.fn(),
    },
  },
};

describe('OAuthService', () => {
  let service: OAuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new OAuthService(mockDb);
  });

  describe('registerClient', () => {
    it('creates a confidential client with secret', async () => {
      const clientData = {
        id: 'client-uuid',
        clientId: 'app_test',
        name: 'Test App',
        userId: 'user-1',
        redirectUris: '["http://localhost:3000/callback"]',
        allowedScopes: 'inventory:read',
        isPublic: false,
        isActive: true,
        rateLimitPerMinute: 60,
        rateLimitPerHour: 1000,
      };

      mockDb.returning.mockResolvedValue([clientData]);

      const result = await service.registerClient({
        userId: 'user-1',
        name: 'Test App',
        redirectUris: ['http://localhost:3000/callback'],
        allowedScopes: ['inventory:read'],
        isPublic: false,
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(result.clientId).toMatch(/^app_/);
      expect(result.clientSecret).not.toBeNull();
      expect(result.isPublic).toBe(false);
    });

    it('creates a public client without secret', async () => {
      const clientData = {
        id: 'client-uuid',
        clientId: 'app_test',
        name: 'Mobile App',
        userId: 'user-1',
        redirectUris: '["myapp://callback"]',
        allowedScopes: 'inventory:read',
        isPublic: true,
        isActive: true,
      };

      mockDb.returning.mockResolvedValue([clientData]);

      const result = await service.registerClient({
        userId: 'user-1',
        name: 'Mobile App',
        redirectUris: ['myapp://callback'],
        allowedScopes: ['inventory:read'],
        isPublic: true,
      });

      expect(result.clientSecret).toBeNull();
      expect(result.isPublic).toBe(true);
    });
  });

  describe('validateClient', () => {
    it('returns invalid for non-existent client', async () => {
      mockDb.query.oauthClients.findFirst.mockResolvedValue(null);

      const result = await service.validateClient('invalid-client');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid client_id');
    });

    it('returns invalid for disabled client', async () => {
      mockDb.query.oauthClients.findFirst.mockResolvedValue({
        clientId: 'app_test',
        isActive: false,
      });

      const result = await service.validateClient('app_test');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Client is disabled');
    });

    it('allows public clients without secret', async () => {
      mockDb.query.oauthClients.findFirst.mockResolvedValue({
        clientId: 'app_test',
        isActive: true,
        isPublic: true,
      });

      const result = await service.validateClient('app_test');

      expect(result.valid).toBe(true);
      expect(result.client).toBeDefined();
    });

    it('requires secret for confidential clients', async () => {
      mockDb.query.oauthClients.findFirst.mockResolvedValue({
        clientId: 'app_test',
        isActive: true,
        isPublic: false,
        clientSecretHash: 'hash',
      });

      const result = await service.validateClient('app_test');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('client_secret required');
    });

    it('validates correct secret', async () => {
      const secret = 'test-secret';
      const secretHash = createHash('sha256').update(secret).digest('hex');

      mockDb.query.oauthClients.findFirst.mockResolvedValue({
        clientId: 'app_test',
        isActive: true,
        isPublic: false,
        clientSecretHash: secretHash,
      });

      const result = await service.validateClient('app_test', secret);

      expect(result.valid).toBe(true);
    });

    it('rejects incorrect secret', async () => {
      mockDb.query.oauthClients.findFirst.mockResolvedValue({
        clientId: 'app_test',
        isActive: true,
        isPublic: false,
        clientSecretHash: 'correct-hash',
      });

      const result = await service.validateClient('app_test', 'wrong-secret');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid client_secret');
    });
  });

  describe('validateRedirectUri', () => {
    it('validates registered redirect URI', () => {
      const client = {
        redirectUris: JSON.stringify(['http://localhost:3000/callback', 'https://app.example.com/callback']),
      } as Parameters<typeof service.validateRedirectUri>[0];

      expect(service.validateRedirectUri(client, 'http://localhost:3000/callback')).toBe(true);
      expect(service.validateRedirectUri(client, 'https://app.example.com/callback')).toBe(true);
      expect(service.validateRedirectUri(client, 'https://evil.com/callback')).toBe(false);
    });
  });

  describe('validateScopes', () => {
    it('filters to allowed scopes', () => {
      const client = {
        allowedScopes: 'inventory:read,inventory:write',
      } as Parameters<typeof service.validateScopes>[0];

      const result = service.validateScopes(
        client,
        ['inventory:read', 'inventory:write', 'admin:all']
      );

      expect(result).toEqual(['inventory:read', 'inventory:write']);
      expect(result).not.toContain('admin:all');
    });

    it('returns empty for no matching scopes', () => {
      const client = {
        allowedScopes: 'inventory:read',
      } as Parameters<typeof service.validateScopes>[0];

      const result = service.validateScopes(client, ['admin:all']);

      expect(result).toEqual([]);
    });
  });

  describe('createAuthorizationCode', () => {
    it('creates authorization code', async () => {
      await service.createAuthorizationCode({
        clientId: 'app_test',
        userId: 'user-1',
        redirectUri: 'http://localhost:3000/callback',
        scopes: ['inventory:read'],
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          clientId: 'app_test',
          userId: 'user-1',
          redirectUri: 'http://localhost:3000/callback',
          grantedScopes: 'inventory:read',
        })
      );
    });

    it('includes PKCE challenge when provided', async () => {
      await service.createAuthorizationCode({
        clientId: 'app_test',
        userId: 'user-1',
        redirectUri: 'http://localhost:3000/callback',
        scopes: ['inventory:read'],
        codeChallenge: 'challenge123',
        codeChallengeMethod: 'S256',
      });

      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          codeChallenge: 'challenge123',
          codeChallengeMethod: 'S256',
        })
      );
    });
  });

  describe('exchangeAuthorizationCode', () => {
    it('rejects used authorization code', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: true,
        userId: 'user-1',
        clientId: 'app_test',
      });

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Authorization code already used');
      }
    });

    it('rejects expired authorization code', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: false,
        expiresAt: new Date(Date.now() - 1000),
        clientId: 'app_test',
      });

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Authorization code expired');
      }
    });

    it('rejects mismatched client', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: false,
        expiresAt: new Date(Date.now() + 60000),
        clientId: 'other_client',
      });

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Client mismatch');
      }
    });

    it('rejects mismatched redirect URI', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: false,
        expiresAt: new Date(Date.now() + 60000),
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://different.com/callback',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Redirect URI mismatch');
      }
    });

    it('requires code_verifier when code_challenge was provided', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: false,
        expiresAt: new Date(Date.now() + 60000),
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
        codeChallenge: 'challenge123',
        codeChallengeMethod: 'S256',
      });

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('code_verifier required');
      }
    });

    it('issues tokens for valid code', async () => {
      mockDb.query.oauthAuthorizationCodes.findFirst.mockResolvedValue({
        isUsed: false,
        expiresAt: new Date(Date.now() + 60000),
        clientId: 'app_test',
        userId: 'user-1',
        redirectUri: 'http://localhost:3000/callback',
        grantedScopes: 'inventory:read',
        codeChallenge: null,
      });
      mockDb.returning.mockResolvedValue([{ id: 'refresh-token-id' }]);

      const result = await service.exchangeAuthorizationCode({
        code: 'test-code',
        clientId: 'app_test',
        redirectUri: 'http://localhost:3000/callback',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.tokens.access_token).toMatch(/^oat_/);
        expect(result.tokens.token_type).toBe('Bearer');
        expect(result.tokens.expires_in).toBe(3600);
        expect(result.tokens.refresh_token).toMatch(/^ort_/);
      }
    });
  });

  describe('validateAccessToken', () => {
    it('rejects invalid token format', async () => {
      const result = await service.validateAccessToken('invalid-token');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid token format');
    });

    it('rejects non-existent token', async () => {
      mockDb.query.oauthAccessTokens.findFirst.mockResolvedValue(null);

      const result = await service.validateAccessToken('oat_test123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Invalid access token');
    });

    it('rejects revoked token', async () => {
      mockDb.query.oauthAccessTokens.findFirst.mockResolvedValue({
        isRevoked: true,
      });

      const result = await service.validateAccessToken('oat_test123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Access token revoked');
    });

    it('rejects expired token', async () => {
      mockDb.query.oauthAccessTokens.findFirst.mockResolvedValue({
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000),
      });

      const result = await service.validateAccessToken('oat_test123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Access token expired');
    });

    it('validates and tracks usage of valid token', async () => {
      mockDb.query.oauthAccessTokens.findFirst.mockResolvedValue({
        id: 'token-id',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60000),
        userId: 'user-1',
        clientId: 'app_test',
        grantedScopes: 'inventory:read,inventory:write',
        totalRequests: 10,
      });

      const result = await service.validateAccessToken('oat_test123');

      expect(result.valid).toBe(true);
      expect(result.userId).toBe('user-1');
      expect(result.clientId).toBe('app_test');
      expect(result.scopes).toEqual(['inventory:read', 'inventory:write']);

      // Should update usage tracking
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockDb.set).toHaveBeenCalledWith(
        expect.objectContaining({
          totalRequests: 11,
        })
      );
    });
  });

  describe('refreshAccessToken', () => {
    it('rejects non-existent refresh token', async () => {
      mockDb.query.oauthRefreshTokens.findFirst.mockResolvedValue(null);

      const result = await service.refreshAccessToken({
        refreshToken: 'ort_invalid',
        clientId: 'app_test',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Invalid refresh token');
      }
    });

    it('rejects revoked refresh token', async () => {
      mockDb.query.oauthRefreshTokens.findFirst.mockResolvedValue({
        isRevoked: true,
      });

      const result = await service.refreshAccessToken({
        refreshToken: 'ort_test',
        clientId: 'app_test',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Refresh token revoked');
      }
    });

    it('rejects expired refresh token', async () => {
      mockDb.query.oauthRefreshTokens.findFirst.mockResolvedValue({
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000),
      });

      const result = await service.refreshAccessToken({
        refreshToken: 'ort_test',
        clientId: 'app_test',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Refresh token expired');
      }
    });

    it('issues new access token for valid refresh token', async () => {
      mockDb.query.oauthRefreshTokens.findFirst.mockResolvedValue({
        id: 'refresh-id',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 86400000),
        clientId: 'app_test',
        userId: 'user-1',
        grantedScopes: 'inventory:read',
      });

      const result = await service.refreshAccessToken({
        refreshToken: 'ort_test',
        clientId: 'app_test',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.tokens.access_token).toMatch(/^oat_/);
        expect(result.tokens.token_type).toBe('Bearer');
        expect(result.tokens.expires_in).toBe(3600);
        // Refresh token should not be included (reuse existing)
        expect(result.tokens.refresh_token).toBeUndefined();
      }
    });
  });

  describe('consent management', () => {
    it('checks if consent covers requested scopes', () => {
      const consent = {
        grantedScopes: 'inventory:read,inventory:write',
      } as Parameters<typeof service.consentCoversScopes>[0];

      expect(service.consentCoversScopes(consent, ['inventory:read'])).toBe(true);
      expect(service.consentCoversScopes(consent, ['inventory:read', 'inventory:write'])).toBe(true);
      expect(service.consentCoversScopes(consent, ['admin:all'])).toBe(false);
    });

    it('grants consent with upsert', async () => {
      mockDb.returning.mockResolvedValue([{
        id: 'consent-id',
        userId: 'user-1',
        clientId: 'app_test',
        grantedScopes: 'inventory:read',
      }]);

      await service.grantConsent({
        userId: 'user-1',
        clientId: 'app_test',
        scopes: ['inventory:read'],
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.onConflictDoUpdate).toHaveBeenCalled();
    });

    it('revokes consent and tokens', async () => {
      mockDb.returning.mockResolvedValue([{ id: 'consent-id' }]);

      const result = await service.revokeConsent('user-1', 'app_test');

      expect(result).toBe(true);
      // Should revoke tokens (update called for access and refresh tokens)
      expect(mockDb.update).toHaveBeenCalled();
      // Should delete consent
      expect(mockDb.delete).toHaveBeenCalled();
    });
  });

  describe('scopeAllows', () => {
    it('inventory:write allows both read and write', () => {
      expect(OAuthService.scopeAllows([OAuthScope.INVENTORY_WRITE], 'read')).toBe(true);
      expect(OAuthService.scopeAllows([OAuthScope.INVENTORY_WRITE], 'write')).toBe(true);
    });

    it('inventory:read only allows read', () => {
      expect(OAuthService.scopeAllows([OAuthScope.INVENTORY_READ], 'read')).toBe(true);
      expect(OAuthService.scopeAllows([OAuthScope.INVENTORY_READ], 'write')).toBe(false);
    });

    it('rejects operations with no matching scopes', () => {
      expect(OAuthService.scopeAllows([], 'read')).toBe(false);
      expect(OAuthService.scopeAllows([], 'write')).toBe(false);
    });
  });

  describe('audit logging', () => {
    it('logs grant actions', async () => {
      await service.logGrant({
        userId: 'user-1',
        clientId: 'app_test',
        action: 'token_issued',
        scopes: 'inventory:read',
        ipAddress: '192.168.1.1',
        userAgent: 'Test Agent',
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(mockDb.values).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          clientId: 'app_test',
          action: 'token_issued',
          scopes: 'inventory:read',
          ipAddress: '192.168.1.1',
          userAgent: 'Test Agent',
        })
      );
    });

    it('retrieves user grant logs', async () => {
      mockDb.query.oauthGrantsLog.findMany.mockResolvedValue([
        {
          action: 'token_issued',
          clientId: 'app_test',
          scopes: 'inventory:read',
          createdAt: new Date(),
        },
      ]);

      const logs = await service.getUserGrantLogs('user-1');

      expect(logs.length).toBe(1);
      expect(logs[0].action).toBe('token_issued');
    });
  });
});
