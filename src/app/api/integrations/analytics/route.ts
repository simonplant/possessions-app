import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';
import type { PartnerType } from '@/db/schema';

/**
 * Integration Analytics API
 * INTEG-001: Analytics track usage by integration type
 *
 * GET /api/integrations/analytics - Get analytics for a partner or by type
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// Valid partner types
const validPartnerTypes: PartnerType[] = [
  'affiliate',
  'data_enrichment',
  'marketplace',
  'insurance',
  'moving',
  'storage',
];

// GET /api/integrations/analytics - Get analytics
export const GET = withAuth(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get('partnerId');
  const type = searchParams.get('type') as PartnerType | null;
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');

  // Validate type if provided
  if (type && !validPartnerTypes.includes(type)) {
    return ApiError.badRequest(
      `Invalid partner type. Must be one of: ${validPartnerTypes.join(', ')}`
    );
  }

  // Parse dates if provided
  const dateOptions: { startDate?: Date; endDate?: Date } = {};
  if (startDate) {
    const parsed = new Date(startDate);
    if (isNaN(parsed.getTime())) {
      return ApiError.badRequest('Invalid startDate format. Use ISO 8601 format.');
    }
    dateOptions.startDate = parsed;
  }
  if (endDate) {
    const parsed = new Date(endDate);
    if (isNaN(parsed.getTime())) {
      return ApiError.badRequest('Invalid endDate format. Use ISO 8601 format.');
    }
    dateOptions.endDate = parsed;
  }

  // Get analytics by partner ID or by type
  if (partnerId) {
    // Verify partner exists
    const partner = await integrationService.getPartner(partnerId);
    if (!partner) {
      return ApiError.notFound('Partner not found');
    }

    const analytics = await integrationService.getPartnerAnalytics(partnerId, dateOptions);

    return NextResponse.json({
      data: {
        partnerId,
        partnerName: partner.name,
        ...analytics,
      },
    });
  }

  if (type) {
    // Get analytics grouped by partner for a type
    const analytics = await integrationService.getAnalyticsByType(type);

    return NextResponse.json({
      data: {
        type,
        partners: analytics,
        summary: {
          totalClicks: analytics.reduce((sum, p) => sum + p.clicks, 0),
          totalConversions: analytics.reduce((sum, p) => sum + p.conversions, 0),
          totalRevenue: analytics.reduce((sum, p) => sum + p.revenue, 0),
        },
      },
    });
  }

  // Return aggregated analytics across all partners
  const activePartners = await integrationService.getActivePartners();

  const partnerAnalytics = await Promise.all(
    activePartners.map(async (partner) => {
      const analytics = await integrationService.getPartnerAnalytics(partner.id, dateOptions);
      return {
        partnerId: partner.id,
        partnerName: partner.name,
        partnerType: partner.type,
        ...analytics,
      };
    })
  );

  // Group by type
  const byType: Record<string, typeof partnerAnalytics> = {};
  for (const analytics of partnerAnalytics) {
    if (!byType[analytics.partnerType]) {
      byType[analytics.partnerType] = [];
    }
    byType[analytics.partnerType].push(analytics);
  }

  // Calculate totals
  const summary = {
    totalClicks: partnerAnalytics.reduce((sum, p) => sum + p.totalClicks, 0),
    totalConversions: partnerAnalytics.reduce((sum, p) => sum + p.totalConversions, 0),
    totalRevenue: partnerAnalytics.reduce((sum, p) => sum + p.totalRevenue, 0),
    partnerCount: activePartners.length,
  };

  return NextResponse.json({
    data: {
      byType,
      partners: partnerAnalytics,
      summary,
    },
  });
});
