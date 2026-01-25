import { Database } from '@/db/client';
import {
  movingInsuranceQuotes,
  MovingInsuranceQuote,
  TransitInsuranceProvider,
  CoverageTier,
  TRANSIT_INSURANCE_PROVIDER_INFO,
  COVERAGE_TIERS,
  BASE_PREMIUM_RATES,
  HIGH_VALUE_ITEM_THRESHOLD,
  items,
  movingProjects,
} from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'MovingInsuranceService' });

/**
 * MovingInsuranceService
 * MOV-INT-008: Moving insurance - Transit coverage for valuables
 *
 * Provides:
 * - Calculate coverage needs from inventory value
 * - Integrate moving insurance providers
 * - Show coverage options and pricing
 * - Generate insured items list
 * - Deep link to purchase coverage
 * - Provide certificate for movers
 */

// Insured item for manifest
export interface InsuredItem {
  id: string;
  name: string;
  value: number;
  category?: string;
  requiresRider: boolean;
}

// Coverage needs calculation result
export interface CoverageNeeds {
  totalInventoryValue: number;
  itemCount: number;
  highValueItemCount: number;
  highValueItems: InsuredItem[];
  recommendedCoverage: number;
  minimumCoverage: number;
  items: InsuredItem[];
}

// Quote request parameters
export interface InsuranceQuoteRequestParams {
  projectId: string;
  userId: string;
  coverageTier?: CoverageTier;
  coverageAmount?: number;
}

// Provider quote response
export interface ProviderInsuranceQuote {
  provider: TransitInsuranceProvider;
  providerQuoteId: string;
  coverageTier: CoverageTier;
  coverageName: string;
  coverageDescription: string;
  totalCoverageAmount: number;
  perItemLimit: number | null;
  deductible: number;
  premiumAmount: number;
  premiumRate: number;
  includedPerils: string[];
  excludedPerils: string[];
  requiresItemization: boolean;
  maxClaimPeriod: number;
  providerRating: number | null;
  providerReviewCount: number | null;
  isAvailable: boolean;
  availabilityMessage: string | null;
  purchaseUrl: string;
  certificateTemplateUrl: string;
  claimProcessUrl: string;
  expiresAt: Date;
}

// Quote comparison result
export interface InsuranceQuoteComparison {
  coverageNeeds: CoverageNeeds;
  quotes: MovingInsuranceQuote[];
  cheapestQuote: MovingInsuranceQuote | null;
  bestCoverageQuote: MovingInsuranceQuote | null;
  projectId: string;
  hasQuotes: boolean;
  fetchedAt: Date;
}

// Claim process guidance
export interface ClaimGuidance {
  steps: Array<{
    order: number;
    title: string;
    description: string;
    timeframe?: string;
  }>;
  requiredDocuments: string[];
  contactInfo: {
    phone?: string;
    email?: string;
    website?: string;
  };
  tips: string[];
}

// Default retry configuration for external API calls
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

// Provider-specific affiliate configurations
const PROVIDER_CONFIGS: Record<
  TransitInsuranceProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  movinginsurance: {
    name: 'MovingInsurance.com',
    baseUrl: 'https://www.movinginsurance.com/quote',
    affiliateParam: 'ref',
  },
  reli: {
    name: 'Reli Insurance',
    baseUrl: 'https://www.reli.com/moving/quote',
    affiliateParam: 'partner',
  },
  aimco: {
    name: 'AIMCO Transit Insurance',
    baseUrl: 'https://www.aimco.com/transit/quote',
    affiliateParam: 'affiliate_id',
  },
};

