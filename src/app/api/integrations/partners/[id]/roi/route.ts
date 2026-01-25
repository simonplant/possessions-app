import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError, validateUUIDParam } from '@/lib/api/middleware';
import { safeParseISO8601DateOptional } from '@/lib/validation';
import { logError } from '@/lib/error-logger';

/**
 * Partner ROI API
 * INTEG-003: Partner dashboard - Calculate ROI per integration
 *
 * GET /api/integrations/partners/[id]/roi - Get ROI for a specific partner
 */

const factory = ServiceFactory.getInstance();
const integrationService = factory.getIntegrationService();

type RouteParams = { id: string };

// GET /api/integrations/partners/[id]/roi - Get partner ROI
export const GET = withAuth<RouteParams>(async (request: NextRequest, context, params) => {
  try {
    // Validate UUID
    const idResult = validateUUIDParam(params?.id, 'id');
    if (!idResult.success) return idResult.response;

    const partnerId = idResult.id;
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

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

    // Get ROI data
    const roiData = await integrationService.getPartnerROI(partnerId, dateOptions);

    return NextResponse.json({
      data: roiData,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Partner not found')) {
      return ApiError.notFound('Partner not found');
    }

    logError(error, {
      userId: context.userId,
      route: '/api/integrations/partners/[id]/roi',
      userAction: 'getPartnerROI',
      metadata: { partnerId: params?.id },
    });
    return ApiError.internal('Failed to fetch partner ROI data');
  }
});
