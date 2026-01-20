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
  const [itemCount, locationCount] = await Promise.all([
    inventoryService.getUserItemCount(userId),
    inventoryService.getUserLocationCount(userId),
  ]);

  const tierConfig = TIER_CONFIGS[subscription.tier];

  // Calculate limits info
  const itemLimit = tierConfig.itemLimit;
  const locationLimit = tierConfig.propertyLimit;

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
      locations: {
        current: locationCount,
        limit: locationLimit,
        unlimited: locationLimit === -1,
        remaining: locationLimit === -1 ? null : Math.max(0, locationLimit - locationCount),
        percentage: locationLimit === -1 ? 0 : Math.round((locationCount / locationLimit) * 100),
        canCreate: locationLimit === -1 || locationCount < locationLimit,
      },
    },
    features: tierConfig.features,
    upgradeAvailable: subscription.tier !== 'premium',
  });
});
