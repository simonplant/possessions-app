import { Database } from '@/db/client';
import {
  fullserviceMoverQuotes,
  FullserviceMoverQuote,
  MoverProvider,
  MoveType,
  MOVER_PROVIDER_INFO,
  SERVICE_LEVELS,
  MOVE_TYPE_THRESHOLDS,
  WEIGHT_ESTIMATION,
  items,
  containers,
  movingProjects,
} from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'FullserviceMoverQuoteService' });

/**
 * FullserviceMoverQuoteService
 * MOV-INT-003: Full-service mover integration - MovingHelper, Unpakt, MovingAPT
 *
 * Provides:
 * - Inventory manifest generation for accurate quotes
 * - Quote fetching from moving company aggregators
 * - Local and long-distance move support
 * - Company ratings and reviews display
 * - Affiliate deep link generation for booking
 * - Quote-to-booking funnel tracking
 * - Follow-up request handling
 */

// Inventory manifest for quotes
export interface InventoryManifest {
  itemCount: number;
  containerCount: number;
  estimatedWeight: number; // lbs
  estimatedCubicFeet: number;
  items: Array<{ name: string; category?: string; weight?: number }>;
  containers: Array<{ name: string; size?: string }>;
  generatedAt: Date;
}

// Quote request parameters
export interface MoverQuoteRequestParams {
  projectId: string;
  userId: string;
  moveDate?: Date;
  fromZipCode?: string;
  toZipCode?: string;
  serviceLevel?: 'basic' | 'standard' | 'premium' | 'white_glove';
}

// Provider quote response
export interface ProviderMoverQuote {
  provider: MoverProvider;
  providerQuoteId: string;
  companyName: string;
  companyId: string;
  companyRating: number | null;
  companyReviewCount: number | null;
  companyLicenseNumber: string | null;
  companyYearsInBusiness: number | null;
  companyLogoUrl: string | null;
  moveType: MoveType;
  distanceMiles: number | null;
  serviceLevel: string;
  serviceDescription: string;
  includedServices: string[];
  additionalServices: Array<{ name: string; price: number; included: boolean }>;
  estimatedPrice: number;
  priceRangeLow: number | null;
  priceRangeHigh: number | null;
  bindingEstimate: boolean;
  depositRequired: number | null;
  depositPercent: number | null;
  estimatedDuration: string | null;
  liabilityCoverage: string;
  fullValueProtection: number | null;
  insuranceIncluded: boolean;
  isAvailable: boolean;
  availabilityMessage: string | null;
  bookingUrl: string;
  expiresAt: Date;
}

// Quote comparison result
export interface MoverQuoteComparison {
  manifest: InventoryManifest;
  quotes: FullserviceMoverQuote[];
  cheapestQuote: FullserviceMoverQuote | null;
  bestRatedQuote: FullserviceMoverQuote | null;
  projectId: string;
  hasQuotes: boolean;
  moveType: MoveType;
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
  MoverProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  movinghelper: {
    name: 'Moving.com Helper',
    baseUrl: 'https://www.moving.com/moving-companies/quote',
    affiliateParam: 'partner_id',
  },
  unpakt: {
    name: 'Unpakt',
    baseUrl: 'https://www.unpakt.com/book',
    affiliateParam: 'ref',
  },
  movingapt: {
    name: 'Moving APT',
    baseUrl: 'https://www.movingapt.com/quote',
    affiliateParam: 'affiliate',
  },
};

