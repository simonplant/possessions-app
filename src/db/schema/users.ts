import { pgTable, text, varchar, timestamp, pgEnum } from 'drizzle-orm/pg-core';

/**
 * Subscription tiers for the application
 * PAY-001: Payment integration - Stripe setup
 */
export const subscriptionTierEnum = pgEnum('subscription_tier', ['free', 'personal', 'premium']);
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'active',
  'past_due',
  'canceled',
  'incomplete',
  'trialing',
]);

export const users = pgTable('users', {
  id: text('id')
    .notNull()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: varchar('name', { length: 255 }),
  email: varchar('email', { length: 255 }).notNull().unique(),
  emailVerified: timestamp('email_verified', { mode: 'date' }),
  image: text('image'),
  password: text('password'), // For credentials auth
  passwordResetToken: text('password_reset_token'),
  passwordResetExpires: timestamp('password_reset_expires', { mode: 'date' }),

  // Stripe subscription fields (PAY-001)
  stripeCustomerId: text('stripe_customer_id').unique(),
  stripeSubscriptionId: text('stripe_subscription_id').unique(),
  subscriptionTier: subscriptionTierEnum('subscription_tier').default('free').notNull(),
  subscriptionStatus: subscriptionStatusEnum('subscription_status'),
  subscriptionCurrentPeriodEnd: timestamp('subscription_current_period_end', { mode: 'date' }),

  // Onboarding tracking (UX-001)
  onboardingCompletedAt: timestamp('onboarding_completed_at', { mode: 'date' }),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
