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

  // ============================================
  // Partner Dashboard (INTEG-003)
  // ============================================

  /**
   * Dashboard overview with summary metrics
   */
  async getDashboardOverview(options?: {
    startDate?: Date;
    endDate?: Date;
  }): Promise<{
    totalClicks: number;
    totalConversions: number;
    totalRevenue: number;
    overallConversionRate: number;
    activePartners: number;
    averageRevenuePerConversion: number;
    clicksChange: number;
    revenueChange: number;
  }> {
    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Calculate previous period for comparison
    const periodLength = endDate.getTime() - startDate.getTime();
    const prevEndDate = startDate;
    const prevStartDate = new Date(startDate.getTime() - periodLength);

    // Current period stats
    const currentStats = await this.db
      .select({
        clicks: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
        partners: sql<number>`count(distinct ${linkClicks.partnerId})`,
      })
      .from(linkClicks)
      .where(and(gte(linkClicks.clickedAt, startDate), lte(linkClicks.clickedAt, endDate)));

    // Previous period stats for comparison
    const prevStats = await this.db
      .select({
        clicks: sql<number>`count(*)`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .where(and(gte(linkClicks.clickedAt, prevStartDate), lte(linkClicks.clickedAt, prevEndDate)));

    const current = currentStats[0] || { clicks: 0, conversions: 0, revenue: 0, partners: 0 };
    const prev = prevStats[0] || { clicks: 0, revenue: 0 };

    const totalClicks = Number(current.clicks);
    const totalConversions = Number(current.conversions);
    const totalRevenue = Number(current.revenue);
    const prevClicks = Number(prev.clicks);
    const prevRevenue = Number(prev.revenue);

    return {
      totalClicks,
      totalConversions,
      totalRevenue,
      overallConversionRate: totalClicks > 0 ? (totalConversions / totalClicks) * 100 : 0,
      activePartners: Number(current.partners),
      averageRevenuePerConversion: totalConversions > 0 ? totalRevenue / totalConversions : 0,
      clicksChange: prevClicks > 0 ? ((totalClicks - prevClicks) / prevClicks) * 100 : 0,
      revenueChange: prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0,
    };
  }

  /**
   * Get top performing partners by revenue
   */
  async getTopPartners(options?: {
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    sortBy?: 'revenue' | 'clicks' | 'conversions' | 'conversionRate';
  }): Promise<
    Array<{
      partnerId: string;
      partnerName: string;
      partnerType: string;
      clicks: number;
      conversions: number;
      revenue: number;
      conversionRate: number;
      revenueSharePercentage: number;
      estimatedPayout: number;
    }>
  > {
    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const limit = options?.limit ?? 10;
    const sortBy = options?.sortBy ?? 'revenue';

    const results = await this.db
      .select({
        partnerId: partners.id,
        partnerName: partners.name,
        partnerType: partners.type,
        revenueSharePercentage: partners.revenueSharePercentage,
        clicks: sql<number>`count(${linkClicks.id})`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(partners)
      .leftJoin(
        linkClicks,
        and(
          eq(partners.id, linkClicks.partnerId),
          gte(linkClicks.clickedAt, startDate),
          lte(linkClicks.clickedAt, endDate)
        )
      )
      .where(eq(partners.status, 'active'))
      .groupBy(partners.id, partners.name, partners.type, partners.revenueSharePercentage);

    const mapped = results.map((r) => {
      const clicks = Number(r.clicks);
      const conversions = Number(r.conversions);
      const revenue = Number(r.revenue);
      const revenueShare = Number(r.revenueSharePercentage) || 0;

      return {
        partnerId: r.partnerId,
        partnerName: r.partnerName,
        partnerType: r.partnerType,
        clicks,
        conversions,
        revenue,
        conversionRate: clicks > 0 ? (conversions / clicks) * 100 : 0,
        revenueSharePercentage: revenueShare,
        estimatedPayout: revenue * (revenueShare / 100),
      };
    });

    // Sort by specified metric
    mapped.sort((a, b) => {
      switch (sortBy) {
        case 'clicks':
          return b.clicks - a.clicks;
        case 'conversions':
          return b.conversions - a.conversions;
        case 'conversionRate':
          return b.conversionRate - a.conversionRate;
        case 'revenue':
        default:
          return b.revenue - a.revenue;
      }
    });

    return mapped.slice(0, limit);
  }

  /**
   * Calculate ROI for a partner
   */
  async getPartnerROI(
    partnerId: string,
    options?: { startDate?: Date; endDate?: Date }
  ): Promise<{
    partnerId: string;
    partnerName: string;
    revenue: number;
    estimatedCost: number;
    roi: number;
    costPerClick: number;
    costPerConversion: number;
    clicks: number;
    conversions: number;
  }> {
    const partner = await this.getPartner(partnerId);
    if (!partner) {
      throw new Error(`Partner not found: ${partnerId}`);
    }

    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    const stats = await this.db
      .select({
        clicks: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .where(
        and(
          eq(linkClicks.partnerId, partnerId),
          gte(linkClicks.clickedAt, startDate),
          lte(linkClicks.clickedAt, endDate)
        )
      );

    const result = stats[0] || { clicks: 0, conversions: 0, revenue: 0 };
    const clicks = Number(result.clicks);
    const conversions = Number(result.conversions);
    const revenue = Number(result.revenue);

    // Estimate cost based on revenue share percentage
    const revenueShare = partner.revenueSharePercentage ?? 0;
    const estimatedCost = revenue * (revenueShare / 100);

    return {
      partnerId: partner.id,
      partnerName: partner.name,
      revenue,
      estimatedCost,
      roi: estimatedCost > 0 ? ((revenue - estimatedCost) / estimatedCost) * 100 : revenue > 0 ? 100 : 0,
      costPerClick: clicks > 0 ? estimatedCost / clicks : 0,
      costPerConversion: conversions > 0 ? estimatedCost / conversions : 0,
      clicks,
      conversions,
    };
  }

  /**
   * Get performance trends over time
   */
  async getPerformanceTrends(options?: {
    partnerId?: string;
    startDate?: Date;
    endDate?: Date;
    granularity?: 'day' | 'week' | 'month';
  }): Promise<
    Array<{
      date: string;
      clicks: number;
      conversions: number;
      revenue: number;
      conversionRate: number;
    }>
  > {
    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const granularity = options?.granularity ?? 'day';

    const dateFormat =
      granularity === 'month'
        ? sql`to_char(${linkClicks.clickedAt}, 'YYYY-MM')`
        : granularity === 'week'
          ? sql`to_char(${linkClicks.clickedAt}, 'IYYY-IW')`
          : sql`to_char(${linkClicks.clickedAt}, 'YYYY-MM-DD')`;

    const conditions = [gte(linkClicks.clickedAt, startDate), lte(linkClicks.clickedAt, endDate)];

    if (options?.partnerId) {
      conditions.push(eq(linkClicks.partnerId, options.partnerId));
    }

    const results = await this.db
      .select({
        date: dateFormat,
        clicks: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .where(and(...conditions))
      .groupBy(dateFormat)
      .orderBy(dateFormat);

    return results.map((r) => {
      const clicks = Number(r.clicks);
      const conversions = Number(r.conversions);
      return {
        date: String(r.date),
        clicks,
        conversions,
        revenue: Number(r.revenue),
        conversionRate: clicks > 0 ? (conversions / clicks) * 100 : 0,
      };
    });
  }

  /**
   * Identify optimization opportunities
   */
  async getOptimizationOpportunities(options?: {
    startDate?: Date;
    endDate?: Date;
  }): Promise<
    Array<{
      type: 'underperforming' | 'high_potential' | 'inactive';
      partnerId: string;
      partnerName: string;
      message: string;
      metric: string;
      value: number;
      benchmark: number;
    }>
  > {
    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    const opportunities: Array<{
      type: 'underperforming' | 'high_potential' | 'inactive';
      partnerId: string;
      partnerName: string;
      message: string;
      metric: string;
      value: number;
      benchmark: number;
    }> = [];

    // Get all partner stats
    const partnerStats = await this.db
      .select({
        partnerId: partners.id,
        partnerName: partners.name,
        clicks: sql<number>`count(${linkClicks.id})`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(partners)
      .leftJoin(
        linkClicks,
        and(
          eq(partners.id, linkClicks.partnerId),
          gte(linkClicks.clickedAt, startDate),
          lte(linkClicks.clickedAt, endDate)
        )
      )
      .where(eq(partners.status, 'active'))
      .groupBy(partners.id, partners.name);

    // Calculate averages
    const statsWithRates = partnerStats.map((s) => ({
      ...s,
      clicks: Number(s.clicks),
      conversions: Number(s.conversions),
      revenue: Number(s.revenue),
      conversionRate: Number(s.clicks) > 0 ? Number(s.conversions) / Number(s.clicks) : 0,
    }));

    const avgConversionRate =
      statsWithRates.reduce((sum, s) => sum + s.conversionRate, 0) / (statsWithRates.length || 1);
    const avgClicks = statsWithRates.reduce((sum, s) => sum + s.clicks, 0) / (statsWithRates.length || 1);

    for (const stat of statsWithRates) {
      // Inactive partners (no clicks)
      if (stat.clicks === 0) {
        opportunities.push({
          type: 'inactive',
          partnerId: stat.partnerId,
          partnerName: stat.partnerName,
          message: 'No clicks recorded in this period. Consider reviewing placement or activation.',
          metric: 'clicks',
          value: 0,
          benchmark: avgClicks,
        });
        continue;
      }

      // Underperforming (conversion rate < 50% of average)
      if (stat.conversionRate < avgConversionRate * 0.5 && stat.clicks > 10) {
        opportunities.push({
          type: 'underperforming',
          partnerId: stat.partnerId,
          partnerName: stat.partnerName,
          message: `Conversion rate (${(stat.conversionRate * 100).toFixed(1)}%) is below average. Review targeting or partner quality.`,
          metric: 'conversionRate',
          value: stat.conversionRate * 100,
          benchmark: avgConversionRate * 100,
        });
      }

      // High potential (high clicks but low conversions)
      if (stat.clicks > avgClicks * 1.5 && stat.conversionRate < avgConversionRate) {
        opportunities.push({
          type: 'high_potential',
          partnerId: stat.partnerId,
          partnerName: stat.partnerName,
          message: `High traffic (${stat.clicks} clicks) but below-average conversions. Optimize conversion funnel.`,
          metric: 'clicks',
          value: stat.clicks,
          benchmark: avgClicks,
        });
      }
    }

    return opportunities;
  }

  /**
   * Export partner analytics to CSV format
   */
  async exportAnalyticsReport(options?: {
    startDate?: Date;
    endDate?: Date;
    partnerId?: string;
  }): Promise<string> {
    const endDate = options?.endDate ?? new Date();
    const startDate = options?.startDate ?? new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    const conditions = [gte(linkClicks.clickedAt, startDate), lte(linkClicks.clickedAt, endDate)];

    if (options?.partnerId) {
      conditions.push(eq(linkClicks.partnerId, options.partnerId));
    }

    // Get daily aggregated data
    const dailyStats = await this.db
      .select({
        date: sql<string>`to_char(${linkClicks.clickedAt}, 'YYYY-MM-DD')`,
        partnerId: partners.id,
        partnerName: partners.name,
        partnerType: partners.type,
        clicks: sql<number>`count(*)`,
        conversions: sql<number>`count(${linkClicks.conversionId})`,
        revenue: sql<number>`coalesce(sum(${linkClicks.conversionValue}), 0)`,
      })
      .from(linkClicks)
      .innerJoin(partners, eq(linkClicks.partnerId, partners.id))
      .where(and(...conditions))
      .groupBy(
        sql`to_char(${linkClicks.clickedAt}, 'YYYY-MM-DD')`,
        partners.id,
        partners.name,
        partners.type
      )
      .orderBy(sql`to_char(${linkClicks.clickedAt}, 'YYYY-MM-DD')`);

    // Build CSV
    const headers = [
      'Date',
      'Partner ID',
      'Partner Name',
      'Partner Type',
      'Clicks',
      'Conversions',
      'Revenue',
      'Conversion Rate (%)',
      'Revenue Per Click',
    ];

    const lines: string[] = [headers.join(',')];

    for (const row of dailyStats) {
      const clicks = Number(row.clicks);
      const conversions = Number(row.conversions);
      const revenue = Number(row.revenue);
      const conversionRate = clicks > 0 ? ((conversions / clicks) * 100).toFixed(2) : '0.00';
      const revenuePerClick = clicks > 0 ? (revenue / clicks).toFixed(2) : '0.00';

      const values = [
        row.date,
        row.partnerId,
        this.escapeCSVValue(row.partnerName),
        row.partnerType,
        clicks.toString(),
        conversions.toString(),
        revenue.toFixed(2),
        conversionRate,
        revenuePerClick,
      ];

      lines.push(values.join(','));
    }

    return lines.join('\n');
  }

  /**
   * Escape a value for CSV output
   */
  private escapeCSVValue(value: string): string {
    if (value.includes(',') || value.includes('\n') || value.includes('"')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
