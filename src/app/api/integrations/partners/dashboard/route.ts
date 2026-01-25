import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';
import { safeParseISO8601DateOptional } from '@/lib/validation';
import { logError } from '@/lib/error-logger';

/**
 * Partner Dashboard API
 * INTEG-003: Partner dashboard - Track affiliate performance
 *
 * GET /api/integrations/partners/dashboard - Get dashboard overview with metrics
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// GET /api/integrations/partners/dashboard - Get dashboard overview
export const GET = withAuth(async (request: NextRequest, context) => {
  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const view = searchParams.get('view') || 'overview';

    // Validate date parameters
    const startDateResult = safeParseISO8601DateOptional(startDateParam, { fieldName: 'startDate' });
    if (startDateResult && !startDateResult.success) {
      return ApiError.badRequest(startDateResult.error);
    }

    const endDateResult = safeParseISO8601DateOptional(endDateParam, { fieldName: 'endDate' });
    if (endDateResult && !endDateResult.success) {
      return ApiError.badRequest(endDateResult.error);
    }

    const dateOptions: { startDate?: Date; endDate?: Date } = {};
    if (startDateResult?.value) {
      dateOptions.startDate = startDateResult.value;
    }
    if (endDateResult?.value) {
      dateOptions.endDate = endDateResult.value;
    }

    // Get all dashboard data in parallel
    const [overview, topPartners, trends, opportunities] = await Promise.all([
      integrationService.getDashboardOverview(dateOptions),
      integrationService.getTopPartners({ ...dateOptions, limit: 10, sortBy: 'revenue' }),
      integrationService.getPerformanceTrends({ ...dateOptions, granularity: 'day' }),
      integrationService.getOptimizationOpportunities(dateOptions),
    ]);

    // Return based on view parameter
    if (view === 'overview') {
      return NextResponse.json({
        data: {
          overview,
          topPartners: topPartners.slice(0, 5),
          recentTrends: trends.slice(-7),
          alertCount: opportunities.length,
        },
      });
    }

    if (view === 'partners') {
      return NextResponse.json({
        data: {
          partners: topPartners,
          summary: {
            totalPartners: topPartners.length,
            totalRevenue: topPartners.reduce((sum, p) => sum + p.revenue, 0),
            totalClicks: topPartners.reduce((sum, p) => sum + p.clicks, 0),
          },
        },
      });
    }

    if (view === 'trends') {
      return NextResponse.json({
        data: {
          trends,
          summary: {
            totalDays: trends.length,
            avgDailyClicks: trends.length > 0
              ? trends.reduce((sum, t) => sum + t.clicks, 0) / trends.length
              : 0,
            avgDailyRevenue: trends.length > 0
              ? trends.reduce((sum, t) => sum + t.revenue, 0) / trends.length
              : 0,
          },
        },
      });
    }

    if (view === 'opportunities') {
      return NextResponse.json({
        data: {
          opportunities,
          summary: {
            underperforming: opportunities.filter((o) => o.type === 'underperforming').length,
            highPotential: opportunities.filter((o) => o.type === 'high_potential').length,
            inactive: opportunities.filter((o) => o.type === 'inactive').length,
          },
        },
      });
    }

    // Full dashboard data
    return NextResponse.json({
      data: {
        overview,
        topPartners,
        trends,
        opportunities,
      },
    });
  } catch (error) {
    logError(error, {
      userId: context.userId,
      route: '/api/integrations/partners/dashboard',
      userAction: 'getDashboard',
    });
    return ApiError.internal('Failed to fetch partner dashboard data');
  }
});
