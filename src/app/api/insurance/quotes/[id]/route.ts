import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();

type RouteParams = { id: string };

// GET /api/insurance/quotes/[id] - Get a specific quote
export const GET = withAuth<RouteParams>(async (_request, { userId }, params) => {
  const service = factory.getHomeInsuranceQuoteService();

  const quote = await service.getQuote(params!.id, userId);

  if (!quote) {
    return ApiError.notFound('Quote');
  }

  return NextResponse.json({ data: quote });
});

// POST /api/insurance/quotes/[id] - Perform actions on a quote (select, click, purchase)
export const POST = withAuth<RouteParams>(async (request, { userId }, params) => {
  const body = await request.json();
  const { action, policyNumber } = body;

  if (!action) {
    return ApiError.badRequest('Action is required');
  }

  const validActions = ['select', 'click', 'purchase'];
  if (!validActions.includes(action)) {
    return ApiError.badRequest(`Invalid action. Must be one of: ${validActions.join(', ')}`);
  }

  const quoteId = params!.id;

  try {
    const service = factory.getHomeInsuranceQuoteService();

    switch (action) {
      case 'select': {
        const quote = await service.selectQuote(quoteId, userId);
        if (!quote) {
          return ApiError.notFound('Quote');
        }
        return NextResponse.json({ data: quote });
      }

      case 'click': {
        // Get device info from request headers
        const userAgent = request.headers.get('user-agent') || undefined;
        const deviceType = userAgent?.includes('Mobile')
          ? 'mobile'
          : userAgent?.includes('Tablet')
            ? 'tablet'
            : 'desktop';

        const result = await service.trackPurchaseClick(quoteId, userId, {
          deviceType: deviceType as 'mobile' | 'tablet' | 'desktop',
          userAgent,
        });

        if (!result) {
          return ApiError.notFound('Quote');
        }

        return NextResponse.json({
          data: {
            quote: result.quote,
            trackingId: result.trackingId,
            purchaseUrl: result.quote.purchaseUrl,
          },
        });
      }

      case 'purchase': {
        const quote = await service.recordPurchase(quoteId, userId, {
          policyNumber,
        });

        if (!quote) {
          return ApiError.notFound('Quote');
        }

        return NextResponse.json({ data: quote });
      }

      default:
        return ApiError.badRequest('Invalid action');
    }
  } catch (error) {
    logError(error, {
      userId,
      route: `/api/insurance/quotes/${quoteId}`,
      userAction: action,
    });

    return NextResponse.json(
      { error: 'Failed to perform action. Please try again.' },
      { status: 500 }
    );
  }
});
