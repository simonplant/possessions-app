import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';

/**
 * OAuth Consent Management Endpoint
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * GET /api/oauth/consents - List user's active OAuth consents
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();

// GET - List user's OAuth consents with client details
export const GET = withAuth(async (_request, { userId }) => {
  const consents = await oauthService.getUserConsents(userId);

  // Fetch client details for each consent
  const data = await Promise.all(
    consents.map(async (consent) => {
      const client = await oauthService.getClient(consent.clientId);
      return {
        id: consent.id,
        clientId: consent.clientId,
        clientName: client?.name || 'Unknown',
        clientDescription: client?.description,
        grantedScopes: consent.grantedScopes.split(','),
        createdAt: consent.createdAt,
        updatedAt: consent.updatedAt,
      };
    })
  );

  return NextResponse.json({ data });
});

// DELETE - Revoke consent for a specific client
export const DELETE = withAuth(async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get('client_id');

  if (!clientId) {
    return ApiError.badRequest('client_id query parameter is required');
  }

  const revoked = await oauthService.revokeConsent(userId, clientId);

  if (!revoked) {
    return ApiError.notFound('Consent');
  }

  return NextResponse.json({
    success: true,
    message: 'Consent revoked and all tokens invalidated',
  });
});
