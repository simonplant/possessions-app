import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Label Supplies API
 * HW-INT-001: Label printer marketplace - Include label supply links
 *
 * GET /api/printer-marketplace/supplies - Get label supplies, optionally filtered by printer
 */

const factory = ServiceFactory.getInstance();

// GET /api/printer-marketplace/supplies - Get label supplies
export const GET = withAuth(async (request: NextRequest) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const { searchParams } = new URL(request.url);

    // Parse optional printer ID filter
    const printerId = searchParams.get('printerId') || undefined;

    const supplies = await printerMarketplaceService.getLabelSupplies(printerId);

    return NextResponse.json({ data: supplies });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace/supplies',
      userAction: 'getSupplies',
    });
    return NextResponse.json({ error: 'Failed to load label supplies' }, { status: 500 });
  }
});
