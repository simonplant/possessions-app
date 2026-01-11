import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError, verifyOwnership } from '@/lib/api/middleware';

/**
 * Deep Link Management API
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * POST /api/deep-links/manage - Refresh or revoke a deep link
 */

const factory = ServiceFactory.getInstance();
const deepLinkService = factory.getDeepLinkService();

// POST /api/deep-links/manage - Manage a deep link (refresh or revoke)
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    linkId: string;
    action: 'refresh' | 'revoke';
    expirationHours?: number;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.linkId || typeof body.linkId !== 'string') {
    return ApiError.badRequest('linkId is required');
  }

  const validActions = ['refresh', 'revoke'];
  if (!body.action || !validActions.includes(body.action)) {
    return ApiError.badRequest('action must be "refresh" or "revoke"');
  }

  // Verify ownership
  await verifyOwnership(userId, 'generatedDeepLinks', body.linkId);

  if (body.action === 'refresh') {
    const refreshed = await deepLinkService.refreshLink(body.linkId, body.expirationHours);

    if (!refreshed) {
      return ApiError.badRequest('Link cannot be refreshed (may be revoked or exhausted)');
    }

    return NextResponse.json({
      data: {
        id: refreshed.id,
        status: refreshed.status,
        expiresAt: refreshed.expiresAt,
        refreshedAt: refreshed.refreshedAt,
        message: 'Link refreshed successfully',
      },
    });
  } else if (body.action === 'revoke') {
    const revoked = await deepLinkService.revokeLink(body.linkId);

    if (!revoked) {
      return ApiError.notFound('Link not found');
    }

    return NextResponse.json({
      data: {
        id: body.linkId,
        status: 'revoked',
        message: 'Link revoked successfully',
      },
    });
  }

  return ApiError.badRequest('Invalid action');
});
