import { Database } from '@/db/client';
import {
  homeInsuranceQuotes,
  HomeInsuranceQuote,
  HomeInsuranceProvider,
  HomeInsuranceCoverageLevel,
  HomeInsuranceCoverageType,
  HOME_INSURANCE_PROVIDER_INFO,
  HOME_INSURANCE_COVERAGE_LEVELS,
  BASE_MONTHLY_RATES,
  HOME_HIGH_VALUE_ITEM_THRESHOLD,
  items,
  locations,
  ItemState,
} from '@/db/schema';
import { eq, and, desc, inArray, notInArray } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'HomeInsuranceQuoteService' });

/**
 * HomeInsuranceQuoteService
 * INS-INT-001: Home insurance quotes - Use inventory for coverage
 *
 * Provides:
 * - Generate coverage summary from inventory
 * - Calculate replacement value total
 * - Integrate insurance quote aggregator
 * - Submit for quotes with inventory data
 * - Display and compare quotes
 * - Track quote-to-policy conversions
 */

// Coverage summary from inventory
export interface CoverageSummary {
  totalValue: number;
  itemCount: number;
  highValueItemCount: number;
  highValueItems: HighValueItem[];
  categoryBreakdown: CategoryBreakdown[];
  locationBreakdown: LocationBreakdown[];
  recommendedCoverage: number;
}

// High-value item requiring potential rider
export interface HighValueItem {
  id: string;
  name: string;
  value: number;
  category?: string;
  requiresRider: boolean;
}

// Category value breakdown
export interface CategoryBreakdown {
  category: string;
  count: number;
  totalValue: number;
}

// Location value breakdown
export interface LocationBreakdown {
  locationId: string;
  locationName: string;
  itemCount: number;
  totalValue: number;
}

// Quote request parameters
export interface QuoteRequestParams {
  userId: string;
  coverageType: HomeInsuranceCoverageType;
  zipCode: string;
  state?: string;
  propertyType?: 'apartment' | 'house' | 'condo';
  coverageLevel?: HomeInsuranceCoverageLevel;
  customCoverageAmount?: number;
}

// Provider quote response
export interface ProviderQuote {
  provider: HomeInsuranceProvider;
  providerQuoteId: string;
  coverageType: HomeInsuranceCoverageType;
  coverageLevel: HomeInsuranceCoverageLevel;
  coverageName: string;
  coverageDescription: string;
  personalPropertyCoverage: number;
  liabilityCoverage: number;
  deductible: number;
  premiumMonthly: number;
  premiumAnnual: number;
  includedCoverages: string[];
  excludedPerils: string[];
  ridersAvailable: Array<{
    name: string;
    description: string;
    additionalPremium: number;
  }>;
  scheduledItemsLimit: number;
  requiresAppraisal: boolean;
  providerRating: number | null;
  providerReviewCount: number | null;
  isAvailable: boolean;
  availabilityMessage: string | null;
  purchaseUrl: string;
  policyDetailsUrl: string;
  claimProcessUrl: string;
  expiresAt: Date;
}

// Quote comparison result
export interface QuoteComparison {
  coverageSummary: CoverageSummary;
  quotes: HomeInsuranceQuote[];
  cheapestQuote: HomeInsuranceQuote | null;
  bestCoverageQuote: HomeInsuranceQuote | null;
  bestRatedQuote: HomeInsuranceQuote | null;
  userId: string;
  hasQuotes: boolean;
  fetchedAt: Date;
}

// Default retry configuration for external API calls
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

// Provider-specific affiliate configurations
const PROVIDER_CONFIGS: Record<
  HomeInsuranceProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  lemonade: {
    name: 'Lemonade',
    baseUrl: 'https://www.lemonade.com/renters/quote',
    affiliateParam: 'affiliate_id',
  },
  statefarm: {
    name: 'State Farm',
    baseUrl: 'https://www.statefarm.com/insurance/home/quote',
    affiliateParam: 'ref',
  },
  progressive: {
    name: 'Progressive',
    baseUrl: 'https://www.progressive.com/homeowners/quote',
    affiliateParam: 'partner_id',
  },
  allstate: {
    name: 'Allstate',
    baseUrl: 'https://www.allstate.com/home-insurance/get-quote',
    affiliateParam: 'referrer',
  },
};

