import { Database } from '@/db/client';
import {
  truckRentalQuotes,
  TruckRentalQuote,
  TruckSize,
  RentalProvider,
  TRUCK_SIZE_RECOMMENDATIONS,
  containers,
  movingProjects,
} from '@/db/schema';
import { eq, and, desc, count } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'TruckRentalQuoteService' });

/**
 * TruckRentalQuoteService
 * MOV-INT-001: Truck rental integration - U-Haul, Penske, Budget quotes
 *
 * Provides:
 * - Truck size recommendations based on container count
 * - Quote fetching from rental providers (with mock data for development)
 * - Affiliate deep link generation for booking
 * - Click and conversion tracking
 */

// Quote request parameters
export interface QuoteRequestParams {
  projectId: string;
  userId: string;
  pickupDate: Date;
  dropoffDate: Date;
  pickupZip?: string;
  dropoffZip?: string;
  truckSize?: TruckSize;
}

// Provider quote response
export interface ProviderQuote {
  provider: RentalProvider;
  providerQuoteId: string;
  truckSize: TruckSize;
  truckDescription: string;
  basePrice: number;
  mileageRate: number | null;
  estimatedMiles: number | null;
  insurancePrice: number | null;
  totalPrice: number;
  pickupLocationName: string;
  pickupAddress: string;
  dropoffLocationName: string;
  dropoffAddress: string;
  isAvailable: boolean;
  availabilityMessage: string | null;
  bookingUrl: string;
  expiresAt: Date;
}

// Truck size recommendation result
export interface TruckSizeRecommendation {
  recommendedSize: TruckSize;
  containerCount: number;
  description: string;
  rooms: string;
  confidence: 'low' | 'medium' | 'high';
}

// Quote comparison result
export interface QuoteComparison {
  recommendation: TruckSizeRecommendation;
  quotes: TruckRentalQuote[];
  cheapestQuote: TruckRentalQuote | null;
  projectId: string;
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
  RentalProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  uhaul: {
    name: 'U-Haul',
    baseUrl: 'https://www.uhaul.com/Truck-Rentals',
    affiliateParam: 'affiliate_id',
  },
  penske: {
    name: 'Penske',
    baseUrl: 'https://www.pensketruckrental.com/truck-rental',
    affiliateParam: 'ref',
  },
  budget: {
    name: 'Budget Truck',
    baseUrl: 'https://www.budgettruck.com/reserve',
    affiliateParam: 'partner',
  },
};

