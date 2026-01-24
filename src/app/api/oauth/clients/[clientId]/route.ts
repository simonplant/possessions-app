import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';

/**
 * OAuth Client Management by ID
 * INT-005: OAuth provider - Third-party agent authorization
 *
 * DELETE /api/oauth/clients/[clientId] - Delete an OAuth client
 */

const factory = ServiceFactory.getInstance();
const oauthService = factory.getOAuthService();

type RouteParams = { clientId: string };

// DELETE - Delete an OAuth client
export const DELETE = withAuth<RouteParams>(
  async (_request: NextRequest, { userId }, params) => {
    const clientId = params?.clientId;

    if (!clientId) {
      return ApiError.badRequest('clientId is required');
    }

    const deleted = await oauthService.deleteClient(clientId, userId);

    if (!deleted) {
      return ApiError.notFound('OAuth client');
    }

    return NextResponse.json({ success: true, message: 'OAuth client deleted' });
  }
);
