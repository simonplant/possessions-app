import { NextRequest, NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { logError } from '@/lib/error-logger';

const factory = ServiceFactory.getInstance();
const stripeService = factory.getStripeService();

/**
 * POST /api/stripe/webhook
 * Handle Stripe webhook events
 * PAY-001: Payment integration - Stripe setup
 *
 * Security: Verifies Stripe signature to ensure webhook authenticity
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  // Check if Stripe is configured
  if (!stripeService.isConfigured()) {
    return NextResponse.json({ error: 'Payment system is not configured' }, { status: 500 });
  }

  // Get the raw body for signature verification
  const body = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature) {
    return NextResponse.json({ error: 'Missing Stripe signature' }, { status: 400 });
  }

  try {
    // Verify webhook signature and construct event
    const event = stripeService.verifyWebhookSignature(body, signature);

    // Handle the event
    const result = await stripeService.handleWebhookEvent(event);

    if (result.handled) {
      return NextResponse.json({
        received: true,
        eventType: event.type,
        action: result.action,
      });
    }

    // Event type not handled, but still acknowledge receipt
    return NextResponse.json({
      received: true,
      eventType: event.type,
      handled: false,
    });
  } catch (error) {
    // Log the error with context
    logError(error, {
      userAction: 'Stripe webhook processing',
      route: '/api/stripe/webhook',
      environment: 'server',
    });

    // Check if it's a signature verification error
    if (error instanceof Error && error.message.includes('signature')) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
    }

    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

/**
 * Disable body parsing for webhook route - we need raw body for signature verification
 */
export const runtime = 'nodejs';
