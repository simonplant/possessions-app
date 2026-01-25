import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import type { BuyAgainContext } from '@/services/amazon-product/types';

/**
 * Response type for buy-again API
 */
interface BuyAgainResponse {
  success: boolean;
  data?: BuyAgainContext;
  error?: string;
}

/**
 * GET /api/amazon/buy-again
 *
 * Get "Buy Again" context for an item, including Amazon affiliate link and pricing.
 * Requires authentication.
 *
 * Query params:
 * - itemId: The item ID to get buy again context for (required)
 *
 * Returns:
 * - success: boolean
 * - data: Buy again context with affiliate link and pricing
 * - error: Error message if not found
 */
export async function GET(request: NextRequest): Promise<NextResponse<BuyAgainResponse>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      {
        success: false,
        error: 'Authentication required',
      },
      { status: 401 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const itemId = searchParams.get('itemId');

  if (!itemId) {
    return NextResponse.json(
      {
        success: false,
        error: 'Missing itemId parameter',
      },
      { status: 400 }
    );
  }

  try {
    // Fetch the item and verify ownership
    const item = await db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, session.user.id)),
    });

    if (!item) {
      return NextResponse.json(
        {
          success: false,
          error: 'Item not found',
        },
        { status: 404 }
      );
    }

    const factory = ServiceFactory.getInstance();
    const amazonService = factory.getAmazonProductService();

    // Extract ASIN from aiExtractedData if available
    const aiData = item.aiExtractedData as Record<string, unknown> | null;
    const asin = aiData?.amazonAsin as string | undefined;
    const purchasePrice = item.purchasePrice ? parseFloat(item.purchasePrice) : undefined;

    const context = await amazonService.getBuyAgainContext(itemId, item.name, {
      asin,
      purchasePrice,
    });

    if (!context) {
      return NextResponse.json({
        success: false,
        error: 'Could not find matching Amazon product',
      });
    }

    return NextResponse.json({
      success: true,
      data: context,
    });
  } catch (error) {
    logError(error, {
      route: '/api/amazon/buy-again',
      userAction: 'getBuyAgainContext',
      userId: session.user.id,
      metadata: { itemId },
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error',
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/amazon/buy-again
 *
 * Link an item to an Amazon product for future buy-again access.
 * Stores the ASIN in the item's aiExtractedData.
 *
 * Body:
 * - itemId: The item ID to link (required)
 * - asin: Amazon ASIN to link to (required)
 *
 * Returns:
 * - success: boolean
 * - error: Error message if linking failed
 */
export async function POST(request: NextRequest): Promise<NextResponse<{ success: boolean; error?: string }>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      {
        success: false,
        error: 'Authentication required',
      },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const { itemId, asin } = body;

    if (!itemId || !asin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing itemId or asin parameter',
        },
        { status: 400 }
      );
    }

    // Validate ASIN format
    if (!/^[A-Z0-9]{10}$/.test(asin.toUpperCase())) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid ASIN format',
        },
        { status: 400 }
      );
    }

    // Fetch the item and verify ownership
    const item = await db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, session.user.id)),
    });

    if (!item) {
      return NextResponse.json(
        {
          success: false,
          error: 'Item not found',
        },
        { status: 404 }
      );
    }

    // Verify the ASIN exists on Amazon
    const factory = ServiceFactory.getInstance();
    const amazonService = factory.getAmazonProductService();
    const lookupResult = await amazonService.lookupByAsin(asin);

    if (!lookupResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Amazon product not found for ASIN',
        },
        { status: 400 }
      );
    }

    // Update item's aiExtractedData with Amazon link
    const currentAiData = (item.aiExtractedData as Record<string, unknown>) || {};
    const updatedAiData = {
      ...currentAiData,
      amazonAsin: asin.toUpperCase(),
      amazonTitle: lookupResult.product?.title,
      amazonUrl: lookupResult.product?.detailPageUrl,
      amazonLinkedAt: new Date().toISOString(),
    };

    await db
      .update(items)
      .set({
        aiExtractedData: updatedAiData,
        updatedAt: new Date(),
      })
      .where(eq(items.id, itemId));

    return NextResponse.json({ success: true });
  } catch (error) {
    logError(error, {
      route: '/api/amazon/buy-again',
      userAction: 'linkAmazonProduct',
      userId: session.user.id,
    });

    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error',
      },
      { status: 500 }
    );
  }
}
