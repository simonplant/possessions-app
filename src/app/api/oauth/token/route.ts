import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withRateLimit, RATE_LIMITS } from '@/lib/api/middleware';

/**
 * OAuth Token Endpoint
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * POST /api/oauth/token - Exchange authorization code or refresh token for access token
 *
 * Supports:
 * - grant_type=authorization_code (with PKCE support)
 * - grant_type=refresh_token
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();

// Error response helper following OAuth 2.0 spec
function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json({ error, error_description: description }, { status });
}

// POST - Exchange code or refresh token for access token
export const POST = withRateLimit(RATE_LIMITS.auth, async (request: NextRequest) => {
  // Parse form data (OAuth spec uses application/x-www-form-urlencoded)
  let body: Record<string, string>;
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const formData = await request.formData();
    body = Object.fromEntries(formData.entries()) as Record<string, string>;
  } else if (contentType.includes('application/json')) {
    body = await request.json();
  } else {
    return oauthError(
      'invalid_request',
      'Content-Type must be application/x-www-form-urlencoded or application/json'
    );
  }

  const grantType = body.grant_type;
  const clientId = body.client_id;
  const clientSecret = body.client_secret;

  // Validate client
  const clientValidation = await oauthService.validateClient(clientId, clientSecret);
  if (!clientValidation.valid) {
    return oauthError('invalid_client', clientValidation.error || 'Invalid client credentials', 401);
  }

  const client = clientValidation.client!;

  // Handle authorization_code grant
  if (grantType === 'authorization_code') {
    const code = body.code;
    const redirectUri = body.redirect_uri;
    const codeVerifier = body.code_verifier;

    if (!code) {
      return oauthError('invalid_request', 'code is required');
    }

    if (!redirectUri) {
      return oauthError('invalid_request', 'redirect_uri is required');
    }

    // PKCE is required for public clients
    if (client.isPublic && !codeVerifier) {
      return oauthError('invalid_request', 'code_verifier is required for public clients');
    }

    const result = await oauthService.exchangeAuthorizationCode({
      code,
      clientId,
      redirectUri,
      codeVerifier,
    });

    if (!result.success) {
      return oauthError('invalid_grant', result.error);
    }

    return NextResponse.json(result.tokens);
  }

  // Handle refresh_token grant
  if (grantType === 'refresh_token') {
    const refreshToken = body.refresh_token;

    if (!refreshToken) {
      return oauthError('invalid_request', 'refresh_token is required');
    }

    const result = await oauthService.refreshAccessToken({
      refreshToken,
      clientId,
    });

    if (!result.success) {
      return oauthError('invalid_grant', result.error);
    }

    return NextResponse.json(result.tokens);
  }

  return oauthError('unsupported_grant_type', 'grant_type must be authorization_code or refresh_token');
});
