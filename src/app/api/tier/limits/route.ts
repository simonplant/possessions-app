import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth } from '@/lib/api';
import { TIER_CONFIGS } from '@/services/stripe';

const factory = ServiceFactory.getInstance();
const inventoryService = factory.getInventoryService();
const stripeService = factory.getStripeService();

/**
 * GET /api/tier/limits
 * Returns current tier limits and usage for the authenticated user
 * PAY-003: Tier enforcement - Apply limits based on subscription
 */
export const GET = withAuth(async (_request, { userId }) => {
  // Get subscription info
  const subscription = await stripeService.getUserSubscription(userId);

  // Get current counts
  const [itemCount, propertyCount] = await Promise.all([
    inventoryService.getUserItemCount(userId),
    inventoryService.getUserBuildingCount(userId),
  ]);

  const tierConfig = TIER_CONFIGS[subscription.tier];

  // Calculate limits info
  const itemLimit = tierConfig.itemLimit;
  const propertyLimit = tierConfig.propertyLimit;

  return NextResponse.json({
    tier: subscription.tier,
    status: subscription.status,
    currentPeriodEnd: subscription.currentPeriodEnd,
    limits: {
      items: {
        current: itemCount,
        limit: itemLimit,
        unlimited: itemLimit === -1,
        remaining: itemLimit === -1 ? null : Math.max(0, itemLimit - itemCount),
        percentage: itemLimit === -1 ? 0 : Math.round((itemCount / itemLimit) * 100),
        canCreate: itemLimit === -1 || itemCount < itemLimit,
      },
      properties: {
        current: propertyCount,
        limit: propertyLimit,
        unlimited: propertyLimit === -1,
        remaining: propertyLimit === -1 ? null : Math.max(0, propertyLimit - propertyCount),
        percentage: propertyLimit === -1 ? 0 : Math.round((propertyCount / propertyLimit) * 100),
        canCreate: propertyLimit === -1 || propertyCount < propertyLimit,
      },
    },
    features: tierConfig.features,
    upgradeAvailable: subscription.tier !== 'premium',
  });
});
