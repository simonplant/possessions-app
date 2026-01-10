import Stripe from 'stripe';
import { Database } from '@/db/client';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

/**
 * Subscription tier configuration
 * PAY-001: Payment integration - Stripe setup
 */
export type SubscriptionTier = 'free' | 'personal' | 'premium';
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'incomplete' | 'trialing';

export interface TierConfig {
  name: string;
  priceYearly: number;
  stripePriceId: string | null;
  itemLimit: number;
  propertyLimit: number;
  features: string[];
}

export const TIER_CONFIGS: Record<SubscriptionTier, TierConfig> = {
  free: {
    name: 'Free',
    priceYearly: 0,
    stripePriceId: null,
    itemLimit: 50,
    propertyLimit: 1,
    features: ['Up to 50 items', '1 property', 'Basic search', 'Photo capture'],
  },
  personal: {
    name: 'Personal',
    priceYearly: 49.99,
    stripePriceId: process.env.STRIPE_PERSONAL_PRICE_ID || null,
    itemLimit: 500,
    propertyLimit: 3,
    features: [
      'Up to 500 items',
      '3 properties',
      'Advanced search',
      'AI categorization',
      'Moving workflow',
      'Priority support',
    ],
  },
  premium: {
    name: 'Premium',
    priceYearly: 99.99,
    stripePriceId: process.env.STRIPE_PREMIUM_PRICE_ID || null,
    itemLimit: -1, // Unlimited
    propertyLimit: -1, // Unlimited
    features: [
      'Unlimited items',
      'Unlimited properties',
      'Everything in Personal',
      'Insurance reports',
      'Valuation tracking',
      'Family sharing',
      'Export to CSV/PDF',
    ],
  },
};

/**
 * Stripe Service
 * Handles payment integration with Stripe for subscriptions
 * PRD Feature: Monetization with tiered subscriptions
 */
export class StripeService {
  private stripe: Stripe | null = null;
  private webhookSecret: string | null = null;

