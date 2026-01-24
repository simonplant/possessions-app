import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withRateLimit, RATE_LIMITS } from '@/lib/api/middleware';

/**
 * OAuth Token Revocation Endpoint
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * POST /api/oauth/revoke - Revoke an access or refresh token
 *
 * Follows RFC 7009 - OAuth 2.0 Token Revocation
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();

// POST - Revoke a token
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
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'Invalid Content-Type' },
      { status: 400 }
    );
  }

  const token = body.token;
  const clientId = body.client_id;
  const clientSecret = body.client_secret;

  if (!token) {
    return NextResponse.json(
      { error: 'invalid_request', error_description: 'token is required' },
      { status: 400 }
    );
  }

  // Validate client credentials (optional per spec, but recommended)
  if (clientId) {
    const clientValidation = await oauthService.validateClient(clientId, clientSecret);
    if (!clientValidation.valid) {
      return NextResponse.json(
        { error: 'invalid_client', error_description: clientValidation.error },
        { status: 401 }
      );
    }
  }

  // Revoke the token
  await oauthService.revokeToken(token);

  // Per RFC 7009, always return 200 OK even if token doesn't exist
  // This prevents token enumeration attacks
  return new NextResponse(null, { status: 200 });
});
