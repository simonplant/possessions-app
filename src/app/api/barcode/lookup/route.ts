import { NextRequest, NextResponse } from 'next/server';
import { getBarcodeService, type BarcodeResult } from '@/services/barcode';
import { logError, logWarning } from '@/lib/error-logger';

/**
 * GET /api/barcode/lookup
 *
 * Look up product information from a barcode (UPC/EAN)
 * Uses Open Food Facts and UPC Item DB APIs
 *
 * Query params:
 * - code: The barcode string to look up (required)
 *
 * Returns:
 * - success: boolean
 * - product: Product information if found
 * - error: Error message if not found
 * - lookupTimeMs: Time taken for lookup
 */
export async function GET(request: NextRequest): Promise<NextResponse<BarcodeResult>> {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.json(
      {
        success: false,
        error: 'Missing barcode code parameter',
        lookupTimeMs: 0,
      },
      { status: 400 }
    );
  }

  try {
    const barcodeService = getBarcodeService();
    const result = await barcodeService.lookupProduct(code);

    // Log successful lookups for analytics
    if (result.success && result.product) {
      console.log(`[Barcode] Found: ${result.product.name} (${result.product.source}) in ${result.lookupTimeMs}ms`);
    } else {
      logWarning(`Barcode not found: ${code}`, {
        route: '/api/barcode/lookup',
        metadata: { code, lookupTimeMs: result.lookupTimeMs },
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    logError(error, {
      route: '/api/barcode/lookup',
      userAction: 'lookupBarcode',
      metadata: { code },
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error during barcode lookup',
        lookupTimeMs: 0,
      },
      { status: 500 }
    );
  }
}
