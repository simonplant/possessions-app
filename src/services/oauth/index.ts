import { Database } from '@/db/client';
import {
  oauthClients,
  oauthAuthorizationCodes,
  oauthAccessTokens,
  oauthRefreshTokens,
  oauthConsents,
  oauthGrantsLog,
  OAuthClient,
  OAuthAccessToken,
  OAuthConsent,
  OAuthGrantAction,
  OAuthScope,
} from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { createHash, randomBytes } from 'crypto';

/**
 * OAuth 2.0 Authorization Server Service
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * Implements:
 * - Client registration and management
 * - Authorization code flow with PKCE
 * - Access token issuance and validation
 * - Refresh token flow
 * - Consent management
 * - Audit logging
 */

// Token expiration constants
const ACCESS_TOKEN_EXPIRY_SECONDS = 3600; // 1 hour
const REFRESH_TOKEN_EXPIRY_DAYS = 30;
const AUTHORIZATION_CODE_EXPIRY_MINUTES = 10;

// Token format prefixes
const CLIENT_ID_PREFIX = 'app_';
const ACCESS_TOKEN_PREFIX = 'oat_';
const REFRESH_TOKEN_PREFIX = 'ort_';

export interface GeneratedClient {
  id: string;
  clientId: string;
  clientSecret: string | null; // null for public clients
  name: string;
  redirectUris: string[];
  allowedScopes: string[];
  isPublic: boolean;
}

export interface AuthorizationCodeResult {
  code: string;
  expiresAt: Date;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

export interface TokenValidationResult {
  valid: boolean;
  userId?: string;
  clientId?: string;
  scopes?: string[];
  error?: string;
}

export class OAuthService {
  constructor(private db: Database) {}

  // ===== CLIENT MANAGEMENT =====

  /**
   * Register a new OAuth client application
   */
  async registerClient(params: {
    userId: string;
    name: string;
    description?: string;
    redirectUris: string[];
    allowedScopes: string[];
    isPublic?: boolean;
    rateLimitPerMinute?: number;
    rateLimitPerHour?: number;
  }): Promise<GeneratedClient> {
    const clientId = `${CLIENT_ID_PREFIX}${crypto.randomUUID()}`;

    let clientSecret: string | null = null;
    let clientSecretHash: string | null = null;
    let clientSecretPrefix: string | null = null;

    // Only generate secret for confidential clients
    if (!params.isPublic) {
      clientSecret = randomBytes(32).toString('base64url');
      clientSecretHash = this.hashToken(clientSecret);
      clientSecretPrefix = clientSecret.substring(0, 8);
    }

    const [client] = await this.db
      .insert(oauthClients)
      .values({
        clientId,
        clientSecretHash,
        clientSecretPrefix,
        name: params.name,
        description: params.description,
        userId: params.userId,
        redirectUris: JSON.stringify(params.redirectUris),
        allowedScopes: params.allowedScopes.join(','),
        isPublic: params.isPublic ?? false,
        rateLimitPerMinute: params.rateLimitPerMinute ?? 60,
        rateLimitPerHour: params.rateLimitPerHour ?? 1000,
      })
      .returning();

    return {
      id: client.id,
      clientId: client.clientId,
      clientSecret, // Only returned once at creation
      name: client.name,
      redirectUris: params.redirectUris,
      allowedScopes: params.allowedScopes,
      isPublic: client.isPublic,
    };
  }

  /**
   * Get client by clientId
   */
  async getClient(clientId: string): Promise<OAuthClient | null> {
    const client = await this.db.query.oauthClients.findFirst({
      where: eq(oauthClients.clientId, clientId),
    });
    return client || null;
  }

  /**
   * Validate client credentials (for confidential clients)
   */
  async validateClient(
    clientId: string,
    clientSecret?: string
  ): Promise<{ valid: boolean; client?: OAuthClient; error?: string }> {
    const client = await this.getClient(clientId);

    if (!client) {
      return { valid: false, error: 'Invalid client_id' };
    }

    if (!client.isActive) {
      return { valid: false, error: 'Client is disabled' };
    }

    // Public clients don't require secret
    if (client.isPublic) {
      return { valid: true, client };
    }

    // Confidential clients require secret
    if (!clientSecret) {
      return { valid: false, error: 'client_secret required' };
    }

    const secretHash = this.hashToken(clientSecret);
    if (secretHash !== client.clientSecretHash) {
      return { valid: false, error: 'Invalid client_secret' };
    }

    return { valid: true, client };
  }

