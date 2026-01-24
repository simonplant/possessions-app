import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError, parseJsonBody } from '@/lib/api/middleware';
import { OAuthScope, OAuthGrantAction } from '@/db/schema';

/**
 * OAuth Authorization Endpoint
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * GET /api/oauth/authorize - Show consent screen info
 * POST /api/oauth/authorize - Grant consent and get authorization code
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();

// GET - Validate authorization request and return client info for consent screen
export const GET = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);

  const clientId = searchParams.get('client_id');
  const redirectUri = searchParams.get('redirect_uri');
  const responseType = searchParams.get('response_type');
  const scope = searchParams.get('scope');
  const state = searchParams.get('state');
  const codeChallenge = searchParams.get('code_challenge');
  const codeChallengeMethod = searchParams.get('code_challenge_method');

  // Validate required parameters
  if (!clientId) {
    return ApiError.badRequest('client_id is required');
  }

  if (!redirectUri) {
    return ApiError.badRequest('redirect_uri is required');
  }

  if (responseType !== 'code') {
    return ApiError.badRequest('response_type must be "code"');
  }

  // Validate client
  const client = await oauthService.getClient(clientId);
  if (!client || !client.isActive) {
    return ApiError.badRequest('Invalid client_id');
  }

  // Validate redirect URI
  if (!oauthService.validateRedirectUri(client, redirectUri)) {
    return ApiError.badRequest('Invalid redirect_uri');
  }

  // Parse and validate scopes
  const requestedScopes = scope ? scope.split(' ') : [];
  if (requestedScopes.length === 0) {
    return ApiError.badRequest('scope is required');
  }

  const validScopes = oauthService.validateScopes(client, requestedScopes);
  if (validScopes.length === 0) {
    return ApiError.badRequest('No valid scopes requested');
  }

  // Validate PKCE for public clients
  if (client.isPublic && !codeChallenge) {
    return ApiError.badRequest('code_challenge is required for public clients');
  }

  if (codeChallenge && codeChallengeMethod && !['S256', 'plain'].includes(codeChallengeMethod)) {
    return ApiError.badRequest('code_challenge_method must be S256 or plain');
  }

  // Check for existing consent
  const existingConsent = await oauthService.getConsent(userId, clientId);
  const hasFullConsent =
    existingConsent && oauthService.consentCoversScopes(existingConsent, validScopes);

  // Return consent screen data
  return NextResponse.json({
    data: {
      client: {
        name: client.name,
        description: client.description,
      },
      scopes: validScopes.map((s) => ({
        id: s,
        name: s === OAuthScope.INVENTORY_READ ? 'Read Inventory' : 'Full Inventory Access',
        description:
          s === OAuthScope.INVENTORY_READ
            ? 'View your items, locations, and containers'
            : 'View and modify your inventory data',
      })),
      hasExistingConsent: hasFullConsent,
      state,
    },
  });
});

// POST - Grant consent and generate authorization code
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    client_id: string;
    redirect_uri: string;
    scope: string;
    state?: string;
    code_challenge?: string;
    code_challenge_method?: 'S256' | 'plain';
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.client_id) {
    return ApiError.badRequest('client_id is required');
  }

  if (!body.redirect_uri) {
    return ApiError.badRequest('redirect_uri is required');
  }

  if (!body.scope) {
    return ApiError.badRequest('scope is required');
  }

  // Validate client
  const client = await oauthService.getClient(body.client_id);
  if (!client || !client.isActive) {
    return ApiError.badRequest('Invalid client_id');
  }

  // Validate redirect URI
  if (!oauthService.validateRedirectUri(client, body.redirect_uri)) {
    return ApiError.badRequest('Invalid redirect_uri');
  }

  // Parse and validate scopes
  const requestedScopes = body.scope.split(' ');
  const validScopes = oauthService.validateScopes(client, requestedScopes);
  if (validScopes.length === 0) {
    return ApiError.badRequest('No valid scopes requested');
  }

  // Validate PKCE for public clients
  if (client.isPublic && !body.code_challenge) {
    return ApiError.badRequest('code_challenge is required for public clients');
  }

  // Get IP and user agent for audit
  const ipAddress =
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const userAgent = request.headers.get('user-agent') || 'unknown';

  // Record consent
  await oauthService.grantConsent({
    userId,
    clientId: body.client_id,
    scopes: validScopes,
    ipAddress,
    userAgent,
  });

  // Log authorization
  await oauthService.logGrant({
    userId,
    clientId: body.client_id,
    action: OAuthGrantAction.AUTHORIZED,
    scopes: validScopes.join(','),
    ipAddress,
    userAgent,
  });

  // Generate authorization code
  const { code, expiresAt } = await oauthService.createAuthorizationCode({
    clientId: body.client_id,
    userId,
    redirectUri: body.redirect_uri,
    scopes: validScopes,
    codeChallenge: body.code_challenge,
    codeChallengeMethod: body.code_challenge_method,
  });

  // Build redirect URL
  const redirectUrl = new URL(body.redirect_uri);
  redirectUrl.searchParams.set('code', code);
  if (body.state) {
    redirectUrl.searchParams.set('state', body.state);
  }

  return NextResponse.json({
    data: {
      redirect_uri: redirectUrl.toString(),
      code,
      expires_at: expiresAt.toISOString(),
    },
  });
});
