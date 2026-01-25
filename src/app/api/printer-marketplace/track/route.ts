import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Affiliate Link Tracking API
 * HW-INT-001: Label printer marketplace - Track printer purchase conversions
 *
 * POST /api/printer-marketplace/track - Track affiliate link click
 */

const factory = ServiceFactory.getInstance();

// POST /api/printer-marketplace/track - Track affiliate link click
export const POST = withAuth(async (request: NextRequest, { userId }) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const body = await request.json();

    const { productId, placement, deviceType } = body;

    if (!productId) {
      return NextResponse.json({ error: 'productId is required' }, { status: 400 });
    }

    // Generate affiliate link with tracking
    const linkResult = await printerMarketplaceService.generateAffiliateLink(productId, {
      userId,
      sourceType: 'printer_marketplace',
      sourceId: productId,
      placement: placement || 'product_card',
      deviceType: deviceType,
    });

    if (!linkResult) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    // Track the click
    const trackResult = await printerMarketplaceService.trackClick(productId, {
      userId,
      sourceType: 'printer_marketplace',
      sourceId: productId,
      placement: placement || 'product_card',
      deviceType: deviceType,
    });

    if (!trackResult.success) {
      return NextResponse.json({ error: trackResult.error }, { status: 500 });
    }

    return NextResponse.json({
      data: {
        url: linkResult.url,
        trackingId: linkResult.trackingId,
        clickId: trackResult.clickId,
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace/track',
      userAction: 'trackClick',
    });
    return NextResponse.json({ error: 'Failed to track click' }, { status: 500 });
  }
});
