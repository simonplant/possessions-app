import { Database } from '@/db/client';
import {
  partners,
  userIntegrationPreferences,
  linkClicks,
  abTests,
  abTestAssignments,
  integrationAnalytics,
  Partner,
  NewPartner,
  UserIntegrationPreference,
  LinkClick,
  NewLinkClick,
  AbTest,
  NewAbTest,
  AbVariant,
  PartnerType,
  PartnerStatus,
} from '@/db/schema';
import { eq, and, desc, sql, gte, lte } from 'drizzle-orm';
import { assertRedirectUrlAllowed } from '@/lib/url-validation';

/**
 * Integration Service
 * INTEG-001: Integration framework - Base architecture for partner connections
 *
 * Provides:
 * - Partner configuration management
 * - Affiliate link tracking with attribution
 * - A/B testing framework for integration placements
 * - User integration preferences
 * - Analytics for integration usage
 */

// Retry configuration for external API calls
export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

// Integration context for tracking
export interface IntegrationContext {
  userId?: string;
  sourceType: string;
  sourceId?: string;
  placement?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  userAgent?: string;
  ipCountry?: string;
}

// Affiliate link parameters
export interface AffiliateLinkParams {
  partnerId: string;
  targetUrl: string;
  context: IntegrationContext;
}

// A/B test variant configuration
export interface VariantConfig {
  enabled: boolean;
  config: Record<string, unknown>;
}

export class IntegrationService {
  constructor(private db: Database) {}

  // ============================================
  // Partner Management
  // ============================================

  /**
   * Get all active partners
   */
  async getActivePartners(): Promise<Partner[]> {
    return this.db.query.partners.findMany({
      where: eq(partners.status, 'active'),
      orderBy: [desc(partners.createdAt)],
    });
  }

  /**
   * Get partners by type
   */
  async getPartnersByType(type: PartnerType): Promise<Partner[]> {
    return this.db.query.partners.findMany({
      where: and(eq(partners.type, type), eq(partners.status, 'active')),
      orderBy: [desc(partners.createdAt)],
    });
  }

  /**
   * Get partner by ID
   */
  async getPartner(partnerId: string): Promise<Partner | null> {
    const result = await this.db.query.partners.findFirst({
      where: eq(partners.id, partnerId),
    });
    return result || null;
  }

  /**
   * Get partner by slug
   */
  async getPartnerBySlug(slug: string): Promise<Partner | null> {
    const result = await this.db.query.partners.findFirst({
      where: eq(partners.slug, slug),
    });
    return result || null;
  }

  /**
   * Create a new partner
   */
  async createPartner(data: NewPartner): Promise<Partner> {
    const [partner] = await this.db.insert(partners).values(data).returning();
    return partner;
  }