// Item states that should be excluded from coverage calculation
const EXCLUDED_ITEM_STATES: ItemState[] = [ItemState.SOLD, ItemState.DONATED, ItemState.DISPOSED];

export class HomeInsuranceQuoteService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Coverage Summary Generation
  // ============================================

  /**
   * Generate coverage summary from user inventory
   * Uses item values to calculate recommended coverage
   */
  async generateCoverageSummary(userId: string): Promise<CoverageSummary> {
    // Fetch all active items for user (exclude sold, donated, disposed)
    const userItems = await this.db
      .select({
        id: items.id,
        name: items.name,
        currentValue: items.currentValue,
        value: items.value,
        category: items.category,
        currentLocationId: items.currentLocationId,
        state: items.state,
      })
      .from(items)
      .where(
        and(eq(items.userId, userId), notInArray(items.state, EXCLUDED_ITEM_STATES))
      );

    // Get location info
    const locationIds = [...new Set(userItems.map((i) => i.currentLocationId).filter(Boolean))] as string[];
    const userLocations =
      locationIds.length > 0
        ? await this.db
            .select({ id: locations.id, name: locations.name })
            .from(locations)
            .where(inArray(locations.id, locationIds))
        : [];

    const locationMap = new Map(userLocations.map((l) => [l.id, l.name]));

    // Calculate values
    let totalValue = 0;
    const highValueItems: HighValueItem[] = [];
    const categoryMap = new Map<string, { count: number; totalValue: number }>();
    const locationValueMap = new Map<string, { locationName: string; itemCount: number; totalValue: number }>();

    for (const item of userItems) {
      const itemValue = parseFloat(item.currentValue || item.value || '0');
      if (itemValue <= 0) continue;

      totalValue += itemValue;
      const isHighValue = itemValue >= HOME_HIGH_VALUE_ITEM_THRESHOLD;

      // Track high-value items
      if (isHighValue) {
        highValueItems.push({
          id: item.id,
          name: item.name,
          value: itemValue,
          category: item.category || undefined,
          requiresRider: true,
        });
      }

      // Track by category
      const category = item.category || 'Uncategorized';
      const categoryEntry = categoryMap.get(category) || { count: 0, totalValue: 0 };
      categoryEntry.count++;
      categoryEntry.totalValue += itemValue;
      categoryMap.set(category, categoryEntry);

      // Track by location
      if (item.currentLocationId) {
        const locationEntry = locationValueMap.get(item.currentLocationId) || {
          locationName: locationMap.get(item.currentLocationId) || 'Unknown',
          itemCount: 0,
          totalValue: 0,
        };
        locationEntry.itemCount++;
        locationEntry.totalValue += itemValue;
        locationValueMap.set(item.currentLocationId, locationEntry);
      }
    }

    // Sort high-value items by value descending
    highValueItems.sort((a, b) => b.value - a.value);

    // Build category breakdown
    const categoryBreakdown: CategoryBreakdown[] = Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        count: data.count,
        totalValue: Math.round(data.totalValue * 100) / 100,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    // Build location breakdown
    const locationBreakdown: LocationBreakdown[] = Array.from(locationValueMap.entries())
      .map(([locationId, data]) => ({
        locationId,
        locationName: data.locationName,
        itemCount: data.itemCount,
        totalValue: Math.round(data.totalValue * 100) / 100,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    // Recommended coverage: 110% of total value to account for undervaluation
    const recommendedCoverage = Math.ceil(totalValue * 1.1);

    return {
      totalValue: Math.round(totalValue * 100) / 100,
      itemCount: userItems.filter(
        (i) => parseFloat(i.currentValue || i.value || '0') > 0
      ).length,
      highValueItemCount: highValueItems.length,
      highValueItems,
      categoryBreakdown,
      locationBreakdown,
      recommendedCoverage,
    };
  }

  // ============================================
  // Quote Fetching
  // ============================================

  /**
   * Fetch quotes from all providers
   */
  async fetchQuotes(params: QuoteRequestParams): Promise<QuoteComparison> {
    // Generate coverage summary
    const coverageSummary = await this.generateCoverageSummary(params.userId);

    // Determine coverage amount
    const coverageAmount = params.customCoverageAmount || coverageSummary.recommendedCoverage;

    // Clear existing quotes for this user (to get fresh quotes)
    await this.db.delete(homeInsuranceQuotes).where(eq(homeInsuranceQuotes.userId, params.userId));

    // Get providers that support this coverage type
    const providers = (Object.keys(HOME_INSURANCE_PROVIDER_INFO) as HomeInsuranceProvider[]).filter(
      (p) => HOME_INSURANCE_PROVIDER_INFO[p].supportedTypes.includes(params.coverageType)
    );

    // Coverage levels to quote
    const levels: HomeInsuranceCoverageLevel[] = params.coverageLevel
      ? [params.coverageLevel]
      : ['basic', 'standard', 'premium'];

    // Fetch quotes from each provider for each level
    const quotePromises: Promise<ProviderQuote | null>[] = [];

    for (const provider of providers) {
      for (const level of levels) {
        quotePromises.push(
          this.fetchProviderQuote(provider, {
            ...params,
            coverageAmount,
            coverageLevel: level,
            coverageSummary,
          }).catch((err) => {
            logger.warning(`Failed to fetch quote from ${provider}/${level}`, {
              metadata: { error: err?.message, userId: params.userId },
            });
            return null;
          })
        );
      }
    }

    const providerResults = await Promise.all(quotePromises);

    // Save successful quotes to database
    const savedQuotes: HomeInsuranceQuote[] = [];
    for (const quote of providerResults) {
      if (quote) {
        try {
          const [saved] = await this.db
            .insert(homeInsuranceQuotes)
            .values({
              userId: params.userId,
              provider: quote.provider,
              providerQuoteId: quote.providerQuoteId,
              coverageType: quote.coverageType,
              coverageLevel: quote.coverageLevel,
              coverageName: quote.coverageName,
              coverageDescription: quote.coverageDescription,
              personalPropertyCoverage: quote.personalPropertyCoverage.toFixed(2),
              liabilityCoverage: quote.liabilityCoverage.toFixed(2),
              deductible: quote.deductible.toFixed(2),
              premiumMonthly: quote.premiumMonthly.toFixed(2),
              premiumAnnual: quote.premiumAnnual.toFixed(2),
              itemCount: coverageSummary.itemCount,
              highValueItemCount: coverageSummary.highValueItemCount,
              totalInventoryValue: coverageSummary.totalValue.toFixed(2),
              coverageSummary: {
                totalValue: coverageSummary.totalValue,
                categoryBreakdown: coverageSummary.categoryBreakdown,
                highValueItems: coverageSummary.highValueItems,
                locationBreakdown: coverageSummary.locationBreakdown,
              },
              includedCoverages: quote.includedCoverages,
              excludedPerils: quote.excludedPerils,
              ridersAvailable: quote.ridersAvailable,
              scheduledItemsLimit: quote.scheduledItemsLimit.toFixed(2),
              requiresAppraisal: quote.requiresAppraisal,
              providerRating: quote.providerRating?.toFixed(1) ?? null,
              providerReviewCount: quote.providerReviewCount,
              zipCode: params.zipCode,
              state: params.state,
              propertyType: params.propertyType,
              isAvailable: quote.isAvailable,
              availabilityMessage: quote.availabilityMessage,
              purchaseUrl: quote.purchaseUrl,
              policyDetailsUrl: quote.policyDetailsUrl,
              claimProcessUrl: quote.claimProcessUrl,
              expiresAt: quote.expiresAt,
            })
            .returning();
          savedQuotes.push(saved);
        } catch (err) {
          logger.error(err, {
            userAction: 'saveQuote',
            metadata: { provider: quote.provider, userId: params.userId },
          });
        }
      }
    }

    // Find best quotes
    const availableQuotes = savedQuotes.filter((q) => q.isAvailable);

    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.premiumMonthly) < parseFloat(min.premiumMonthly) ? q : min
          )
        : null;

    const bestCoverageQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((best, q) =>
            parseFloat(q.personalPropertyCoverage) > parseFloat(best.personalPropertyCoverage)
              ? q
              : best
          )
        : null;

    const bestRatedQuote =
      availableQuotes.filter((q) => q.providerRating).length > 0
        ? availableQuotes
            .filter((q) => q.providerRating)
            .reduce((best, q) =>
              parseFloat(q.providerRating!) > parseFloat(best.providerRating!) ? q : best
            )
        : null;

    return {
      coverageSummary,
      quotes: savedQuotes,
      cheapestQuote,
      bestCoverageQuote,
      bestRatedQuote,
      userId: params.userId,
      hasQuotes: savedQuotes.length > 0,
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quote from a specific provider
   */
  private async fetchProviderQuote(
    provider: HomeInsuranceProvider,
    params: QuoteRequestParams & {
      coverageAmount: number;
      coverageLevel: HomeInsuranceCoverageLevel;
      coverageSummary: CoverageSummary;
    }
  ): Promise<ProviderQuote> {
    // Check rate limit before making API call
    const partner = await this.integrationService.getPartnerBySlug(provider);
    if (partner) {
      const allowed = await this.integrationService.checkRateLimit(partner.id);
      if (!allowed) {
        throw new Error(`Rate limit exceeded for ${provider}`);
      }
    }

    // Use retry logic for external API calls
    return this.integrationService.executeWithRetry(async () => {
      // Generate mock quote - in production, this calls actual provider API
      return this.generateMockQuote(provider, params);
    }, DEFAULT_RETRY_CONFIG);
  }

  /**
   * Generate mock quote for development/testing
   * In production, replace with actual API calls
   */
  private generateMockQuote(
    provider: HomeInsuranceProvider,
    params: {
      coverageType: HomeInsuranceCoverageType;
      coverageAmount: number;
      coverageLevel: HomeInsuranceCoverageLevel;
      coverageSummary: CoverageSummary;
      zipCode: string;
    }
  ): ProviderQuote {
    const providerInfo = HOME_INSURANCE_PROVIDER_INFO[provider];
    const levelInfo = HOME_INSURANCE_COVERAGE_LEVELS[params.coverageLevel];
    const baseRate = BASE_MONTHLY_RATES[params.coverageLevel];

    // Adjust coverage to be within provider limits
    const coverageAmount = Math.min(
      Math.max(params.coverageAmount, providerInfo.minCoverage),
      providerInfo.maxCoverage
    );

    // Provider-specific rate adjustments
    const providerMultipliers: Record<HomeInsuranceProvider, number> = {
      lemonade: 0.95, // Slightly cheaper (digital-first)
      statefarm: 1.05, // Slightly higher (full service)
      progressive: 0.98, // Competitive pricing
      allstate: 1.02, // Mid-range
    };

    // Location-based adjustments (simplified)
    const zipPrefix = parseInt(params.zipCode.slice(0, 3), 10);
    const locationMultiplier = zipPrefix < 300 ? 0.9 : zipPrefix > 800 ? 1.1 : 1.0;

    const premiumRate = baseRate * providerMultipliers[provider] * locationMultiplier;
    const premiumMonthly = Math.round(coverageAmount * premiumRate * 100) / 100;
    const premiumAnnual = Math.round(premiumMonthly * 12 * 100) / 100;

    // Liability coverage is typically 100k-300k
    const liabilityCoverage =
      params.coverageLevel === 'premium' ? 300000 : params.coverageLevel === 'standard' ? 100000 : 50000;

    // Scheduled items limit varies by level
    const scheduledLimits: Record<HomeInsuranceCoverageLevel, number> = {
      basic: 1500,
      standard: 2500,
      premium: 5000,
    };

    // Build purchase URL
    const purchaseUrl = this.buildPurchaseUrl(provider, {
      coverageAmount,
      coverageType: params.coverageType,
      coverageLevel: params.coverageLevel,
      zipCode: params.zipCode,
    });

    // Quote expires in 30 days for home insurance
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    // Generate provider rating (mock)
    const rating = 3.5 + Math.random() * 1.5; // 3.5 - 5.0
    const reviewCount = 500 + Math.floor(Math.random() * 4500);

    return {
      provider,
      providerQuoteId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      coverageType: params.coverageType,
      coverageLevel: params.coverageLevel,
      coverageName: levelInfo.name,
      coverageDescription: levelInfo.description,
      personalPropertyCoverage: coverageAmount,
      liabilityCoverage,
      deductible: levelInfo.typicalDeductible,
      premiumMonthly,
      premiumAnnual,
      includedCoverages: levelInfo.typicalCoverages,
      excludedPerils:
        params.coverageLevel === 'premium'
          ? ['Flood (separate policy)', 'Earthquake (separate policy)']
          : ['Flood', 'Earthquake', 'Normal wear and tear'],
      ridersAvailable: [
        {
          name: 'Scheduled Personal Property',
          description: 'Additional coverage for high-value items',
          additionalPremium: params.coverageSummary.highValueItemCount * 5,
        },
        {
          name: 'Identity Theft',
          description: 'Protection against identity theft',
          additionalPremium: 3,
        },
        {
          name: 'Water Backup',
          description: 'Coverage for sewer and drain backup',
          additionalPremium: 5,
        },
      ],
      scheduledItemsLimit: scheduledLimits[params.coverageLevel],
      requiresAppraisal: params.coverageSummary.highValueItems.some((i) => i.value >= 10000),
      providerRating: Math.round(rating * 10) / 10,
      providerReviewCount: reviewCount,
      isAvailable: Math.random() > 0.05, // 95% availability
      availabilityMessage: null,
      purchaseUrl,
      policyDetailsUrl: `${providerInfo.websiteUrl}/policy-details`,
      claimProcessUrl: `${providerInfo.websiteUrl}/claims`,
      expiresAt,
    };
  }

  /**
   * Build affiliate purchase URL with tracking parameters
   */
  private buildPurchaseUrl(
    provider: HomeInsuranceProvider,
    params: {
      coverageAmount: number;
      coverageType: HomeInsuranceCoverageType;
      coverageLevel: HomeInsuranceCoverageLevel;
      zipCode: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add common parameters
    url.searchParams.set('coverage', params.coverageAmount.toString());
    url.searchParams.set('type', params.coverageType);
    url.searchParams.set('level', params.coverageLevel);
    url.searchParams.set('zip', params.zipCode);

    // Add affiliate tracking
    const affiliateId =
      process.env[`${provider.toUpperCase()}_INSURANCE_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'home-insurance');

    return url.toString();
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a user
   */
  async getQuotes(userId: string): Promise<HomeInsuranceQuote[]> {
    return this.db.query.homeInsuranceQuotes.findMany({
      where: eq(homeInsuranceQuotes.userId, userId),
      orderBy: [desc(homeInsuranceQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string, userId: string): Promise<HomeInsuranceQuote | null> {
    const result = await this.db.query.homeInsuranceQuotes.findFirst({
      where: and(eq(homeInsuranceQuotes.id, quoteId), eq(homeInsuranceQuotes.userId, userId)),
    });
    return result || null;
  }

  /**
   * Get quote comparison with coverage summary
   */
  async getQuoteComparison(userId: string): Promise<QuoteComparison | null> {
    const quotes = await this.getQuotes(userId);
    const coverageSummary = await this.generateCoverageSummary(userId);

    const availableQuotes = quotes.filter((q) => q.isAvailable);

    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.premiumMonthly) < parseFloat(min.premiumMonthly) ? q : min
          )
        : null;

    const bestCoverageQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((best, q) =>
            parseFloat(q.personalPropertyCoverage) > parseFloat(best.personalPropertyCoverage)
              ? q
              : best
          )
        : null;

    const bestRatedQuote =
      availableQuotes.filter((q) => q.providerRating).length > 0
        ? availableQuotes
            .filter((q) => q.providerRating)
            .reduce((best, q) =>
              parseFloat(q.providerRating!) > parseFloat(best.providerRating!) ? q : best
            )
        : null;

    return {
      coverageSummary,
      quotes,
      cheapestQuote,
      bestCoverageQuote,
      bestRatedQuote,
      userId,
      hasQuotes: quotes.length > 0,
      fetchedAt: quotes[0]?.createdAt || new Date(),
    };
  }

  // ============================================
  // Quote Actions
  // ============================================

  /**
   * Mark a quote as selected by the user
   */
  async selectQuote(quoteId: string, userId: string): Promise<HomeInsuranceQuote | null> {
    const quote = await this.getQuote(quoteId, userId);
    if (!quote) return null;

    // Unselect any previously selected quote
    await this.db
      .update(homeInsuranceQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(homeInsuranceQuotes.userId, userId));

    // Select the new quote
    const [updated] = await this.db
      .update(homeInsuranceQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(eq(homeInsuranceQuotes.id, quoteId))
      .returning();

    return updated || null;
  }

  /**
   * Track when a user clicks a purchase link
   */
  async trackPurchaseClick(
    quoteId: string,
    userId: string,
    context?: {
      deviceType?: 'mobile' | 'tablet' | 'desktop';
      userAgent?: string;
    }
  ): Promise<{ quote: HomeInsuranceQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId, userId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(homeInsuranceQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(homeInsuranceQuotes.id, quoteId))
      .returning();

    if (!updated) return null;

    // Track click in integration service for analytics
    const trackingId = crypto.randomUUID();
    try {
      let partner = await this.integrationService.getPartnerBySlug(quote.provider);
      if (!partner) {
        partner = await this.integrationService.createPartner({
          slug: quote.provider,
          name: PROVIDER_CONFIGS[quote.provider].name,
          type: 'insurance',
          status: 'active',
        });
      }

      await this.integrationService.trackClick({
        partnerId: partner.id,
        targetUrl: quote.purchaseUrl || '',
        context: {
          userId,
          sourceType: 'home_insurance_quote',
          sourceId: quoteId,
          placement: 'insurance_quotes_page',
          deviceType: context?.deviceType,
          userAgent: context?.userAgent,
        },
        affiliateParams: quote.affiliateParams || undefined,
      });
    } catch (err) {
      logger.warning('Failed to track click in integration service', {
        metadata: { quoteId, error: err instanceof Error ? err.message : String(err) },
      });
    }

    return { quote: updated, trackingId };
  }

  /**
   * Record a policy purchase (quote-to-policy conversion)
   */
  async recordPurchase(
    quoteId: string,
    userId: string,
    policyDetails?: {
      policyNumber?: string;
    }
  ): Promise<HomeInsuranceQuote | null> {
    const quote = await this.getQuote(quoteId, userId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(homeInsuranceQuotes)
      .set({
        purchasedAt: new Date(),
        policyNumber: policyDetails?.policyNumber || null,
        updatedAt: new Date(),
      })
      .where(eq(homeInsuranceQuotes.id, quoteId))
      .returning();

    return updated || null;
  }

  /**
   * Check if quotes are still valid (not expired)
   */
  async hasValidQuotes(userId: string): Promise<boolean> {
    const quotes = await this.getQuotes(userId);
    const now = new Date();

    return quotes.some((q) => q.isAvailable && (!q.expiresAt || q.expiresAt > now));
  }

  /**
   * Delete all quotes for a user
   */
  async deleteQuotes(userId: string): Promise<void> {
    await this.db.delete(homeInsuranceQuotes).where(eq(homeInsuranceQuotes.userId, userId));
  }

  // ============================================
  // Provider Information
  // ============================================

  /**
   * Get provider info for display
   */
  getProviderInfo(
    provider: HomeInsuranceProvider
  ): (typeof HOME_INSURANCE_PROVIDER_INFO)[HomeInsuranceProvider] {
    return HOME_INSURANCE_PROVIDER_INFO[provider];
  }

  /**
   * Get all provider infos
   */
  getAllProviderInfos(): typeof HOME_INSURANCE_PROVIDER_INFO {
    return HOME_INSURANCE_PROVIDER_INFO;
  }

  /**
   * Get coverage level info
   */
  getCoverageLevelInfo(
    level: HomeInsuranceCoverageLevel
  ): (typeof HOME_INSURANCE_COVERAGE_LEVELS)[HomeInsuranceCoverageLevel] {
    return HOME_INSURANCE_COVERAGE_LEVELS[level];
  }

  /**
   * Get all coverage levels
   */
  getAllCoverageLevels(): typeof HOME_INSURANCE_COVERAGE_LEVELS {
    return HOME_INSURANCE_COVERAGE_LEVELS;
  }

  // ============================================
  // Conversion Tracking
  // ============================================

  /**
   * Get quote-to-policy conversion metrics
   */
  async getConversionMetrics(userId: string): Promise<{
    totalQuotesRequested: number;
    quotesClicked: number;
    quotesPurchased: number;
    clickThroughRate: number;
    conversionRate: number;
  }> {
    const quotes = await this.getQuotes(userId);

    const totalQuotesRequested = quotes.length;
    const quotesClicked = quotes.filter((q) => q.clickedAt).length;
    const quotesPurchased = quotes.filter((q) => q.purchasedAt).length;

    return {
      totalQuotesRequested,
      quotesClicked,
      quotesPurchased,
      clickThroughRate: totalQuotesRequested > 0 ? quotesClicked / totalQuotesRequested : 0,
      conversionRate: quotesClicked > 0 ? quotesPurchased / quotesClicked : 0,
    };
  }
}
