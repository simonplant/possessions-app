import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api/middleware';
import { safeParseISO8601DateOptional } from '@/lib/validation';
import { logError } from '@/lib/error-logger';

/**
 * Partner Analytics Export API
 * INTEG-003: Partner dashboard - Export reports for business review
 *
 * GET /api/integrations/analytics/export - Export analytics to CSV
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

// GET /api/integrations/analytics/export - Export analytics report
export const GET = withAuth(async (request: NextRequest, context) => {
  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const partnerId = searchParams.get('partnerId');
    const format = searchParams.get('format') || 'csv';

    // Validate format
    if (format !== 'csv') {
      return ApiError.badRequest('Only CSV format is currently supported');
    }

    // Validate date parameters
    const startDateResult = safeParseISO8601DateOptional(startDateParam, { fieldName: 'startDate' });
    if (startDateResult && !startDateResult.success) {
      return ApiError.badRequest(startDateResult.error);
    }

    const endDateResult = safeParseISO8601DateOptional(endDateParam, { fieldName: 'endDate' });
    if (endDateResult && !endDateResult.success) {
      return ApiError.badRequest(endDateResult.error);
    }

    // Verify partner exists if specified
    if (partnerId) {
      const partner = await integrationService.getPartner(partnerId);
      if (!partner) {
        return ApiError.notFound('Partner not found');
      }
    }

    const exportOptions: { startDate?: Date; endDate?: Date; partnerId?: string } = {};
    if (startDateResult?.value) {
      exportOptions.startDate = startDateResult.value;
    }
    if (endDateResult?.value) {
      exportOptions.endDate = endDateResult.value;
    }
    if (partnerId) {
      exportOptions.partnerId = partnerId;
    }

    // Generate CSV report
    const csvContent = await integrationService.exportAnalyticsReport(exportOptions);

    // Generate filename with date range
    const startStr = exportOptions.startDate
      ? exportOptions.startDate.toISOString().split('T')[0]
      : 'all';
    const endStr = exportOptions.endDate
      ? exportOptions.endDate.toISOString().split('T')[0]
      : 'now';
    const partnerStr = partnerId ? `_${partnerId}` : '';
    const filename = `partner_analytics${partnerStr}_${startStr}_to_${endStr}.csv`;

    // Return CSV file
    return new NextResponse(csvContent, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    logError(error, {
      userId: context.userId,
      route: '/api/integrations/analytics/export',
      userAction: 'exportAnalytics',
    });
    return ApiError.internal('Failed to export analytics report');
  }
});
