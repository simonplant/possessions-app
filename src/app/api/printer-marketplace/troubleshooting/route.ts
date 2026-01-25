import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Troubleshooting Resources API
 * HW-INT-001: Label printer marketplace - Support troubleshooting resources
 *
 * GET /api/printer-marketplace/troubleshooting - Get troubleshooting resources
 */

const factory = ServiceFactory.getInstance();

// GET /api/printer-marketplace/troubleshooting - Get troubleshooting resources
export const GET = withAuth(async (request: NextRequest) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const { searchParams } = new URL(request.url);

    // Optional: Get printer-specific URLs
    const printerId = searchParams.get('printerId');

    if (printerId) {
      const [setupGuide, troubleshooting] = await Promise.all([
        printerMarketplaceService.getSetupGuideUrl(printerId),
        printerMarketplaceService.getTroubleshootingUrl(printerId),
      ]);

      return NextResponse.json({
        data: {
          printerId,
          setupGuide,
          troubleshooting,
        },
      });
    }

    // Return all resources
    const resources = await printerMarketplaceService.getTroubleshootingResources();

    return NextResponse.json({ data: resources });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace/troubleshooting',
      userAction: 'getTroubleshootingResources',
    });
    return NextResponse.json({ error: 'Failed to load troubleshooting resources' }, { status: 500 });
  }
});
