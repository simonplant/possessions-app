import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const stripeService = factory.getStripeService();

/**
 * GET /api/stripe/subscription
 * Get current user's subscription info
 * PAY-001: Payment integration - Stripe setup
 */
export const GET = withAuth(async (_request, { userId }) => {
  try {
    const subscription = await stripeService.getUserSubscription(userId);

    return NextResponse.json({
      subscription: {
        tier: subscription.tier,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() || null,
        tierConfig: subscription.tierConfig,
      },
    });
  } catch (error) {
    logError(error, { route: '/api/stripe/subscription', userId, userAction: 'getSubscription' });
    return ApiError.internal('Failed to get subscription info');
  }
});

/**
 * DELETE /api/stripe/subscription
 * Cancel the current subscription (at period end)
 * PAY-001: Payment integration - Stripe setup
 */
export const DELETE = withAuth(async (_request, { userId }) => {
  // Check if Stripe is configured
  if (!stripeService.isConfigured()) {
    return ApiError.internal('Payment system is not configured');
  }

  try {
    await stripeService.cancelSubscription(userId);

    return NextResponse.json({
      success: true,
      message: 'Subscription will be canceled at the end of the billing period',
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('does not have an active subscription')) {
      return ApiError.badRequest('No active subscription to cancel');
    }
    logError(error, { route: '/api/stripe/subscription', userId, userAction: 'cancelSubscription' });
    return ApiError.internal('Failed to cancel subscription. Please try again.');
  }
});
