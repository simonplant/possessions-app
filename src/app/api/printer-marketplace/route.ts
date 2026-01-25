import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api/middleware';
import { logError } from '@/lib/error-logger';

/**
 * Printer Marketplace API
 * HW-INT-001: Label printer marketplace - Brother, DYMO, Rollo affiliate
 *
 * GET /api/printer-marketplace - List printer products with optional filters
 */

const factory = ServiceFactory.getInstance();

// GET /api/printer-marketplace - List printer products
export const GET = withAuth(async (request: NextRequest) => {
  try {
    const printerMarketplaceService = factory.getPrinterMarketplaceService();
    const { searchParams } = new URL(request.url);

    // Parse filter options
    const brand = searchParams.get('brand') as 'Brother' | 'DYMO' | 'Rollo' | null;
    const useCase = searchParams.get('useCase') as
      | 'home'
      | 'office'
      | 'warehouse'
      | 'mobile'
      | 'all'
      | null;
    const connectionType = searchParams.get('connectionType') as
      | 'bluetooth'
      | 'usb'
      | 'wifi'
      | null;
    const maxPriceStr = searchParams.get('maxPrice');
    const maxPrice = maxPriceStr ? parseFloat(maxPriceStr) : undefined;
    const inStockStr = searchParams.get('inStock');
    const inStock = inStockStr === 'true' ? true : inStockStr === 'false' ? false : undefined;

    const products = await printerMarketplaceService.getProducts({
      brand: brand || undefined,
      useCase: useCase || undefined,
      connectionType: connectionType || undefined,
      maxPrice,
      inStock,
    });

    return NextResponse.json({ data: products });
  } catch (error) {
    logError(error, {
      route: '/api/printer-marketplace',
      userAction: 'listProducts',
    });
    return NextResponse.json({ error: 'Failed to load printer products' }, { status: 500 });
  }
});
