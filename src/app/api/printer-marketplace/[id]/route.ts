import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Single Printer Product API
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 *
 * GET /api/printer-marketplace/[id] - Get printer product details
 */

const factory = ServiceFactory.getInstance();

// Helper to extract ID from URL
function getIdFromUrl(request: NextRequest): string {
  const parts = request.nextUrl.pathname.split('/');
  return parts[parts.length - 1];
}

// GET /api/printer-marketplace/[id] - Get printer product details
export const GET = withAuth(async (request: NextRequest, { userId: _userId }) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const id = getIdFromUrl(request);

    const product = await printerMarketplaceService.getProductById(id);

    if (!product) {
      return NextResponse.json({ error: 'Printer not found' }, { status: 404 });
    }

    // Get compatible supplies
    const supplies = await printerMarketplaceService.getLabelSupplies(id);

    return NextResponse.json({
      data: {
        ...product,
        compatibleSupplies: supplies,
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace/[id]',
      userAction: 'getProduct',
    });
    return NextResponse.json({ error: 'Failed to load printer details' }, { status: 500 });
  }
});