  /**
   * Update partner configuration
   */
  async updatePartner(
    partnerId: string,
    updates: Partial<Omit<NewPartner, 'id'>>
  ): Promise<Partner | null> {
    const [updated] = await this.db
      .update(partners)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(partners.id, partnerId))
      .returning();
    return updated || null;
  }

  /**
   * Update partner status
   */
  async updatePartnerStatus(partnerId: string, status: PartnerStatus): Promise<Partner | null> {
    return this.updatePartner(partnerId, { status });
  }

  // ============================================
  // User Integration Preferences
  // ============================================

  /**
   * Get user's integration preferences
   */
  async getUserPreferences(userId: string): Promise<UserIntegrationPreference[]> {
    return this.db.query.userIntegrationPreferences.findMany({
      where: eq(userIntegrationPreferences.userId, userId),
    });
  }

  /**
   * Get user preference for a specific partner
   */
  async getUserPartnerPreference(
    userId: string,
    partnerId: string
  ): Promise<UserIntegrationPreference | null> {
    const result = await this.db.query.userIntegrationPreferences.findFirst({
      where: and(
        eq(userIntegrationPreferences.userId, userId),
        eq(userIntegrationPreferences.partnerId, partnerId)
      ),
    });
    return result || null;
  }

  /**
   * Set user preference for a partner
   */
  async setUserPreference(
    userId: string,
    partnerId: string,
    enabled: boolean,
    settings?: Record<string, unknown>
  ): Promise<UserIntegrationPreference> {
    // Check if preference exists
    const existing = await this.getUserPartnerPreference(userId, partnerId);

    if (existing) {
      const [updated] = await this.db
        .update(userIntegrationPreferences)
        .set({
          enabled,
          settings: settings ?? existing.settings,
          updatedAt: new Date(),
        })
        .where(eq(userIntegrationPreferences.id, existing.id))
        .returning();
      return updated;
    }

    // Create new preference
    const [preference] = await this.db
      .insert(userIntegrationPreferences)
      .values({
        userId,
        partnerId,
        enabled,
        settings,
      })
      .returning();
    return preference;
  }

  /**
   * Check if user has integration enabled
   */
  async isIntegrationEnabled(userId: string, partnerId: string): Promise<boolean> {
    const preference = await this.getUserPartnerPreference(userId, partnerId);
    // Default to enabled if no preference set
    return preference?.enabled ?? true;
  }

  // ============================================
  // Affiliate Link Tracking
  // ============================================

  /**
   * Generate affiliate link with tracking
   */
  async generateAffiliateLink(params: AffiliateLinkParams): Promise<string> {
    const partner = await this.getPartner(params.partnerId);
    if (!partner || partner.status !== 'active') {
      throw new Error(`Partner not found or inactive: ${params.partnerId}`);
    }

    // Validate target URL domain is whitelisted (defense-in-depth)
    assertRedirectUrlAllowed(params.targetUrl);

    // Build affiliate parameters
    const affiliateParams: Record<string, string> = {};
    if (partner.affiliateId) {
      affiliateParams['affiliate_id'] = partner.affiliateId;
    }

    // Add tracking parameters
    const trackingId = crypto.randomUUID();
    affiliateParams['tracking_id'] = trackingId;

    // Build the URL with affiliate parameters
    const url = new URL(params.targetUrl);
    Object.entries(affiliateParams).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    return url.toString();
  }

  /**
   * Track a link click
   */
  async trackClick(params: {
    partnerId: string;
    targetUrl: string;
    context: IntegrationContext;
    affiliateParams?: Record<string, string>;
    abTestId?: string;
    abVariant?: AbVariant;
  }): Promise<LinkClick> {
    const clickData: NewLinkClick = {
      userId: params.context.userId,
      partnerId: params.partnerId,
      sourceType: params.context.sourceType,
      sourceId: params.context.sourceId,
      placement: params.context.placement,
      targetUrl: params.targetUrl,
      affiliateParams: params.affiliateParams,
      deviceType: params.context.deviceType,
      userAgent: params.context.userAgent,
      ipCountry: params.context.ipCountry,
      abTestId: params.abTestId,
      abVariant: params.abVariant,
    };

    const [click] = await this.db.insert(linkClicks).values(clickData).returning();

    // Update A/B test assignment clicks if applicable
    if (params.abTestId && params.abVariant && params.context.userId) {
      await this.db
        .update(abTestAssignments)
        .set({
          clicks: sql`${abTestAssignments.clicks} + 1`,
          lastSeenAt: new Date(),
        })
        .where(
          and(
            eq(abTestAssignments.testId, params.abTestId),
            eq(abTestAssignments.userId, params.context.userId)
          )
        );
    }

    return click;
  }

  /**
   * Record a conversion
   */
  async recordConversion(
    clickId: string,
    conversionId: string,
    value: number
  ): Promise<LinkClick | null> {
    const [updated] = await this.db
      .update(linkClicks)
      .set({
        conversionId,
        conversionValue: value,
        convertedAt: new Date(),
      })
      .where(eq(linkClicks.id, clickId))
      .returning();

    if (updated && updated.abTestId && updated.abVariant && updated.userId) {
      // Update A/B test assignment conversions
      await this.db
        .update(abTestAssignments)
        .set({
          conversions: sql`${abTestAssignments.conversions} + 1`,
          revenue: sql`${abTestAssignments.revenue} + ${value}`,
        })
        .where(
          and(
            eq(abTestAssignments.testId, updated.abTestId),
            eq(abTestAssignments.userId, updated.userId)
          )
        );
    }

    return updated || null;
  }

  /**
   * Get clicks for a partner
   */
  async getPartnerClicks(
    partnerId: string,
    options?: { startDate?: Date; endDate?: Date; limit?: number }
  ): Promise<LinkClick[]> {
    const conditions = [eq(linkClicks.partnerId, partnerId)];

    if (options?.startDate) {
      conditions.push(gte(linkClicks.clickedAt, options.startDate));
    }
    if (options?.endDate) {
      conditions.push(lte(linkClicks.clickedAt, options.endDate));
    }

    const query = this.db
      .select()
      .from(linkClicks)
      .where(and(...conditions))
      .orderBy(desc(linkClicks.clickedAt));

    if (options?.limit) {
      return query.limit(options.limit);
    }

    return query;
  }

  // ============================================
  // A/B Testing Framework
  // ============================================

  /**
   * Create a new A/B test
   */
  async createAbTest(data: Omit<NewAbTest, 'id' | 'createdAt' | 'updatedAt'>): Promise<AbTest> {
    const [test] = await this.db.insert(abTests).values(data).returning();
    return test;
  }

  /**
   * Get an A/B test by ID
   */
  async getAbTest(testId: string): Promise<AbTest | null> {
    const result = await this.db.query.abTests.findFirst({
      where: eq(abTests.id, testId),
    });
    return result || null;
  }

  /**
   * Get running A/B tests
   */
  async getRunningTests(): Promise<AbTest[]> {
    return this.db.query.abTests.findMany({
      where: eq(abTests.status, 'running'),
    });
  }

  /**
   * Get running A/B test for a placement
   */
  async getTestForPlacement(placement: string): Promise<AbTest | null> {
    const result = await this.db.query.abTests.findFirst({
      where: and(eq(abTests.targetPlacement, placement), eq(abTests.status, 'running')),
    });
    return result || null;
  }

  /**
   * Start an A/B test
   */
  async startAbTest(testId: string): Promise<AbTest | null> {
    const [updated] = await this.db
      .update(abTests)
      .set({
        status: 'running',
        startedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(abTests.id, testId))
      .returning();
    return updated || null;
  }

  /**
   * Stop an A/B test
   */
  async stopAbTest(testId: string, status: 'paused' | 'completed' | 'cancelled'): Promise<AbTest | null> {
    const endedAt = status === 'completed' || status === 'cancelled' ? new Date() : null;
    const [updated] = await this.db
      .update(abTests)
      .set({
        status,
        endedAt,
        updatedAt: new Date(),
      })
      .where(eq(abTests.id, testId))
      .returning();
    return updated || null;
  }

  /**
   * Get or assign user to A/B test variant
   */
  async getOrAssignVariant(testId: string, userId: string): Promise<AbVariant> {
    // Check for existing assignment
    const existing = await this.db.query.abTestAssignments.findFirst({
      where: and(eq(abTestAssignments.testId, testId), eq(abTestAssignments.userId, userId)),
    });

    if (existing) {
      // Update impressions
      await this.db
        .update(abTestAssignments)
        .set({
          impressions: sql`${abTestAssignments.impressions} + 1`,
          lastSeenAt: new Date(),
        })
        .where(eq(abTestAssignments.id, existing.id));

      return existing.variant;
    }

    // Get test configuration
    const test = await this.getAbTest(testId);
    if (!test || test.status !== 'running') {
      return 'control'; // Default to control if test not running
    }

    // Assign variant based on traffic allocation
    const variant = this.assignVariant(test.trafficAllocation as {
      control: number;
      variant_a?: number;
      variant_b?: number;
    });

    // Create assignment
    await this.db.insert(abTestAssignments).values({
      testId,
      userId,
      variant,
      impressions: 1,
    });

    return variant;
  }

  /**
   * Assign variant based on traffic allocation
   */
  private assignVariant(allocation: {
    control: number;
    variant_a?: number;
    variant_b?: number;
  }): AbVariant {
    const random = Math.random() * 100;
    let cumulative = 0;

    cumulative += allocation.control;
    if (random < cumulative) {
      return 'control';
    }

    if (allocation.variant_a) {
      cumulative += allocation.variant_a;
      if (random < cumulative) {
        return 'variant_a';
      }
    }

    if (allocation.variant_b) {
      return 'variant_b';
    }

    return 'control'; // Fallback
  }

  /**
   * Get A/B test results
   */
  async getAbTestResults(
    testId: string
  ): Promise<{
    control: { impressions: number; clicks: number; conversions: number; revenue: number };
    variant_a?: { impressions: number; clicks: number; conversions: number; revenue: number };
    variant_b?: { impressions: number; clicks: number; conversions: number; revenue: number };
  }> {
    const assignments = await this.db.query.abTestAssignments.findMany({
      where: eq(abTestAssignments.testId, testId),
    });

    const results: Record<
      AbVariant,
      { impressions: number; clicks: number; conversions: number; revenue: number }
    > = {
      control: { impressions: 0, clicks: 0, conversions: 0, revenue: 0 },
      variant_a: { impressions: 0, clicks: 0, conversions: 0, revenue: 0 },
      variant_b: { impressions: 0, clicks: 0, conversions: 0, revenue: 0 },
    };

    for (const assignment of assignments) {
      results[assignment.variant].impressions += assignment.impressions;
      results[assignment.variant].clicks += assignment.clicks;
      results[assignment.variant].conversions += assignment.conversions;
      results[assignment.variant].revenue += assignment.revenue;
    }

    return results;
  }

  // ============================================
  // Analytics
  // ============================================

  /**
   * Get partner analytics summary
   */
  async getPartnerAnalytics(
    partnerId: string,
    options?: { startDate?: Date; endDate?: Date }
  ): Promise<{
    totalClicks: number;
    totalConversions: number;
    totalRevenue: number;
    clickRate: number;
    conversionRate: number;
  }> {
    const whereConditions = [eq(linkClicks.partnerId, partnerId)];

    if (options?.startDate) {
      whereConditions.push(gte(linkClicks.clickedAt, options.startDate));
    }
    if (options?.endDate) {
      whereConditions.push(lte(linkClicks.clickedAt, options.endDate));
    }

    const clicks = await this.db
      .select({
        total: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .where(and(...whereConditions));

    const result = clicks[0] || { total: 0, conversions: 0, revenue: 0 };

    return {
      totalClicks: Number(result.total),
      totalConversions: Number(result.conversions),
      totalRevenue: Number(result.revenue),
      clickRate: 0, // Would need impressions data
      conversionRate:
        Number(result.total) > 0 ? Number(result.conversions) / Number(result.total) : 0,
    };
  }

  /**
   * Get analytics by integration type
   */
  async getAnalyticsByType(type: PartnerType): Promise<
    Array<{
      partnerId: string;
      partnerName: string;
      clicks: number;
      conversions: number;
      revenue: number;
    }>
  > {
    const results = await this.db
      .select({
        partnerId: partners.id,
        partnerName: partners.name,
        clicks: sql<number>`count(${linkClicks.id})`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(partners)
      .leftJoin(linkClicks, eq(partners.id, linkClicks.partnerId))
      .where(eq(partners.type, type))
      .groupBy(partners.id, partners.name);

    return results.map((r) => ({
      partnerId: r.partnerId,
      partnerName: r.partnerName,
      clicks: Number(r.clicks),
      conversions: Number(r.conversions),
      revenue: Number(r.revenue),
    }));
  }

  /**
   * Update daily analytics aggregation
   */
  async updateDailyAnalytics(partnerId: string, date: Date): Promise<void> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    // Get aggregated data for the day
    const dayStats = await this.db
      .select({
        clicks: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .where(
        and(
          eq(linkClicks.partnerId, partnerId),
          gte(linkClicks.clickedAt, startOfDay),
          lte(linkClicks.clickedAt, endOfDay)
        )
      );

    const stats = dayStats[0] || { clicks: 0, conversions: 0, revenue: 0 };

    // Upsert analytics record
    await this.db
      .insert(integrationAnalytics)
      .values({
        partnerId,
        date: startOfDay,
        clicks: Number(stats.clicks),
        conversions: Number(stats.conversions),
        revenue: Number(stats.revenue),
        clickRate: 0, // Would need impressions
        conversionRate:
          Number(stats.clicks) > 0 ? Number(stats.conversions) / Number(stats.clicks) : 0,
      })
      .onConflictDoUpdate({
        target: [integrationAnalytics.partnerId, integrationAnalytics.date],
        set: {
          clicks: Number(stats.clicks),
          conversions: Number(stats.conversions),
          revenue: Number(stats.revenue),
          conversionRate:
            Number(stats.clicks) > 0 ? Number(stats.conversions) / Number(stats.clicks) : 0,
          updatedAt: new Date(),
        },
      });
  }

  // ============================================
  // External API Integration Utilities
  // ============================================

  /**
   * Execute with retry and backoff for external API calls
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    config: RetryConfig = DEFAULT_RETRY_CONFIG
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < config.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Calculate delay with exponential backoff
        const delay = Math.min(
          config.baseDelayMs * Math.pow(2, attempt),
          config.maxDelayMs
        );

        // Wait before retry
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw lastError || new Error('Operation failed after retries');
  }

  /**
   * Check rate limit for partner
   */
  async checkRateLimit(partnerId: string): Promise<boolean> {
    const partner = await this.getPartner(partnerId);
    if (!partner) return false;

    // Count requests in last minute
    const oneMinuteAgo = new Date(Date.now() - 60000);
    const recentClicks = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(linkClicks)
      .where(and(eq(linkClicks.partnerId, partnerId), gte(linkClicks.clickedAt, oneMinuteAgo)));

    const count = Number(recentClicks[0]?.count ?? 0);
    return count < (partner.rateLimitPerMinute ?? 60);
  }
}