export class MovingInsuranceService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Coverage Needs Calculation
  // ============================================

  /**
   * Calculate coverage needs based on inventory value
   */
  async calculateCoverageNeeds(userId: string, projectId: string): Promise<CoverageNeeds> {
    // Get the project to find source location
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      throw new Error('Moving project not found');
    }

    const locationId = project.fromLocationId;

    // Fetch items from source location
    let itemRows: Array<{
      id: string;
      name: string;
      currentValue: string | null;
      value: string | null;
      category: string | null;
    }> = [];

    if (locationId) {
      itemRows = await this.db
        .select({
          id: items.id,
          name: items.name,
          currentValue: items.currentValue,
          value: items.value,
          category: items.category,
        })
        .from(items)
        .where(and(eq(items.userId, userId), eq(items.currentLocationId, locationId)));
    } else {
      // Get all user items if no source location
      itemRows = await this.db
        .select({
          id: items.id,
          name: items.name,
          currentValue: items.currentValue,
          value: items.value,
          category: items.category,
        })
        .from(items)
        .where(eq(items.userId, userId));
    }

    // Calculate values
    let totalValue = 0;
    const insuredItems: InsuredItem[] = [];
    const highValueItems: InsuredItem[] = [];

    for (const item of itemRows) {
      const itemValue = parseFloat(item.currentValue || item.value || '0');
      if (itemValue > 0) {
        totalValue += itemValue;
        const isHighValue = itemValue >= HIGH_VALUE_ITEM_THRESHOLD;

        const insuredItem: InsuredItem = {
          id: item.id,
          name: item.name,
          value: itemValue,
          category: item.category || undefined,
          requiresRider: isHighValue,
        };

        insuredItems.push(insuredItem);
        if (isHighValue) {
          highValueItems.push(insuredItem);
        }
      }
    }

    // Sort high-value items by value descending
    highValueItems.sort((a, b) => b.value - a.value);

    // Calculate recommended coverage (typically 110% of total value for safety margin)
    const recommendedCoverage = Math.ceil(totalValue * 1.1);
    const minimumCoverage = Math.ceil(totalValue);

    return {
      totalInventoryValue: totalValue,
      itemCount: insuredItems.length,
      highValueItemCount: highValueItems.length,
      highValueItems,
      recommendedCoverage,
      minimumCoverage,
      items: insuredItems,
    };
  }

  // ============================================
  // Quote Management
  // ============================================

  /**
   * Fetch quotes from all providers for a moving project
   */
  async fetchQuotes(params: InsuranceQuoteRequestParams): Promise<InsuranceQuoteComparison> {
    // Calculate coverage needs
    const coverageNeeds = await this.calculateCoverageNeeds(params.userId, params.projectId);

    // Get project details
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, params.projectId),
      with: {
        fromLocation: true,
        toLocation: true,
      },
    });

    if (!project) {
      throw new Error('Moving project not found');
    }

    // Determine coverage amount
    const coverageAmount = params.coverageAmount || coverageNeeds.recommendedCoverage;

    // Clear existing quotes for this project
    await this.db
      .delete(movingInsuranceQuotes)
      .where(eq(movingInsuranceQuotes.projectId, params.projectId));

    // Fetch quotes from each provider for multiple tiers
    const providers: TransitInsuranceProvider[] = ['movinginsurance', 'reli', 'aimco'];
    const tiers: CoverageTier[] = params.coverageTier
      ? [params.coverageTier]
      : ['basic', 'standard', 'comprehensive', 'premium'];

    const quotePromises: Promise<ProviderInsuranceQuote | null>[] = [];

    for (const provider of providers) {
      for (const tier of tiers) {
        quotePromises.push(
          this.fetchProviderQuote(provider, {
            ...params,
            coverageAmount,
            coverageTier: tier,
            coverageNeeds,
            fromZip: this.extractZipCode(project.fromLocation?.address || ''),
            toZip: this.extractZipCode(project.toLocation?.address || ''),
            moveDate: project.moveDate ? new Date(project.moveDate) : undefined,
          }).catch((err) => {
            logger.warning(`Failed to fetch quote from ${provider}/${tier}`, {
              metadata: { error: err?.message, projectId: params.projectId },
            });
            return null;
          })
        );
      }
    }

    const providerResults = await Promise.all(quotePromises);

    // Save successful quotes to database
    const savedQuotes: MovingInsuranceQuote[] = [];
    for (const quote of providerResults) {
      if (quote) {
        try {
          const [saved] = await this.db
            .insert(movingInsuranceQuotes)
            .values({
              projectId: params.projectId,
              provider: quote.provider,
              providerQuoteId: quote.providerQuoteId,
              coverageTier: quote.coverageTier,
              coverageName: quote.coverageName,
              coverageDescription: quote.coverageDescription,
              totalCoverageAmount: quote.totalCoverageAmount.toFixed(2),
              perItemLimit: quote.perItemLimit?.toFixed(2) ?? null,
              deductible: quote.deductible.toFixed(2),
              premiumAmount: quote.premiumAmount.toFixed(2),
              premiumRate: quote.premiumRate.toFixed(4),
              itemCount: coverageNeeds.itemCount,
              highValueItemCount: coverageNeeds.highValueItemCount,
              totalInventoryValue: coverageNeeds.totalInventoryValue.toFixed(2),
              insuredItemsSnapshot: coverageNeeds.items.map((item) => ({
                id: item.id,
                name: item.name,
                value: item.value,
                category: item.category,
                requiresRider: item.requiresRider,
              })),
              includedPerils: quote.includedPerils,
              excludedPerils: quote.excludedPerils,
              requiresItemization: quote.requiresItemization,
              maxClaimPeriod: quote.maxClaimPeriod,
              providerRating: quote.providerRating?.toFixed(1) ?? null,
              providerReviewCount: quote.providerReviewCount,
              fromZipCode: this.extractZipCode(project.fromLocation?.address || ''),
              toZipCode: this.extractZipCode(project.toLocation?.address || ''),
              moveDate: project.moveDate ? new Date(project.moveDate) : null,
              estimatedTransitDays: this.estimateTransitDays(
                this.extractZipCode(project.fromLocation?.address || ''),
                this.extractZipCode(project.toLocation?.address || '')
              ),
              isAvailable: quote.isAvailable,
              availabilityMessage: quote.availabilityMessage,
              purchaseUrl: quote.purchaseUrl,
              certificateTemplateUrl: quote.certificateTemplateUrl,
              claimProcessUrl: quote.claimProcessUrl,
              expiresAt: quote.expiresAt,
            })
            .returning();
          savedQuotes.push(saved);
        } catch (err) {
          logger.error(err, {
            userAction: 'saveQuote',
            metadata: { provider: quote.provider, projectId: params.projectId },
          });
        }
      }
    }

    // Find cheapest and best coverage quotes
    const availableQuotes = savedQuotes.filter((q) => q.isAvailable);

    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.premiumAmount) < parseFloat(min.premiumAmount) ? q : min
          )
        : null;

    const bestCoverageQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((best, q) =>
            parseFloat(q.totalCoverageAmount) > parseFloat(best.totalCoverageAmount) ? q : best
          )
        : null;

    return {
      coverageNeeds,
      quotes: savedQuotes,
      cheapestQuote,
      bestCoverageQuote,
      projectId: params.projectId,
      hasQuotes: savedQuotes.length > 0,
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quote from a specific provider
   */
  private async fetchProviderQuote(
    provider: TransitInsuranceProvider,
    params: InsuranceQuoteRequestParams & {
      coverageAmount: number;
      coverageTier: CoverageTier;
      coverageNeeds: CoverageNeeds;
      fromZip: string;
      toZip: string;
      moveDate?: Date;
    }
  ): Promise<ProviderInsuranceQuote> {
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
    provider: TransitInsuranceProvider,
    params: {
      coverageAmount: number;
      coverageTier: CoverageTier;
      coverageNeeds: CoverageNeeds;
      fromZip: string;
      toZip: string;
      moveDate?: Date;
    }
  ): ProviderInsuranceQuote {
    const providerInfo = TRANSIT_INSURANCE_PROVIDER_INFO[provider];
    const tierInfo = COVERAGE_TIERS[params.coverageTier];
    const baseRate = BASE_PREMIUM_RATES[params.coverageTier];

    // Adjust coverage to be within provider limits
    const coverageAmount = Math.min(
      Math.max(params.coverageAmount, providerInfo.minCoverage),
      providerInfo.maxCoverage
    );

    // Provider-specific rate adjustments
    const providerMultipliers: Record<TransitInsuranceProvider, number> = {
      movinginsurance: 1.0,
      reli: 0.9, // Slightly cheaper
      aimco: 1.2, // Premium pricing for specialty coverage
    };

    const premiumRate = baseRate * providerMultipliers[provider];
    const premiumAmount = Math.round(coverageAmount * premiumRate * 100) / 100;

    // Per-item limit varies by tier
    const perItemLimits: Record<CoverageTier, number | null> = {
      basic: 2500,
      standard: 5000,
      comprehensive: 10000,
      premium: null, // No limit
    };

    // Build purchase URL
    const purchaseUrl = this.buildPurchaseUrl(provider, {
      coverageAmount,
      coverageTier: params.coverageTier,
      fromZip: params.fromZip,
      toZip: params.toZip,
      moveDate: params.moveDate || new Date(),
    });

    // Quote expires in 7 days for insurance
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Generate provider rating (mock)
    const rating = 4.0 + Math.random() * 1.0; // 4.0 - 5.0
    const reviewCount = 100 + Math.floor(Math.random() * 900);

    return {
      provider,
      providerQuoteId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      coverageTier: params.coverageTier,
      coverageName: tierInfo.name,
      coverageDescription: tierInfo.description,
      totalCoverageAmount: coverageAmount,
      perItemLimit: perItemLimits[params.coverageTier],
      deductible: tierInfo.typicalDeductible,
      premiumAmount,
      premiumRate,
      includedPerils: tierInfo.typicalPerils,
      excludedPerils:
        params.coverageTier === 'premium'
          ? []
          : ['Acts of war', 'Nuclear hazard', 'Intentional damage'],
      requiresItemization: params.coverageNeeds.highValueItemCount > 0,
      maxClaimPeriod: 30, // 30 days to file claim
      providerRating: Math.round(rating * 10) / 10,
      providerReviewCount: reviewCount,
      isAvailable: Math.random() > 0.05, // 95% availability
      availabilityMessage: null,
      purchaseUrl,
      certificateTemplateUrl: `${providerInfo.websiteUrl}/certificate`,
      claimProcessUrl: `${providerInfo.websiteUrl}/claims`,
      expiresAt,
    };
  }

  /**
   * Build affiliate purchase URL with tracking parameters
   */
  private buildPurchaseUrl(
    provider: TransitInsuranceProvider,
    params: {
      coverageAmount: number;
      coverageTier: CoverageTier;
      fromZip: string;
      toZip: string;
      moveDate: Date;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add common parameters
    url.searchParams.set('coverage', params.coverageAmount.toString());
    url.searchParams.set('tier', params.coverageTier);
    url.searchParams.set('from', params.fromZip);
    url.searchParams.set('to', params.toZip);
    url.searchParams.set('date', params.moveDate.toISOString().split('T')[0]);

    // Add affiliate tracking
    const affiliateId =
      process.env[`${provider.toUpperCase()}_INSURANCE_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'moving-insurance');

    return url.toString();
  }

  /**
   * Extract zip code from address string
   */
  private extractZipCode(address: string): string {
    const zipMatch = address.match(/\b(\d{5})(?:-\d{4})?\b/);
    return zipMatch ? zipMatch[1] : '';
  }

  /**
   * Estimate transit days based on distance (mock)
   */
  private estimateTransitDays(fromZip: string, toZip: string): number {
    if (!fromZip || !toZip) return 1;

    const fromPrefix = parseInt(fromZip.slice(0, 3), 10);
    const toPrefix = parseInt(toZip.slice(0, 3), 10);
    const prefixDiff = Math.abs(fromPrefix - toPrefix);

    // Rough estimate: local = 1 day, regional = 2-3 days, cross-country = 5-7 days
    if (prefixDiff < 10) return 1;
    if (prefixDiff < 50) return 2;
    if (prefixDiff < 100) return 3;
    if (prefixDiff < 200) return 5;
    return 7;
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a moving project
   */
  async getQuotes(projectId: string): Promise<MovingInsuranceQuote[]> {
    return this.db.query.movingInsuranceQuotes.findMany({
      where: eq(movingInsuranceQuotes.projectId, projectId),
      orderBy: [desc(movingInsuranceQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string): Promise<MovingInsuranceQuote | null> {
    const result = await this.db.query.movingInsuranceQuotes.findFirst({
      where: eq(movingInsuranceQuotes.id, quoteId),
    });
    return result || null;
  }

  /**
   * Get quote comparison with coverage needs
   */
  async getQuoteComparison(
    userId: string,
    projectId: string
  ): Promise<InsuranceQuoteComparison | null> {
    const quotes = await this.getQuotes(projectId);
    const coverageNeeds = await this.calculateCoverageNeeds(userId, projectId);

    const availableQuotes = quotes.filter((q) => q.isAvailable);

    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.premiumAmount) < parseFloat(min.premiumAmount) ? q : min
          )
        : null;

    const bestCoverageQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((best, q) =>
            parseFloat(q.totalCoverageAmount) > parseFloat(best.totalCoverageAmount) ? q : best
          )
        : null;

    return {
      coverageNeeds,
      quotes,
      cheapestQuote,
      bestCoverageQuote,
      projectId,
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
  async selectQuote(quoteId: string): Promise<MovingInsuranceQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Unselect any previously selected quote for this project
    await this.db
      .update(movingInsuranceQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(movingInsuranceQuotes.projectId, quote.projectId));

    // Select the new quote
    const [updated] = await this.db
      .update(movingInsuranceQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(eq(movingInsuranceQuotes.id, quoteId))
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
  ): Promise<{ quote: MovingInsuranceQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(movingInsuranceQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(movingInsuranceQuotes.id, quoteId))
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
          sourceType: 'moving_insurance_quote',
          sourceId: quoteId,
          placement: 'move_dashboard',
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
   * Record a policy purchase
   */
  async recordPurchase(
    quoteId: string,
    policyDetails?: {
      policyNumber?: string;
      policyDocumentUrl?: string;
    }
  ): Promise<MovingInsuranceQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(movingInsuranceQuotes)
      .set({
        purchasedAt: new Date(),
        policyNumber: policyDetails?.policyNumber || null,
        policyDocumentUrl: policyDetails?.policyDocumentUrl || quote.policyDocumentUrl,
        updatedAt: new Date(),
      })
      .where(eq(movingInsuranceQuotes.id, quoteId))
      .returning();

    return updated || null;
  }

  /**
   * Check if quotes are still valid (not expired)
   */
  async hasValidQuotes(projectId: string): Promise<boolean> {
    const quotes = await this.getQuotes(projectId);
    const now = new Date();

    return quotes.some((q) => q.isAvailable && (!q.expiresAt || q.expiresAt > now));
  }

  /**
   * Delete all quotes for a project
   */
  async deleteQuotes(projectId: string): Promise<void> {
    await this.db
      .delete(movingInsuranceQuotes)
      .where(eq(movingInsuranceQuotes.projectId, projectId));
  }

  // ============================================
  // Insured Items List Generation
  // ============================================

  /**
   * Generate insured items list for a quote
   */
  async generateInsuredItemsList(
    quoteId: string
  ): Promise<{
    quote: MovingInsuranceQuote;
    items: InsuredItem[];
    totalValue: number;
    summary: {
      itemCount: number;
      highValueCount: number;
      coverageAmount: number;
      deductible: number;
    };
  } | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const items = (quote.insuredItemsSnapshot || []) as InsuredItem[];
    const totalValue = items.reduce((sum, item) => sum + item.value, 0);

    return {
      quote,
      items,
      totalValue,
      summary: {
        itemCount: items.length,
        highValueCount: items.filter((i) => i.requiresRider).length,
        coverageAmount: parseFloat(quote.totalCoverageAmount),
        deductible: parseFloat(quote.deductible || '0'),
      },
    };
  }

  // ============================================
  // Claim Process Guidance
  // ============================================

  /**
   * Get claim process guidance for a provider
   */
  getClaimGuidance(provider: TransitInsuranceProvider): ClaimGuidance {
    const providerInfo = TRANSIT_INSURANCE_PROVIDER_INFO[provider];

    return {
      steps: [
        {
          order: 1,
          title: 'Document the Damage',
          description:
            'Take photos of all damaged items before moving them. Include close-ups showing the specific damage.',
          timeframe: 'Immediately upon discovery',
        },
        {
          order: 2,
          title: 'File Initial Notice',
          description:
            'Report the damage to your insurance provider within the required timeframe. Most policies require notice within 24-48 hours.',
          timeframe: 'Within 48 hours',
        },
        {
          order: 3,
          title: 'Complete Claim Form',
          description:
            'Fill out the official claim form with details about each damaged item, including purchase price and estimated replacement cost.',
          timeframe: 'Within 7 days',
        },
        {
          order: 4,
          title: 'Gather Documentation',
          description:
            'Collect receipts, appraisals, and any other proof of value for claimed items.',
          timeframe: 'Within 14 days',
        },
        {
          order: 5,
          title: 'Submit Complete Claim',
          description:
            'Submit your completed claim with all supporting documentation. Keep copies of everything submitted.',
          timeframe: 'Within 30 days',
        },
      ],
      requiredDocuments: [
        'Photos of damaged items',
        'Original purchase receipts (if available)',
        'Appraisals for high-value items',
        'Inventory list from the move',
        'Bill of lading/moving contract',
        'Written description of how damage occurred',
      ],
      contactInfo: {
        website: providerInfo.websiteUrl + '/claims',
        email: `claims@${provider}.com`,
        phone: '1-800-CLAIMS',
      },
      tips: [
        'Never dispose of damaged items until the claim is resolved',
        'Keep all original packaging and moving materials',
        'Get repair estimates from qualified professionals',
        'Be thorough but honest in your documentation',
        'Follow up regularly on your claim status',
      ],
    };
  }

  // ============================================
  // Provider Information
  // ============================================

  /**
   * Get provider info for display
   */
  getProviderInfo(
    provider: TransitInsuranceProvider
  ): (typeof TRANSIT_INSURANCE_PROVIDER_INFO)[TransitInsuranceProvider] {
    return TRANSIT_INSURANCE_PROVIDER_INFO[provider];
  }

  /**
   * Get all provider infos
   */
  getAllProviderInfos(): typeof TRANSIT_INSURANCE_PROVIDER_INFO {
    return TRANSIT_INSURANCE_PROVIDER_INFO;
  }

  /**
   * Get coverage tier info
   */
  getCoverageTierInfo(tier: CoverageTier): (typeof COVERAGE_TIERS)[CoverageTier] {
    return COVERAGE_TIERS[tier];
  }

  /**
   * Get all coverage tiers
   */
  getAllCoverageTiers(): typeof COVERAGE_TIERS {
    return COVERAGE_TIERS;
  }
}
