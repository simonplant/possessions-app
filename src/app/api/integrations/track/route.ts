import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api/middleware';
import { IntegrationContext } from '@/services/integration';
import { validateRedirectUrl } from '@/lib/url-validation';

/**
 * Integration Click Tracking API
 * INTEG-001: Affiliate link tracking with attribution
 *
 * POST /api/integrations/track - Track a link click
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// POST /api/integrations/track - Track a click
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{
    partnerId: string;
    targetUrl: string;
    sourceType: string;
    sourceId?: string;
    placement?: string;
    deviceType?: 'mobile' | 'tablet' | 'desktop';
    abTestId?: string;
    abVariant?: 'control' | 'variant_a' | 'variant_b';
  }>(request);

  if (!parsed.success) return parsed.response;

  const body = parsed.data;

  // Validate required fields
  if (!body.partnerId || typeof body.partnerId !== 'string') {
    return ApiError.badRequest('partnerId is required');
  }

  if (!body.targetUrl || typeof body.targetUrl !== 'string') {
    return ApiError.badRequest('targetUrl is required');
  }

  if (!body.sourceType || typeof body.sourceType !== 'string') {
    return ApiError.badRequest('sourceType is required');
  }

  // Validate targetUrl is a valid URL and domain is whitelisted
  const urlValidation = validateRedirectUrl(body.targetUrl);
  if (!urlValidation.valid) {
    return ApiError.badRequest(urlValidation.error || 'Invalid targetUrl');
  }

  // Verify partner exists and is active
  const partner = await integrationService.getPartner(body.partnerId);
  if (!partner || partner.status !== 'active') {
    return ApiError.notFound('Partner not found or not active');
  }

  // Check if user has this integration enabled
  const isEnabled = await integrationService.isIntegrationEnabled(userId, body.partnerId);
  if (!isEnabled) {
    return ApiError.badRequest('Integration is disabled for this user');
  }

  // Check rate limit
  const withinLimit = await integrationService.checkRateLimit(body.partnerId);
  if (!withinLimit) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please try again later.' },
      { status: 429 }
    );
  }

  // Get user-agent from request headers
  const userAgent = request.headers.get('user-agent') || undefined;

  // Build context
  const context: IntegrationContext = {
    userId,
    sourceType: body.sourceType,
    sourceId: body.sourceId,
    placement: body.placement,
    deviceType: body.deviceType,
    userAgent,
  };

  // Generate affiliate link
  const affiliateUrl = await integrationService.generateAffiliateLink({
    partnerId: body.partnerId,
    targetUrl: body.targetUrl,
    context,
  });

  // Track the click
  const click = await integrationService.trackClick({
    partnerId: body.partnerId,
    targetUrl: body.targetUrl,
    context,
    affiliateParams: partner.affiliateId ? { affiliate_id: partner.affiliateId } : undefined,
    abTestId: body.abTestId,
    abVariant: body.abVariant,
  });

  return NextResponse.json({
    data: {
      clickId: click.id,
      affiliateUrl,
      tracked: true,
    },
  });
});