export class FullserviceMoverQuoteService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Inventory Manifest Generation
  // ============================================

  /**
   * Generate inventory manifest for quote requests
   * Includes items and containers with weight estimates
   */
  async generateInventoryManifest(
    userId: string,
    projectId: string
  ): Promise<InventoryManifest> {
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
      name: string;
      category: string | null;
      weight: { value?: number; unit?: string } | null;
    }> = [];
    let containerRows: Array<{
      name: string;
      type: string | null;
    }> = [];

    if (locationId) {
      // Get items at source location
      itemRows = await this.db
        .select({
          name: items.name,
          category: items.category,
          weight: items.weight,
        })
        .from(items)
        .where(and(eq(items.userId, userId), eq(items.currentLocationId, locationId)));

      // Get containers at source location
      containerRows = await this.db
        .select({
          name: containers.name,
          type: containers.type,
        })
        .from(containers)
        .where(and(eq(containers.userId, userId), eq(containers.currentLocationId, locationId)));
    } else {
      // Get all user items if no source location
      itemRows = await this.db
        .select({
          name: items.name,
          category: items.category,
          weight: items.weight,
        })
        .from(items)
        .where(eq(items.userId, userId));

      containerRows = await this.db
        .select({
          name: containers.name,
          type: containers.type,
        })
        .from(containers)
        .where(eq(containers.userId, userId));
    }

    // Calculate estimated weight
    let totalWeight = 0;
    const manifestItems: Array<{ name: string; category?: string; weight?: number }> = [];

    for (const item of itemRows) {
      let itemWeight = WEIGHT_ESTIMATION.DEFAULT_LBS_PER_ITEM;
      const weight = item.weight as { value?: number; unit?: string } | null;
      if (weight?.value) {
        itemWeight = weight.unit === 'kg' ? weight.value * 2.205 : weight.value;
      }
      totalWeight += itemWeight;
      manifestItems.push({
        name: item.name,
        category: item.category || undefined,
        weight: Math.round(itemWeight),
      });
    }

    // Add container weights
    const containerWeight = containerRows.length * WEIGHT_ESTIMATION.DEFAULT_LBS_PER_CONTAINER;
    totalWeight += containerWeight;

    const manifestContainers = containerRows.map((c) => ({
      name: c.name,
      size: c.type || undefined, // Use container type as size indicator
    }));

    // Estimate cubic feet from weight
    const estimatedCubicFeet = totalWeight * WEIGHT_ESTIMATION.CUBIC_FEET_PER_LB;

    return {
      itemCount: itemRows.length,
      containerCount: containerRows.length,
      estimatedWeight: Math.round(totalWeight),
      estimatedCubicFeet: Math.round(estimatedCubicFeet),
      items: manifestItems,
      containers: manifestContainers,
      generatedAt: new Date(),
    };
  }

  // ============================================
  // Move Type Classification
  // ============================================

  /**
   * Determine move type based on distance
   */
  classifyMoveType(distanceMiles: number | null, crossesStateBoundary: boolean = false): MoveType {
    if (crossesStateBoundary) {
      return 'interstate';
    }
    if (!distanceMiles || distanceMiles <= MOVE_TYPE_THRESHOLDS.LOCAL_MAX_MILES) {
      return 'local';
    }
    return 'long_distance';
  }

  /**
   * Estimate distance between zip codes (mock for development)
   * In production, use a geocoding/distance API
   */
  async estimateDistance(fromZip: string, toZip: string): Promise<number> {
    // Simple mock based on zip code prefix difference
    // In production, integrate with Google Maps Distance Matrix or similar
    const fromPrefix = parseInt(fromZip.slice(0, 3), 10);
    const toPrefix = parseInt(toZip.slice(0, 3), 10);
    const prefixDiff = Math.abs(fromPrefix - toPrefix);

    // Rough estimate: each prefix difference ~20 miles
    return prefixDiff * 20;
  }

  // ============================================
  // Quote Management
  // ============================================

  /**
   * Fetch quotes from all providers for a moving project
   */
  async fetchQuotes(params: MoverQuoteRequestParams): Promise<MoverQuoteComparison> {
    // Generate inventory manifest
    const manifest = await this.generateInventoryManifest(params.userId, params.projectId);

    // Get project details for location info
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

    // Determine zip codes
    const fromZip = params.fromZipCode || this.extractZipCode(project.fromLocation?.address || '');
    const toZip = params.toZipCode || this.extractZipCode(project.toLocation?.address || '');

    // Estimate distance and classify move type
    const distanceMiles = fromZip && toZip ? await this.estimateDistance(fromZip, toZip) : null;
    const moveType = this.classifyMoveType(distanceMiles);

    // Clear existing quotes for this project (they may be stale)
    await this.db
      .delete(fullserviceMoverQuotes)
      .where(eq(fullserviceMoverQuotes.projectId, params.projectId));

    // Fetch quotes from each provider
    const providers: MoverProvider[] = ['movinghelper', 'unpakt', 'movingapt'];
    const quotePromises = providers.map((provider) =>
      this.fetchProviderQuotes(provider, {
        ...params,
        manifest,
        fromZip: fromZip || '',
        toZip: toZip || '',
        fromAddress: project.fromLocation?.address || '',
        toAddress: project.toLocation?.address || '',
        distanceMiles,
        moveType,
        serviceLevel: params.serviceLevel || 'standard',
      })
    );

    const providerResults = await Promise.allSettled(quotePromises);

    // Flatten and save successful quotes to database
    const savedQuotes: FullserviceMoverQuote[] = [];
    for (let i = 0; i < providerResults.length; i++) {
      const result = providerResults[i];
      if (result.status === 'fulfilled' && result.value) {
        for (const quote of result.value) {
          try {
            const [saved] = await this.db
              .insert(fullserviceMoverQuotes)
              .values({
                projectId: params.projectId,
                provider: quote.provider,
                providerQuoteId: quote.providerQuoteId,
                companyName: quote.companyName,
                companyId: quote.companyId,
                companyRating: quote.companyRating?.toFixed(1) ?? null,
                companyReviewCount: quote.companyReviewCount,
                companyLicenseNumber: quote.companyLicenseNumber,
                companyYearsInBusiness: quote.companyYearsInBusiness,
                companyLogoUrl: quote.companyLogoUrl,
                moveType: quote.moveType,
                distanceMiles: quote.distanceMiles,
                itemCount: manifest.itemCount,
                containerCount: manifest.containerCount,
                estimatedWeight: manifest.estimatedWeight.toFixed(2),
                estimatedCubicFeet: manifest.estimatedCubicFeet.toFixed(2),
                manifestSnapshot: {
                  items: manifest.items,
                  containers: manifest.containers,
                  generatedAt: manifest.generatedAt.toISOString(),
                },
                serviceLevel: quote.serviceLevel,
                serviceDescription: quote.serviceDescription,
                includedServices: quote.includedServices,
                additionalServices: quote.additionalServices,
                estimatedPrice: quote.estimatedPrice.toFixed(2),
                priceRangeLow: quote.priceRangeLow?.toFixed(2) ?? null,
                priceRangeHigh: quote.priceRangeHigh?.toFixed(2) ?? null,
                bindingEstimate: quote.bindingEstimate,
                depositRequired: quote.depositRequired?.toFixed(2) ?? null,
                depositPercent: quote.depositPercent,
                fromZipCode: fromZip,
                fromAddress: project.fromLocation?.address,
                toZipCode: toZip,
                toAddress: project.toLocation?.address,
                moveDate: params.moveDate || (project.moveDate ? new Date(project.moveDate) : null),
                estimatedDuration: quote.estimatedDuration,
                liabilityCoverage: quote.liabilityCoverage,
                fullValueProtection: quote.fullValueProtection?.toFixed(2) ?? null,
                insuranceIncluded: quote.insuranceIncluded,
                isAvailable: quote.isAvailable,
                availabilityMessage: quote.availabilityMessage,
                bookingUrl: quote.bookingUrl,
                expiresAt: quote.expiresAt,
              })
              .returning();
            savedQuotes.push(saved);
          } catch (err) {
            logger.error(err, {
              userAction: 'saveQuote',
              metadata: { provider: providers[i], projectId: params.projectId },
            });
          }
        }
      } else if (result.status === 'rejected') {
        logger.warning(`Failed to fetch quotes from ${providers[i]}`, {
          metadata: { error: result.reason?.message, projectId: params.projectId },
        });
      }
    }

    // Find cheapest and best-rated quotes
    const availableQuotes = savedQuotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.estimatedPrice) < parseFloat(min.estimatedPrice) ? q : min
          )
        : null;

    const quotesWithRatings = availableQuotes.filter(
      (q) => q.companyRating !== null && parseFloat(q.companyRating) > 0
    );
    const bestRatedQuote =
      quotesWithRatings.length > 0
        ? quotesWithRatings.reduce((best, q) =>
            parseFloat(q.companyRating!) > parseFloat(best.companyRating!) ? q : best
          )
        : null;

    return {
      manifest,
      quotes: savedQuotes,
      cheapestQuote,
      bestRatedQuote,
      projectId: params.projectId,
      hasQuotes: savedQuotes.length > 0,
      moveType,
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quotes from a specific provider
   * Each provider may return multiple company quotes
   */
  private async fetchProviderQuotes(
    provider: MoverProvider,
    params: MoverQuoteRequestParams & {
      manifest: InventoryManifest;
      fromZip: string;
      toZip: string;
      fromAddress: string;
      toAddress: string;
      distanceMiles: number | null;
      moveType: MoveType;
      serviceLevel: string;
    }
  ): Promise<ProviderMoverQuote[]> {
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
      // Generate mock quotes - each provider returns 2-3 companies
      const quotes = this.generateMockQuotes(provider, params);
      return quotes;
    }, DEFAULT_RETRY_CONFIG);
  }

  /**
   * Generate mock quotes for development/testing
   * In production, replace with actual API calls
   */
  private generateMockQuotes(
    provider: MoverProvider,
    params: {
      moveDate?: Date;
      manifest: InventoryManifest;
      fromZip: string;
      toZip: string;
      distanceMiles: number | null;
      moveType: MoveType;
      serviceLevel: string;
    }
  ): ProviderMoverQuote[] {
    const _config = PROVIDER_CONFIGS[provider];
    const serviceLevelInfo = SERVICE_LEVELS[params.serviceLevel] || SERVICE_LEVELS.standard;

    // Base pricing based on weight and distance
    const baseWeight = params.manifest.estimatedWeight;
    const baseMiles = params.distanceMiles || 25;

    // Pricing formula: base + weight component + distance component
    const calculatePrice = (multiplier: number): number => {
      const weightCost = baseWeight * 0.5; // $0.50 per lb
      const distanceCost = baseMiles * 2.5; // $2.50 per mile
      const baseCost = 300; // Minimum charge
      const serviceLevelMultiplier =
        params.serviceLevel === 'white_glove'
          ? 2.0
          : params.serviceLevel === 'premium'
            ? 1.5
            : params.serviceLevel === 'standard'
              ? 1.2
              : 1.0;

      return Math.round((baseCost + weightCost + distanceCost) * multiplier * serviceLevelMultiplier);
    };

    // Generate 2-3 company quotes per provider
    const companyCount = 2 + Math.floor(Math.random() * 2); // 2 or 3
    const quotes: ProviderMoverQuote[] = [];

    const companyNames: Record<MoverProvider, string[]> = {
      movinghelper: ['Two Men and a Truck', 'Allied Van Lines', 'United Van Lines', 'Mayflower'],
      unpakt: ['Piece of Cake Moving', 'Flat Rate Moving', 'Moishe Moving', 'Oz Moving'],
      movingapt: ['College Hunks Moving', 'Bellhops', 'You Move Me', 'All My Sons Moving'],
    };

    const providerNames = companyNames[provider];

    for (let i = 0; i < companyCount; i++) {
      const priceMultiplier = 0.85 + Math.random() * 0.3; // 0.85 - 1.15
      const estimatedPrice = calculatePrice(priceMultiplier);
      const priceRange = estimatedPrice * 0.15; // +/- 15%

      const rating = 3.5 + Math.random() * 1.5; // 3.5 - 5.0
      const reviewCount = 50 + Math.floor(Math.random() * 500);
      const yearsInBusiness = 5 + Math.floor(Math.random() * 30);

      const companyName = providerNames[i % providerNames.length];
      const hours = Math.max(2, Math.ceil(baseWeight / 400)); // ~400 lbs per hour

      // Build booking URL
      const bookingUrl = this.buildBookingUrl(provider, {
        moveDate: params.moveDate || new Date(),
        fromZip: params.fromZip,
        toZip: params.toZip,
        serviceLevel: params.serviceLevel,
        companyId: `${provider}-company-${i}`,
      });

      // Quote expires in 48 hours for full-service moves
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 48);

      quotes.push({
        provider,
        providerQuoteId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        companyName,
        companyId: `${provider}-company-${i}`,
        companyRating: Math.round(rating * 10) / 10,
        companyReviewCount: reviewCount,
        companyLicenseNumber: `USDOT-${1000000 + Math.floor(Math.random() * 9000000)}`,
        companyYearsInBusiness: yearsInBusiness,
        companyLogoUrl: null,
        moveType: params.moveType,
        distanceMiles: params.distanceMiles,
        serviceLevel: params.serviceLevel,
        serviceDescription: serviceLevelInfo.description,
        includedServices: serviceLevelInfo.typicalServices,
        additionalServices: [
          { name: 'Packing materials', price: 150, included: params.serviceLevel !== 'basic' },
          { name: 'Piano moving', price: 200, included: false },
          { name: 'Appliance disconnect/reconnect', price: 100, included: false },
        ],
        estimatedPrice,
        priceRangeLow: Math.round(estimatedPrice - priceRange),
        priceRangeHigh: Math.round(estimatedPrice + priceRange),
        bindingEstimate: provider === 'unpakt' || Math.random() > 0.5,
        depositRequired: Math.round(estimatedPrice * 0.2),
        depositPercent: 20,
        estimatedDuration: `${hours}-${hours + 2} hours`,
        liabilityCoverage: '$0.60 per pound per article',
        fullValueProtection: Math.round(estimatedPrice * 0.08),
        insuranceIncluded: false,
        isAvailable: Math.random() > 0.1, // 90% availability
        availabilityMessage: null,
        bookingUrl,
        expiresAt,
      });
    }

    return quotes;
  }

  /**
   * Build affiliate booking URL with tracking parameters
   */
  private buildBookingUrl(
    provider: MoverProvider,
    params: {
      moveDate: Date;
      fromZip: string;
      toZip: string;
      serviceLevel: string;
      companyId: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add common parameters
    url.searchParams.set('date', params.moveDate.toISOString().split('T')[0]);
    url.searchParams.set('from', params.fromZip);
    url.searchParams.set('to', params.toZip);
    url.searchParams.set('service', params.serviceLevel);
    url.searchParams.set('company', params.companyId);

    // Add affiliate tracking
    const affiliateId =
      process.env[`${provider.toUpperCase()}_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'fullservice-movers');

    return url.toString();
  }

  /**
   * Extract zip code from address string
   */
  private extractZipCode(address: string): string {
    const zipMatch = address.match(/\b(\d{5})(?:-\d{4})?\b/);
    return zipMatch ? zipMatch[1] : '';
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a moving project
   */
  async getQuotes(projectId: string): Promise<FullserviceMoverQuote[]> {
    return this.db.query.fullserviceMoverQuotes.findMany({
      where: eq(fullserviceMoverQuotes.projectId, projectId),
      orderBy: [desc(fullserviceMoverQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string): Promise<FullserviceMoverQuote | null> {
    const result = await this.db.query.fullserviceMoverQuotes.findFirst({
      where: eq(fullserviceMoverQuotes.id, quoteId),
    });
    return result || null;
  }

  /**
   * Get quote comparison with manifest
   */
  async getQuoteComparison(
    userId: string,
    projectId: string
  ): Promise<MoverQuoteComparison | null> {
    const quotes = await this.getQuotes(projectId);
    const manifest = await this.generateInventoryManifest(userId, projectId);

    // Determine move type from first quote or default
    const moveType = quotes[0]?.moveType || 'local';

    const availableQuotes = quotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.estimatedPrice) < parseFloat(min.estimatedPrice) ? q : min
          )
        : null;

    const quotesWithRatings = availableQuotes.filter(
      (q) => q.companyRating !== null && parseFloat(q.companyRating) > 0
    );
    const bestRatedQuote =
      quotesWithRatings.length > 0
        ? quotesWithRatings.reduce((best, q) =>
            parseFloat(q.companyRating!) > parseFloat(best.companyRating!) ? q : best
          )
        : null;

    return {
      manifest,
      quotes,
      cheapestQuote,
      bestRatedQuote,
      projectId,
      hasQuotes: quotes.length > 0,
      moveType,
      fetchedAt: quotes[0]?.createdAt || new Date(),
    };
  }

  // ============================================
  // Quote Actions
  // ============================================

  /**
   * Mark a quote as selected by the user
   */
  async selectQuote(quoteId: string): Promise<FullserviceMoverQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Unselect any previously selected quote for this project
    await this.db
      .update(fullserviceMoverQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(fullserviceMoverQuotes.projectId, quote.projectId));

    // Select the new quote
    const [updated] = await this.db
      .update(fullserviceMoverQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(eq(fullserviceMoverQuotes.id, quoteId))
      .returning();

    return updated || null;
  }

  /**
   * Track when a user clicks a booking link
   */
  async trackBookingClick(
    quoteId: string,
    userId: string,
    context?: {
      deviceType?: 'mobile' | 'tablet' | 'desktop';
      userAgent?: string;
    }
  ): Promise<{ quote: FullserviceMoverQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(fullserviceMoverQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(fullserviceMoverQuotes.id, quoteId))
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
          type: 'moving',
          status: 'active',
        });
      }

      await this.integrationService.trackClick({
        partnerId: partner.id,
        targetUrl: quote.bookingUrl || '',
        context: {
          userId,
          sourceType: 'fullservice_mover_quote',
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
   * Record a booking conversion
   */
  async recordBookingConversion(
    quoteId: string,
    _bookingDetails?: {
      externalBookingId?: string;
      finalPrice?: number;
    }
  ): Promise<FullserviceMoverQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(fullserviceMoverQuotes)
      .set({
        bookedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fullserviceMoverQuotes.id, quoteId))
      .returning();

    return updated || null;
  }

  /**
   * Request follow-up from a mover
   */
  async requestFollowUp(
    quoteId: string,
    contactInfo?: {
      phone?: string;
      email?: string;
      preferredTime?: string;
    }
  ): Promise<FullserviceMoverQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(fullserviceMoverQuotes)
      .set({
        followUpRequestedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fullserviceMoverQuotes.id, quoteId))
      .returning();

    // In production, this would trigger an API call to the provider
    // to request the mover contact the customer
    logger.warning('Follow-up requested for quote', {
      metadata: { quoteId, companyName: quote.companyName, contactInfo },
    });

    return updated || null;
  }

  /**
   * Mark follow-up as completed
   */
  async completeFollowUp(quoteId: string): Promise<FullserviceMoverQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(fullserviceMoverQuotes)
      .set({
        followUpCompletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(fullserviceMoverQuotes.id, quoteId))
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
      .delete(fullserviceMoverQuotes)
      .where(eq(fullserviceMoverQuotes.projectId, projectId));
  }

  /**
   * Get provider info for display
   */
  getProviderInfo(provider: MoverProvider): (typeof MOVER_PROVIDER_INFO)[MoverProvider] {
    return MOVER_PROVIDER_INFO[provider];
  }

  /**
   * Get all provider infos
   */
  getAllProviderInfos(): typeof MOVER_PROVIDER_INFO {
    return MOVER_PROVIDER_INFO;
  }

  /**
   * Get service level info
   */
  getServiceLevelInfo(level: string): (typeof SERVICE_LEVELS)[string] | undefined {
    return SERVICE_LEVELS[level];
  }

  /**
   * Get all service level infos
   */
  getAllServiceLevels(): typeof SERVICE_LEVELS {
    return SERVICE_LEVELS;
  }
}