  constructor(private db: Database) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (secretKey) {
      this.stripe = new Stripe(secretKey, {
        apiVersion: '2025-12-15.clover',
        typescript: true,
      });
    }
    this.webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || null;
  }

  /**
   * Check if Stripe is configured
   */
  isConfigured(): boolean {
    return this.stripe !== null;
  }

  /**
   * Get or create a Stripe customer for a user
   */
  async getOrCreateCustomer(userId: string, email: string): Promise<string> {
    if (!this.stripe) {
      throw new Error('Stripe is not configured');
    }

    // Check if user already has a Stripe customer ID
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (user?.stripeCustomerId) {
      return user.stripeCustomerId;
    }

    // Create a new Stripe customer
    const customer = await this.stripe.customers.create({
      email,
      metadata: {
        userId,
      },
    });

    // Update user with Stripe customer ID
    await this.db
      .update(users)
      .set({
        stripeCustomerId: customer.id,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    return customer.id;
  }

  /**
   * Create a checkout session for a subscription tier
   */
  async createCheckoutSession(params: {
    userId: string;
    email: string;
    tier: 'personal' | 'premium';
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ sessionId: string; url: string }> {
    if (!this.stripe) {
      throw new Error('Stripe is not configured');
    }

    const tierConfig = TIER_CONFIGS[params.tier];
    if (!tierConfig.stripePriceId) {
      throw new Error(`Price ID not configured for tier: ${params.tier}`);
    }

    // Get or create customer
    const customerId = await this.getOrCreateCustomer(params.userId, params.email);

    // Create checkout session
    const session = await this.stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: tierConfig.stripePriceId,
          quantity: 1,
        },
      ],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: {
        userId: params.userId,
        tier: params.tier,
      },
      subscription_data: {
        metadata: {
          userId: params.userId,
          tier: params.tier,
        },
      },
    });

    if (!session.url) {
      throw new Error('Failed to create checkout session');
    }

    return {
      sessionId: session.id,
      url: session.url,
    };
  }

  /**
   * Create a portal session for managing subscriptions
   */
  async createPortalSession(params: {
    userId: string;
    returnUrl: string;
  }): Promise<{ url: string }> {
    if (!this.stripe) {
      throw new Error('Stripe is not configured');
    }

    const user = await this.db.query.users.findFirst({
      where: eq(users.id, params.userId),
    });

    if (!user?.stripeCustomerId) {
      throw new Error('User does not have a Stripe customer ID');
    }

    const session = await this.stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: params.returnUrl,
    });

    return { url: session.url };
  }

  /**
   * Verify and parse a webhook event
   */
  verifyWebhookSignature(payload: string | Buffer, signature: string): Stripe.Event {
    if (!this.stripe) {
      throw new Error('Stripe is not configured');
    }

    if (!this.webhookSecret) {
      throw new Error('Webhook secret is not configured');
    }

    return this.stripe.webhooks.constructEvent(payload, signature, this.webhookSecret);
  }

  /**
   * Handle webhook events from Stripe
   */
  async handleWebhookEvent(event: Stripe.Event): Promise<{ handled: boolean; action?: string }> {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.handleCheckoutCompleted(session);
        return { handled: true, action: 'checkout_completed' };
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        await this.handleSubscriptionUpdate(subscription);
        return { handled: true, action: 'subscription_updated' };
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await this.handleSubscriptionCanceled(subscription);
        return { handled: true, action: 'subscription_canceled' };
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        await this.handlePaymentFailed(invoice);
        return { handled: true, action: 'payment_failed' };
      }

      default:
        return { handled: false };
    }
  }

  /**
   * Handle successful checkout completion
   */
  private async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const userId = session.metadata?.userId;
    const tier = session.metadata?.tier as SubscriptionTier | undefined;

    if (!userId || !tier) {
      console.error('Missing metadata in checkout session:', session.id);
      return;
    }

    // The subscription update will be handled by the subscription webhook
    // But we can log the checkout completion
    console.log(`Checkout completed for user ${userId}, tier: ${tier}`);
  }

  /**
   * Handle subscription updates (created, updated)
   */
  private async handleSubscriptionUpdate(subscription: Stripe.Subscription): Promise<void> {
    const userId = subscription.metadata?.userId;
    const tier = subscription.metadata?.tier as SubscriptionTier | undefined;

    if (!userId) {
      // Try to find user by customer ID
      const customerId =
        typeof subscription.customer === 'string'
          ? subscription.customer
          : subscription.customer.id;

      const user = await this.db.query.users.findFirst({
        where: eq(users.stripeCustomerId, customerId),
      });

      if (!user) {
        console.error('Could not find user for subscription:', subscription.id);
        return;
      }

      await this.updateUserSubscription(user.id, subscription, tier || 'personal');
    } else {
      await this.updateUserSubscription(userId, subscription, tier || 'personal');
    }
  }

  /**
   * Handle subscription cancellation
   */
  private async handleSubscriptionCanceled(subscription: Stripe.Subscription): Promise<void> {
    const customerId =
      typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer.id;

    const user = await this.db.query.users.findFirst({
      where: eq(users.stripeCustomerId, customerId),
    });

    if (!user) {
      console.error('Could not find user for canceled subscription:', subscription.id);
      return;
    }

    await this.db
      .update(users)
      .set({
        subscriptionTier: 'free',
        subscriptionStatus: 'canceled',
        stripeSubscriptionId: null,
        subscriptionCurrentPeriodEnd: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }

  /**
   * Handle failed payment
   */
  private async handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    const customerId =
      typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;

    if (!customerId) return;

    const user = await this.db.query.users.findFirst({
      where: eq(users.stripeCustomerId, customerId),
    });

    if (!user) {
      console.error('Could not find user for failed payment:', invoice.id);
      return;
    }

    await this.db
      .update(users)
      .set({
        subscriptionStatus: 'past_due',
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }

  /**
   * Update user subscription data
   */
  private async updateUserSubscription(
    userId: string,
    subscription: Stripe.Subscription,
    tier: SubscriptionTier
  ): Promise<void> {
    const status = this.mapSubscriptionStatus(subscription.status);
    // Get period end from the first subscription item (new Stripe API structure)
    const firstItem = subscription.items?.data?.[0];
    const periodEndTimestamp = firstItem?.current_period_end;
    const periodEnd = periodEndTimestamp ? new Date(periodEndTimestamp * 1000) : null;

    await this.db
      .update(users)
      .set({
        stripeSubscriptionId: subscription.id,
        subscriptionTier: tier,
        subscriptionStatus: status,
        subscriptionCurrentPeriodEnd: periodEnd,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }

  /**
   * Map Stripe subscription status to our status enum
   */
  private mapSubscriptionStatus(stripeStatus: Stripe.Subscription.Status): SubscriptionStatus {
    switch (stripeStatus) {
      case 'active':
        return 'active';
      case 'past_due':
        return 'past_due';
      case 'canceled':
        return 'canceled';
      case 'incomplete':
      case 'incomplete_expired':
        return 'incomplete';
      case 'trialing':
        return 'trialing';
      case 'unpaid':
        return 'past_due';
      default:
        return 'canceled';
    }
  }

  /**
   * Get user subscription info
   */
  async getUserSubscription(userId: string): Promise<{
    tier: SubscriptionTier;
    status: SubscriptionStatus | null;
    currentPeriodEnd: Date | null;
    tierConfig: TierConfig;
  }> {
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    const tier = (user?.subscriptionTier as SubscriptionTier) || 'free';

    return {
      tier,
      status: (user?.subscriptionStatus as SubscriptionStatus) || null,
      currentPeriodEnd: user?.subscriptionCurrentPeriodEnd || null,
      tierConfig: TIER_CONFIGS[tier],
    };
  }

  /**
   * Check if user can perform action based on tier limits
   */
  async checkTierLimit(
    userId: string,
    limitType: 'items' | 'properties',
    currentCount: number
  ): Promise<{ allowed: boolean; limit: number; tier: SubscriptionTier }> {
    const subscription = await this.getUserSubscription(userId);
    const limit =
      limitType === 'items'
        ? subscription.tierConfig.itemLimit
        : subscription.tierConfig.propertyLimit;

    // -1 means unlimited
    if (limit === -1) {
      return { allowed: true, limit, tier: subscription.tier };
    }

    return {
      allowed: currentCount < limit,
      limit,
      tier: subscription.tier,
    };
  }

  /**
   * Cancel a subscription (for user-initiated cancellation)
   */
  async cancelSubscription(userId: string): Promise<void> {
    if (!this.stripe) {
      throw new Error('Stripe is not configured');
    }

    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!user?.stripeSubscriptionId) {
      throw new Error('User does not have an active subscription');
    }

    // Cancel at period end (user keeps access until end of billing period)
    await this.stripe.subscriptions.update(user.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
  }
}
