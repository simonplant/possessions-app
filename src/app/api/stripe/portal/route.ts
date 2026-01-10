import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const stripeService = factory.getStripeService();

/**
 * POST /api/stripe/portal
 * Create a Stripe billing portal session for managing subscription
 * PAY-001: Payment integration - Stripe setup
 */
export const POST = withAuth(async (_request, { userId }) => {
  // Check if Stripe is configured
  if (!stripeService.isConfigured()) {
    return ApiError.internal('Payment system is not configured');
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  try {
    const { url } = await stripeService.createPortalSession({
      userId,
      returnUrl: `${appUrl}/settings/subscription`,
    });

    return NextResponse.json({ data: { url } });
  } catch (error) {
    if (error instanceof Error && error.message.includes('does not have a Stripe customer')) {
      return ApiError.badRequest('No subscription found. Please subscribe first.');
    }
    logError(error, { route: '/api/stripe/portal', userId, userAction: 'createPortalSession' });
    return ApiError.internal('Failed to open subscription management. Please try again.');
  }
});
