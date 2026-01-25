import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import type { AmazonMatchResult } from '@/services/amazon-product/types';

/**
 * POST /api/amazon/match
 *
 * Match an item to an Amazon product using name, UPC, category, or brand.
 * Returns the best match with confidence score and alternatives.
 *
 * Body:
 * - itemName: Name of the item to match (required)
 * - upc: UPC barcode for exact matching (optional)
 * - category: Item category for better matching (optional)
 * - brand: Item brand for filtering (optional)
 *
 * Returns:
 * - success: boolean
 * - match: Best matching Amazon product (if found)
 * - confidence: Match confidence score (0-1)
 * - matchType: How the match was made (upc, name, ai_suggestion, none)
 * - alternatives: Other potential matches
 * - error: Error message if matching failed
 */
export async function POST(request: NextRequest): Promise<NextResponse<AmazonMatchResult>> {
  try {
    const body = await request.json();
    const { itemName, upc, category, brand } = body;

    if (!itemName || typeof itemName !== 'string') {
      return NextResponse.json(
        {
          success: false,
          confidence: 0,
          matchType: 'none' as const,
          error: 'Missing or invalid itemName parameter',
        },
        { status: 400 }
      );
    }

    const factory = ServiceFactory.getInstance();
    const amazonService = factory.getAmazonProductService();

    const result = await amazonService.matchItem(itemName, {
      upc,
      category,
      brand,
    });

    return NextResponse.json(result);
  } catch (error) {
    logError(error, {
      route: '/api/amazon/match',
      userAction: 'matchAmazonProduct',
    });

    return NextResponse.json(
      {
        success: false,
        confidence: 0,
        matchType: 'none' as const,
        error: 'Internal server error during Amazon matching',
      },
      { status: 500 }
    );
  }
}
