import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';

/**
 * User Integration Preferences API
 * INTEG-001: User settings allow enabling/disabling integrations
 *
 * GET /api/integrations/preferences - Get user's integration preferences
 * PUT /api/integrations/preferences - Update a preference
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// GET /api/integrations/preferences - Get all preferences
export const GET = withAuth(async (_request, { userId }) => {
  const preferences = await integrationService.getUserPreferences(userId);

  return NextResponse.json({
    preferences: preferences.map((pref) => ({
      partnerId: pref.partnerId,
      enabled: pref.enabled,
      settings: pref.settings,
      updatedAt: pref.updatedAt,
    })),
  });
});

// PUT /api/integrations/preferences - Update a preference
export const PUT = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    partnerId: string;
    enabled: boolean;
    settings?: Record<string, unknown>;
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.partnerId || typeof body.partnerId !== 'string') {
    return ApiError.badRequest('partnerId is required');
  }

  if (typeof body.enabled !== 'boolean') {
    return ApiError.badRequest('enabled must be a boolean');
  }

  // Verify partner exists and is active
  const partner = await integrationService.getPartner(body.partnerId);
  if (!partner || partner.status !== 'active') {
    return ApiError.notFound('Partner not found or not active');
  }

  const preference = await integrationService.setUserPreference(
    userId,
    body.partnerId,
    body.enabled,
    body.settings
  );

  return NextResponse.json({
    preference: {
      partnerId: preference.partnerId,
      enabled: preference.enabled,
      settings: preference.settings,
      updatedAt: preference.updatedAt,
    },
  });
});