export class TruckRentalQuoteService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Truck Size Recommendation
  // ============================================

  /**
   * Calculate recommended truck size based on container count at the source location
   */
  async getRecommendedTruckSize(
    userId: string,
    projectId: string
  ): Promise<TruckSizeRecommendation> {
    // Get the project to find source location
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      throw new Error('Moving project not found');
    }

    // Count containers at the source location (boxes, bins, etc.)
    let containerCount = 0;
    if (project.fromLocationId) {
      const [result] = await this.db
        .select({ count: count() })
        .from(containers)
        .where(
          and(eq(containers.userId, userId), eq(containers.currentLocationId, project.fromLocationId))
        );
      containerCount = result?.count ?? 0;
    } else {
      // Count all user containers if no source location set
      const [result] = await this.db
        .select({ count: count() })
        .from(containers)
        .where(eq(containers.userId, userId));
      containerCount = result?.count ?? 0;
    }

    return this.calculateTruckSizeFromCount(containerCount);
  }

  /**
   * Calculate truck size recommendation from container count
   */
  calculateTruckSizeFromCount(containerCount: number): TruckSizeRecommendation {
    // Find the appropriate truck size based on container count
    const sizes = Object.entries(TRUCK_SIZE_RECOMMENDATIONS) as [
      TruckSize,
      (typeof TRUCK_SIZE_RECOMMENDATIONS)[TruckSize],
    ][];

    for (const [size, config] of sizes) {
      if (containerCount >= config.minBoxes && containerCount <= config.maxBoxes) {
        return {
          recommendedSize: size,
          containerCount,
          description: config.description,
          rooms: config.rooms,
          confidence: containerCount > 10 ? 'high' : containerCount > 3 ? 'medium' : 'low',
        };
      }
    }

    // Default to largest size if count exceeds all ranges
    return {
      recommendedSize: '26ft',
      containerCount,
      description: TRUCK_SIZE_RECOMMENDATIONS['26ft'].description,
      rooms: TRUCK_SIZE_RECOMMENDATIONS['26ft'].rooms,
      confidence: 'high',
    };
  }

  // ============================================
  // Quote Management
  // ============================================

  /**
   * Fetch quotes from all providers for a moving project
   */
  async fetchQuotes(params: QuoteRequestParams): Promise<QuoteComparison> {
    // Get truck size recommendation if not specified
    let truckSize = params.truckSize;
    let recommendation: TruckSizeRecommendation;

    if (!truckSize) {
      recommendation = await this.getRecommendedTruckSize(params.userId, params.projectId);
      truckSize = recommendation.recommendedSize;
    } else {
      // Get recommendation anyway for the response
      recommendation = await this.getRecommendedTruckSize(params.userId, params.projectId);
    }

    // Get project details for location addresses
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

    // Clear existing quotes for this project (they may be stale)
    await this.db
      .delete(truckRentalQuotes)
      .where(eq(truckRentalQuotes.projectId, params.projectId));

    // Fetch quotes from each provider
    const providers: RentalProvider[] = ['uhaul', 'penske', 'budget'];
    const quotePromises = providers.map((provider) =>
      this.fetchProviderQuote(provider, {
        ...params,
        truckSize: truckSize!,
        fromAddress: project.fromLocation?.address || params.pickupZip || '',
        toAddress: project.toLocation?.address || params.dropoffZip || '',
        fromLocationName: project.fromLocation?.name || 'Pickup Location',
        toLocationName: project.toLocation?.name || 'Dropoff Location',
      })
    );

    const providerQuotes = await Promise.allSettled(quotePromises);

    // Save successful quotes to database
    const savedQuotes: TruckRentalQuote[] = [];
    for (let i = 0; i < providerQuotes.length; i++) {
      const result = providerQuotes[i];
      if (result.status === 'fulfilled' && result.value) {
        const quote = result.value;
        const [saved] = await this.db
          .insert(truckRentalQuotes)
          .values({
            projectId: params.projectId,
            provider: quote.provider,
            providerQuoteId: quote.providerQuoteId,
            truckSize: quote.truckSize,
            truckDescription: quote.truckDescription,
            basePrice: quote.basePrice.toFixed(2),
            mileageRate: quote.mileageRate?.toFixed(2) ?? null,
            estimatedMiles: quote.estimatedMiles,
            insurancePrice: quote.insurancePrice?.toFixed(2) ?? null,
            totalPrice: quote.totalPrice.toFixed(2),
            pickupLocationName: quote.pickupLocationName,
            pickupAddress: quote.pickupAddress,
            dropoffLocationName: quote.dropoffLocationName,
            dropoffAddress: quote.dropoffAddress,
            pickupDate: params.pickupDate,
            dropoffDate: params.dropoffDate,
            isAvailable: quote.isAvailable,
            availabilityMessage: quote.availabilityMessage,
            bookingUrl: quote.bookingUrl,
            expiresAt: quote.expiresAt,
          })
          .returning();
        savedQuotes.push(saved);
      } else if (result.status === 'rejected') {
        logger.warning(`Failed to fetch quote from ${providers[i]}`, {
          metadata: { error: result.reason?.message, projectId: params.projectId },
        });
      }
    }

    // Find cheapest available quote
    const availableQuotes = savedQuotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.totalPrice) < parseFloat(min.totalPrice) ? q : min
          )
        : null;

    return {
      recommendation,
      quotes: savedQuotes,
      cheapestQuote,
      projectId: params.projectId,
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quote from a specific provider
   * In production, this would call the actual provider API
   */
  private async fetchProviderQuote(
    provider: RentalProvider,
    params: QuoteRequestParams & {
      truckSize: TruckSize;
      fromAddress: string;
      toAddress: string;
      fromLocationName: string;
      toLocationName: string;
    }
  ): Promise<ProviderQuote> {
    // Note: config would be used in production for actual API calls
    // const config = PROVIDER_CONFIGS[provider];

    // Use retry logic for external API calls
    return this.integrationService.executeWithRetry(async () => {
      // Generate mock quote data
      // In production, this would call the actual provider API
      const quote = this.generateMockQuote(provider, params);
      return quote;
    }, DEFAULT_RETRY_CONFIG);
  }

  /**
   * Generate mock quote for development/testing
   * In production, replace with actual API calls
   */
  private generateMockQuote(
    provider: RentalProvider,
    params: {
      truckSize: TruckSize;
      pickupDate: Date;
      dropoffDate: Date;
      fromAddress: string;
      toAddress: string;
      fromLocationName: string;
      toLocationName: string;
    }
  ): ProviderQuote {
    const config = PROVIDER_CONFIGS[provider];
    const sizeConfig = TRUCK_SIZE_RECOMMENDATIONS[params.truckSize];

    // Calculate rental days
    const days = Math.max(
      1,
      Math.ceil(
        (params.dropoffDate.getTime() - params.pickupDate.getTime()) / (1000 * 60 * 60 * 24)
      )
    );

    // Base pricing varies by provider and truck size
    const sizePricing: Record<TruckSize, number> = {
      '10ft': 29.95,
      '12ft': 39.95,
      '15ft': 49.95,
      '17ft': 59.95,
      '20ft': 69.95,
      '22ft': 79.95,
      '26ft': 99.95,
    };

    const providerMultipliers: Record<RentalProvider, number> = {
      uhaul: 1.0,
      penske: 1.15,
      budget: 0.95,
    };

    const basePrice = sizePricing[params.truckSize] * days * providerMultipliers[provider];
    const mileageRate = provider === 'penske' ? null : 0.69; // Penske often has unlimited miles
    const estimatedMiles = 150; // Mock estimate
    const insurancePrice = provider === 'uhaul' ? 14.95 * days : 12.95 * days;
    const mileageCost = mileageRate ? mileageRate * estimatedMiles : 0;
    const totalPrice = basePrice + mileageCost + insurancePrice;

    // Build booking URL with affiliate parameters
    const bookingUrl = this.buildBookingUrl(provider, {
      pickupDate: params.pickupDate,
      dropoffDate: params.dropoffDate,
      truckSize: params.truckSize,
      pickupZip: params.fromAddress,
      dropoffZip: params.toAddress,
    });

    // Quote expires in 24 hours
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    return {
      provider,
      providerQuoteId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      truckSize: params.truckSize,
      truckDescription: `${sizeConfig.description} - ${config.name}`,
      basePrice: Math.round(basePrice * 100) / 100,
      mileageRate,
      estimatedMiles,
      insurancePrice: Math.round(insurancePrice * 100) / 100,
      totalPrice: Math.round(totalPrice * 100) / 100,
      pickupLocationName: params.fromLocationName,
      pickupAddress: params.fromAddress || 'Address to be confirmed',
      dropoffLocationName: params.toLocationName,
      dropoffAddress: params.toAddress || 'Address to be confirmed',
      isAvailable: Math.random() > 0.1, // 90% availability for demo
      availabilityMessage: null,
      bookingUrl,
      expiresAt,
    };
  }

  /**
   * Build affiliate booking URL with tracking parameters
   */
  private buildBookingUrl(
    provider: RentalProvider,
    params: {
      pickupDate: Date;
      dropoffDate: Date;
      truckSize: TruckSize;
      pickupZip: string;
      dropoffZip: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add common parameters
    url.searchParams.set('pickup_date', params.pickupDate.toISOString().split('T')[0]);
    url.searchParams.set('dropoff_date', params.dropoffDate.toISOString().split('T')[0]);
    url.searchParams.set('truck_size', params.truckSize);

    if (params.pickupZip) {
      url.searchParams.set('pickup_location', params.pickupZip);
    }
    if (params.dropoffZip) {
      url.searchParams.set('dropoff_location', params.dropoffZip);
    }

    // Add affiliate tracking (in production, use actual affiliate IDs from environment)
    const affiliateId = process.env[`${provider.toUpperCase()}_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'truck-rental');

    return url.toString();
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a moving project
   */
  async getQuotes(projectId: string): Promise<TruckRentalQuote[]> {
    return this.db.query.truckRentalQuotes.findMany({
      where: eq(truckRentalQuotes.projectId, projectId),
      orderBy: [desc(truckRentalQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string): Promise<TruckRentalQuote | null> {
    const result = await this.db.query.truckRentalQuotes.findFirst({
      where: eq(truckRentalQuotes.id, quoteId),
    });
    return result || null;
  }

  /**
   * Get quote comparison with recommendation
   */
  async getQuoteComparison(userId: string, projectId: string): Promise<QuoteComparison | null> {
    const quotes = await this.getQuotes(projectId);
    if (quotes.length === 0) {
      return null;
    }

    const recommendation = await this.getRecommendedTruckSize(userId, projectId);

    const availableQuotes = quotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.totalPrice) < parseFloat(min.totalPrice) ? q : min
          )
        : null;

    return {
      recommendation,
      quotes,
      cheapestQuote,
      projectId,
      fetchedAt: quotes[0]?.createdAt || new Date(),
    };
  }

  // ============================================
  // Quote Actions
  // ============================================

  /**
   * Mark a quote as selected by the user
   */
  async selectQuote(quoteId: string): Promise<TruckRentalQuote | null> {
    // First, unselect any previously selected quote for this project
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    await this.db
      .update(truckRentalQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(truckRentalQuotes.projectId, quote.projectId));

    // Select the new quote
    const [updated] = await this.db
      .update(truckRentalQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(eq(truckRentalQuotes.id, quoteId))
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
  ): Promise<{ quote: TruckRentalQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(truckRentalQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(truckRentalQuotes.id, quoteId))
      .returning();

    if (!updated) return null;

    // Track click in integration service for analytics
    const trackingId = crypto.randomUUID();
    try {
      // Get or create partner for this provider
      let partner = await this.integrationService.getPartnerBySlug(quote.provider);
      if (!partner) {
        // Create partner entry if it doesn't exist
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
          sourceType: 'truck_rental_quote',
          sourceId: quoteId,
          placement: 'move_dashboard',
          deviceType: context?.deviceType,
          userAgent: context?.userAgent,
        },
        affiliateParams: quote.affiliateParams || undefined,
      });
    } catch (err) {
      // Don't fail the click tracking if integration service fails
      logger.warning('Failed to track click in integration service', {
        metadata: { quoteId, error: err instanceof Error ? err.message : String(err) },
      });
    }

    return { quote: updated, trackingId };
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
    await this.db.delete(truckRentalQuotes).where(eq(truckRentalQuotes.projectId, projectId));
  }
}