  /**
   * Get all clients owned by a user
   */
  async getUserClients(userId: string): Promise<OAuthClient[]> {
    return this.db.query.oauthClients.findMany({
      where: eq(oauthClients.userId, userId),
    });
  }

  /**
   * Delete a client and all related tokens
   */
  async deleteClient(clientId: string, userId: string): Promise<boolean> {
    const [deleted] = await this.db
      .delete(oauthClients)
      .where(and(eq(oauthClients.clientId, clientId), eq(oauthClients.userId, userId)))
      .returning({ id: oauthClients.id });

    return !!deleted;
  }

  // ===== AUTHORIZATION CODE FLOW =====

  /**
   * Validate redirect URI against registered URIs
   */
  validateRedirectUri(client: OAuthClient, redirectUri: string): boolean {
    const registeredUris: string[] = JSON.parse(client.redirectUris);
    return registeredUris.includes(redirectUri);
  }

  /**
   * Validate requested scopes against allowed scopes
   */
  validateScopes(client: OAuthClient, requestedScopes: string[]): string[] {
    const allowedScopes = client.allowedScopes.split(',');
    return requestedScopes.filter((scope) => allowedScopes.includes(scope));
  }

  /**
   * Create an authorization code
   */
  async createAuthorizationCode(params: {
    clientId: string;
    userId: string;
    redirectUri: string;
    scopes: string[];
    codeChallenge?: string;
    codeChallengeMethod?: 'S256' | 'plain';
  }): Promise<AuthorizationCodeResult> {
    const code = randomBytes(32).toString('base64url');
    const codeHash = this.hashToken(code);
    const expiresAt = new Date(Date.now() + AUTHORIZATION_CODE_EXPIRY_MINUTES * 60 * 1000);

    await this.db.insert(oauthAuthorizationCodes).values({
      clientId: params.clientId,
      userId: params.userId,
      codeHash,
      grantedScopes: params.scopes.join(','),
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      codeChallengeMethod: params.codeChallengeMethod,
      expiresAt,
    });

    return { code, expiresAt };
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeAuthorizationCode(params: {
    code: string;
    clientId: string;
    redirectUri: string;
    codeVerifier?: string;
  }): Promise<{ success: true; tokens: TokenResponse } | { success: false; error: string }> {
    const codeHash = this.hashToken(params.code);

    const authCode = await this.db.query.oauthAuthorizationCodes.findFirst({
      where: eq(oauthAuthorizationCodes.codeHash, codeHash),
    });

    if (!authCode) {
      return { success: false, error: 'Invalid authorization code' };
    }

    // Check if already used
    if (authCode.isUsed) {
      // Security: Revoke all tokens issued from this code family
      await this.revokeTokensForUser(authCode.userId, authCode.clientId);
      return { success: false, error: 'Authorization code already used' };
    }

    // Check expiration
    if (authCode.expiresAt < new Date()) {
      return { success: false, error: 'Authorization code expired' };
    }

    // Validate client
    if (authCode.clientId !== params.clientId) {
      return { success: false, error: 'Client mismatch' };
    }

    // Validate redirect URI
    if (authCode.redirectUri !== params.redirectUri) {
      return { success: false, error: 'Redirect URI mismatch' };
    }

    // Validate PKCE if challenge was provided
    if (authCode.codeChallenge) {
      if (!params.codeVerifier) {
        return { success: false, error: 'code_verifier required' };
      }

      const valid = this.verifyPKCE(
        params.codeVerifier,
        authCode.codeChallenge,
        authCode.codeChallengeMethod || 'plain'
      );

      if (!valid) {
        return { success: false, error: 'Invalid code_verifier' };
      }
    }

    // Mark code as used
    await this.db
      .update(oauthAuthorizationCodes)
      .set({ isUsed: true, usedAt: new Date() })
      .where(eq(oauthAuthorizationCodes.codeHash, codeHash));

    // Generate tokens
    const tokens = await this.issueTokens({
      clientId: authCode.clientId,
      userId: authCode.userId,
      scopes: authCode.grantedScopes.split(','),
    });

    // Log the grant
    await this.logGrant({
      userId: authCode.userId,
      clientId: authCode.clientId,
      action: OAuthGrantAction.TOKEN_ISSUED,
      scopes: authCode.grantedScopes,
    });

    return { success: true, tokens };
  }

  // ===== TOKEN MANAGEMENT =====

  /**
   * Issue access and refresh tokens
   */
  private async issueTokens(params: {
    clientId: string;
    userId: string;
    scopes: string[];
    refreshTokenId?: string;
  }): Promise<TokenResponse> {
    const accessToken = `${ACCESS_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    const accessTokenHash = this.hashToken(accessToken);
    const accessTokenPrefix = accessToken.substring(0, 8);
    const accessExpiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRY_SECONDS * 1000);

    const refreshToken = `${REFRESH_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    const refreshTokenHash = this.hashToken(refreshToken);
    const refreshTokenPrefix = refreshToken.substring(0, 8);
    const refreshExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000
    );

    const scopeString = params.scopes.join(',');

    // Create refresh token first
    const [insertedRefreshToken] = await this.db
      .insert(oauthRefreshTokens)
      .values({
        clientId: params.clientId,
        userId: params.userId,
        tokenHash: refreshTokenHash,
        tokenPrefix: refreshTokenPrefix,
        grantedScopes: scopeString,
        expiresAt: refreshExpiresAt,
      })
      .returning({ id: oauthRefreshTokens.id });

    // Create access token linked to refresh token
    await this.db.insert(oauthAccessTokens).values({
      clientId: params.clientId,
      userId: params.userId,
      tokenHash: accessTokenHash,
      tokenPrefix: accessTokenPrefix,
      grantedScopes: scopeString,
      refreshTokenId: insertedRefreshToken.id,
      expiresAt: accessExpiresAt,
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_EXPIRY_SECONDS,
      refresh_token: refreshToken,
      scope: params.scopes.join(' '),
    };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(params: {
    refreshToken: string;
    clientId: string;
  }): Promise<{ success: true; tokens: TokenResponse } | { success: false; error: string }> {
    const tokenHash = this.hashToken(params.refreshToken);

    const refreshToken = await this.db.query.oauthRefreshTokens.findFirst({
      where: eq(oauthRefreshTokens.tokenHash, tokenHash),
    });

    if (!refreshToken) {
      return { success: false, error: 'Invalid refresh token' };
    }

    if (refreshToken.isRevoked) {
      return { success: false, error: 'Refresh token revoked' };
    }

    if (refreshToken.expiresAt < new Date()) {
      return { success: false, error: 'Refresh token expired' };
    }

    if (refreshToken.clientId !== params.clientId) {
      return { success: false, error: 'Client mismatch' };
    }

    // Generate new access token (same refresh token continues to work)
    const accessToken = `${ACCESS_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
    const accessTokenHash = this.hashToken(accessToken);
    const accessTokenPrefix = accessToken.substring(0, 8);
    const accessExpiresAt = new Date(Date.now() + ACCESS_TOKEN_EXPIRY_SECONDS * 1000);

    await this.db.insert(oauthAccessTokens).values({
      clientId: refreshToken.clientId,
      userId: refreshToken.userId,
      tokenHash: accessTokenHash,
      tokenPrefix: accessTokenPrefix,
      grantedScopes: refreshToken.grantedScopes,
      refreshTokenId: refreshToken.id,
      expiresAt: accessExpiresAt,
    });

    // Log the refresh
    await this.logGrant({
      userId: refreshToken.userId,
      clientId: refreshToken.clientId,
      action: OAuthGrantAction.TOKEN_REFRESHED,
      scopes: refreshToken.grantedScopes,
    });

    return {
      success: true,
      tokens: {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_EXPIRY_SECONDS,
        scope: refreshToken.grantedScopes.replace(/,/g, ' '),
      },
    };
  }

  /**
   * Validate an access token
   */
  async validateAccessToken(token: string): Promise<TokenValidationResult> {
    if (!token.startsWith(ACCESS_TOKEN_PREFIX)) {
      return { valid: false, error: 'Invalid token format' };
    }

    const tokenHash = this.hashToken(token);

    const accessToken = await this.db.query.oauthAccessTokens.findFirst({
      where: eq(oauthAccessTokens.tokenHash, tokenHash),
    });

    if (!accessToken) {
      return { valid: false, error: 'Invalid access token' };
    }

    if (accessToken.isRevoked) {
      return { valid: false, error: 'Access token revoked' };
    }

    if (accessToken.expiresAt < new Date()) {
      return { valid: false, error: 'Access token expired' };
    }

    // Update usage tracking
    await this.db
      .update(oauthAccessTokens)
      .set({
        lastUsedAt: new Date(),
        totalRequests: accessToken.totalRequests + 1,
      })
      .where(eq(oauthAccessTokens.id, accessToken.id));

    return {
      valid: true,
      userId: accessToken.userId,
      clientId: accessToken.clientId,
      scopes: accessToken.grantedScopes.split(','),
    };
  }

  /**
   * Revoke a token (access or refresh)
   */
  async revokeToken(token: string): Promise<boolean> {
    const tokenHash = this.hashToken(token);

    // Try access token first
    if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
      const [updated] = await this.db
        .update(oauthAccessTokens)
        .set({ isRevoked: true, revokedAt: new Date() })
        .where(eq(oauthAccessTokens.tokenHash, tokenHash))
        .returning({ id: oauthAccessTokens.id, userId: oauthAccessTokens.userId, clientId: oauthAccessTokens.clientId });

      if (updated) {
        await this.logGrant({
          userId: updated.userId,
          clientId: updated.clientId,
          action: OAuthGrantAction.REVOKED,
        });
        return true;
      }
    }

    // Try refresh token
    if (token.startsWith(REFRESH_TOKEN_PREFIX)) {
      const [updated] = await this.db
        .update(oauthRefreshTokens)
        .set({ isRevoked: true, revokedAt: new Date(), revokedReason: 'User revoked' })
        .where(eq(oauthRefreshTokens.tokenHash, tokenHash))
        .returning({ id: oauthRefreshTokens.id, userId: oauthRefreshTokens.userId, clientId: oauthRefreshTokens.clientId });

      if (updated) {
        // Also revoke all access tokens from this refresh token
        await this.db
          .update(oauthAccessTokens)
          .set({ isRevoked: true, revokedAt: new Date() })
          .where(eq(oauthAccessTokens.refreshTokenId, updated.id));

        await this.logGrant({
          userId: updated.userId,
          clientId: updated.clientId,
          action: OAuthGrantAction.REVOKED,
        });
        return true;
      }
    }

    return false;
  }

  /**
   * Revoke all tokens for a user/client combination
   */
  private async revokeTokensForUser(userId: string, clientId: string): Promise<void> {
    await this.db
      .update(oauthAccessTokens)
      .set({ isRevoked: true, revokedAt: new Date() })
      .where(and(eq(oauthAccessTokens.userId, userId), eq(oauthAccessTokens.clientId, clientId)));

    await this.db
      .update(oauthRefreshTokens)
      .set({ isRevoked: true, revokedAt: new Date(), revokedReason: 'Security: auth code reuse detected' })
      .where(and(eq(oauthRefreshTokens.userId, userId), eq(oauthRefreshTokens.clientId, clientId)));
  }

  // ===== CONSENT MANAGEMENT =====

  /**
   * Check if user has already consented to this client and scopes
   */
  async getConsent(userId: string, clientId: string): Promise<OAuthConsent | null> {
    const consent = await this.db.query.oauthConsents.findFirst({
      where: and(eq(oauthConsents.userId, userId), eq(oauthConsents.clientId, clientId)),
    });
    return consent || null;
  }

  /**
   * Check if existing consent covers requested scopes
   */
  consentCoversScopes(consent: OAuthConsent, requestedScopes: string[]): boolean {
    const grantedScopes = consent.grantedScopes.split(',');
    return requestedScopes.every((scope) => grantedScopes.includes(scope));
  }

  /**
   * Record user consent
   */
  async grantConsent(params: {
    userId: string;
    clientId: string;
    scopes: string[];
    ipAddress?: string;
    userAgent?: string;
  }): Promise<OAuthConsent> {
    const scopeString = params.scopes.join(',');

    const [consent] = await this.db
      .insert(oauthConsents)
      .values({
        userId: params.userId,
        clientId: params.clientId,
        grantedScopes: scopeString,
      })
      .onConflictDoUpdate({
        target: [oauthConsents.userId, oauthConsents.clientId],
        set: {
          grantedScopes: scopeString,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Log consent grant
    await this.logGrant({
      userId: params.userId,
      clientId: params.clientId,
      action: OAuthGrantAction.CONSENT_GRANTED,
      scopes: scopeString,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    return consent;
  }

  /**
   * Revoke user consent for a client
   */
  async revokeConsent(userId: string, clientId: string): Promise<boolean> {
    // Revoke all tokens
    await this.revokeTokensForUser(userId, clientId);

    // Delete consent record
    const [deleted] = await this.db
      .delete(oauthConsents)
      .where(and(eq(oauthConsents.userId, userId), eq(oauthConsents.clientId, clientId)))
      .returning({ id: oauthConsents.id });

    if (deleted) {
      await this.logGrant({
        userId,
        clientId,
        action: OAuthGrantAction.CONSENT_REVOKED,
      });
      return true;
    }

    return false;
  }

  /**
   * Get all consents for a user
   */
  async getUserConsents(userId: string): Promise<OAuthConsent[]> {
    return this.db.query.oauthConsents.findMany({
      where: eq(oauthConsents.userId, userId),
    });
  }

  /**
   * Get active access tokens for a user
   */
  async getUserActiveTokens(userId: string): Promise<OAuthAccessToken[]> {
    return this.db.query.oauthAccessTokens.findMany({
      where: and(
        eq(oauthAccessTokens.userId, userId),
        eq(oauthAccessTokens.isRevoked, false)
      ),
    });
  }

  // ===== AUDIT LOGGING =====

  /**
   * Log an OAuth grant action
   */
  async logGrant(params: {
    userId: string;
    clientId: string;
    action: OAuthGrantAction;
    scopes?: string;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.db.insert(oauthGrantsLog).values({
      userId: params.userId,
      clientId: params.clientId,
      action: params.action,
      scopes: params.scopes,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    });
  }

  /**
   * Get grant logs for a user
   */
  async getUserGrantLogs(
    userId: string,
    limit = 50
  ): Promise<{ action: string; clientId: string; scopes: string | null; createdAt: Date }[]> {
    const logs = await this.db.query.oauthGrantsLog.findMany({
      where: eq(oauthGrantsLog.userId, userId),
      orderBy: (log, { desc }) => [desc(log.createdAt)],
      limit,
    });
    return logs.map((log) => ({
      action: log.action,
      clientId: log.clientId,
      scopes: log.scopes,
      createdAt: log.createdAt,
    }));
  }

  // ===== UTILITY METHODS =====

  /**
   * Hash a token using SHA-256
   */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * Verify PKCE code challenge
   */
  private verifyPKCE(
    codeVerifier: string,
    codeChallenge: string,
    method: string
  ): boolean {
    if (method === 'plain') {
      return codeVerifier === codeChallenge;
    }

    if (method === 'S256') {
      const hash = createHash('sha256').update(codeVerifier).digest();
      const computed = hash.toString('base64url');
      return computed === codeChallenge;
    }

    return false;
  }

  /**
   * Check if a scope allows a specific operation
   */
  static scopeAllows(grantedScopes: string[], operation: 'read' | 'write'): boolean {
    if (grantedScopes.includes(OAuthScope.INVENTORY_WRITE)) {
      return true; // Write scope implies read
    }
    if (operation === 'read' && grantedScopes.includes(OAuthScope.INVENTORY_READ)) {
      return true;
    }
    return false;
  }
}
