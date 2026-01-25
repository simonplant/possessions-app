/**
 * Tracker Marketplace API Routes
 * HW-INT-002: Bluetooth tracker marketplace - AirTag, Tile affiliate
 *
 * GET /api/trackers/marketplace - Get tracker products with optional filters
 * POST /api/trackers/marketplace - Track affiliate link clicks
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/middleware';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';
import type { TrackerUseCase } from '@/services/tracker-marketplace';

/**
 * GET /api/trackers/marketplace
 * Get tracker products with optional filters
 *
 * Query params:
 * - brand: Filter by brand (Apple, Tile, Samsung, Chipolo)
 * - useCase: Filter by use case (moving, storage, travel, daily, valuables)
 * - maxPrice: Maximum price filter
 * - platform: User platform (ios, android)
 */
export const GET = withAuth(async (req: NextRequest) => {
  try {
    const factory = ServiceFactory.getInstance();
    const service = factory.getTrackerMarketplaceService();

    const { searchParams } = new URL(req.url);
    const brand = searchParams.get('brand') as 'Apple' | 'Tile' | 'Samsung' | 'Chipolo' | null;
    const useCase = searchParams.get('useCase') as TrackerUseCase | null;
    const maxPrice = searchParams.get('maxPrice');
    const platform = searchParams.get('platform') as 'ios' | 'android' | null;

    const products = await service.getProducts({
      brand: brand || undefined,
      useCase: useCase || undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
      platform: platform || undefined,
      inStock: true,
    });

    return NextResponse.json({ data: products });
  } catch (error) {
    logError(error, {
      route: '/api/trackers/marketplace',
      userAction: 'getProducts',
    });
    return NextResponse.json({ error: 'Failed to fetch tracker products' }, { status: 500 });
  }
});

/**
 * POST /api/trackers/marketplace
 * Track affiliate link click
 *
 * Body:
 * - productId: Tracker product ID
 * - placement: Where the click came from (e.g., 'container_detail', 'marketplace_page')
 */
export const POST = withAuth(async (req: NextRequest, { userId }) => {
  try {
    const factory = ServiceFactory.getInstance();
    const service = factory.getTrackerMarketplaceService();

    const body = await req.json();
    const { productId, placement } = body;

    if (!productId) {
      return NextResponse.json({ error: 'productId is required' }, { status: 400 });
    }

    // Track the click
    const result = await service.trackClick(productId, {
      userId,
      sourceType: 'tracker_marketplace',
      placement: placement || 'unknown',
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    // Generate affiliate link
    const linkResult = await service.generateAffiliateLink(productId, {
      userId,
      sourceType: 'tracker_marketplace',
      placement: placement || 'unknown',
    });

    if (!linkResult) {
      return NextResponse.json({ error: 'Failed to generate affiliate link' }, { status: 500 });
    }

    return NextResponse.json({
      data: {
        clickId: result.clickId,
        affiliateUrl: linkResult.url,
        trackingId: linkResult.trackingId,
      },
    });
  } catch (error) {
    logError(error, {
      route: '/api/trackers/marketplace',
      userAction: 'trackClick',
    });
    return NextResponse.json({ error: 'Failed to track click' }, { status: 500 });
  }
});
