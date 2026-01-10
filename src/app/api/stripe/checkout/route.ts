import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const stripeService = factory.getStripeService();

/**
 * POST /api/stripe/checkout
 * Create a Stripe checkout session for subscription upgrade
 * PAY-001: Payment integration - Stripe setup
 */
export const POST = withAuth(async (request, { session, userId }) => {
  // Check if Stripe is configured
  if (!stripeService.isConfigured()) {
    return ApiError.internal('Payment system is not configured');
  }

  const parsed = await parseJsonBody<{
    tier: 'personal' | 'premium';
  }>(request);
  if (!parsed.success) return parsed.response;

  const { tier } = parsed.data;

  if (!tier || !['personal', 'premium'].includes(tier)) {
    return ApiError.badRequest('Invalid tier. Must be "personal" or "premium"');
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  try {
    const { sessionId, url } = await stripeService.createCheckoutSession({
      userId,
      email: session.user?.email || '',
      tier,
      successUrl: `${appUrl}/settings/subscription?success=true`,
      cancelUrl: `${appUrl}/settings/subscription?canceled=true`,
    });

    return NextResponse.json({ data: { sessionId, url } });
  } catch (error) {
    logError(error, { route: '/api/stripe/checkout', userId, userAction: 'createCheckoutSession' });
    return ApiError.internal('Failed to create checkout session. Please try again.');
  }
});
