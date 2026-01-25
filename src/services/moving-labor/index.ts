import { Database } from '@/db/client';
import {
  laborQuotes,
  LaborQuote,
  LaborProvider,
  LABOR_ESTIMATION_CONSTANTS,
  LABOR_PROVIDER_INFO,
  items,
  movingProjects,
  containers,
} from '@/db/schema';
import { eq, and, desc, count } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'MovingLaborService' });

/**
 * MovingLaborService
 * MOV-INT-002: Moving labor integration - HireAHelper, Dolly, TaskRabbit
 *
 * Provides:
 * - Labor hours estimation based on inventory size and weight
 * - Quote fetching from labor providers (with mock data for development)
 * - Affiliate deep link generation for booking
 * - Click and conversion tracking
 */

// Labor estimation request
export interface LaborEstimationParams {
  userId: string;
  projectId: string;
  fromLocationId?: string;
}

// Labor estimation result
export interface LaborEstimation {
  itemCount: number;
  containerCount: number;
  estimatedWeight: number; // in lbs
  laborHoursEstimated: number;
  laborersNeeded: number;
  confidence: 'low' | 'medium' | 'high';
  breakdown: {
    itemsPerHourPerLaborer: number;
    weightPerHourPerLaborer: number;
    hoursBasedOnItems: number;
    hoursBasedOnWeight: number;
  };
}

// Quote request parameters
export interface LaborQuoteRequestParams {
  projectId: string;
  userId: string;
  moveDate: Date;
  zipCode?: string;
  serviceType?: 'loading' | 'unloading' | 'full_move' | 'packing';
}

// Provider quote response
export interface ProviderLaborQuote {
  provider: LaborProvider;
  providerQuoteId: string;
  laborHoursEstimated: number;
  laborersNeeded: number;
  laborerDescription: string;
  hourlyRate: number;
  minimumHours: number;
  travelFee: number;
  totalPrice: number;
  serviceType: string;
  serviceDescription: string;
  isAvailable: boolean;
  availabilityMessage: string | null;
  bookingUrl: string;
  expiresAt: Date;
}

// Quote comparison result
export interface LaborQuoteComparison {
  estimation: LaborEstimation;
  quotes: LaborQuote[];
  cheapestQuote: LaborQuote | null;
  projectId: string;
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
  LaborProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  hireahelper: {
    name: 'HireAHelper',
    baseUrl: 'https://www.hireahelper.com/moving-labor',
    affiliateParam: 'affiliate',
  },
  dolly: {
    name: 'Dolly',
    baseUrl: 'https://www.dolly.com/book',
    affiliateParam: 'ref',
  },
  taskrabbit: {
    name: 'TaskRabbit',
    baseUrl: 'https://www.taskrabbit.com/services/moving-help',
    affiliateParam: 'partner',
  },
};

export class MovingLaborService {
  private integrationService: IntegrationService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
  }

  // ============================================
  // Labor Estimation
  // ============================================

  /**
   * Estimate labor hours based on inventory size and weight
   */
  async estimateLaborHours(params: LaborEstimationParams): Promise<LaborEstimation> {
    // Get the project to find source location
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, params.projectId), eq(movingProjects.userId, params.userId)),
    });

    if (!project) {
      throw new Error('Moving project not found');
    }

    const locationId = params.fromLocationId || project.fromLocationId;

    // Get item count and weight from items at the source location
    let itemCount = 0;
    let estimatedWeight = 0;
    let containerCount = 0;

    if (locationId) {
      // Count items at source location
      const [itemResult] = await this.db
        .select({ count: count() })
        .from(items)
        .where(and(eq(items.userId, params.userId), eq(items.currentLocationId, locationId)));
      itemCount = itemResult?.count ?? 0;

      // Sum weights from items with weight data
      const weightResult = await this.db
        .select({
          weight: items.weight,
        })
        .from(items)
        .where(and(eq(items.userId, params.userId), eq(items.currentLocationId, locationId)));

      for (const row of weightResult) {
        const weight = row.weight as { value?: number; unit?: string } | null;
        if (weight?.value) {
          // Convert to lbs if needed
          let weightLbs = weight.value;
          if (weight.unit === 'kg') {
            weightLbs = weight.value * 2.205;
          }
          estimatedWeight += weightLbs;
        }
      }

      // Count containers at source location
      const [containerResult] = await this.db
        .select({ count: count() })
        .from(containers)
        .where(and(eq(containers.userId, params.userId), eq(containers.currentLocationId, locationId)));
      containerCount = containerResult?.count ?? 0;
    } else {
      // Count all user's items if no source location set
      const [itemResult] = await this.db
        .select({ count: count() })
        .from(items)
        .where(eq(items.userId, params.userId));
      itemCount = itemResult?.count ?? 0;

      // Sum all weights
      const weightResult = await this.db
        .select({
          weight: items.weight,
        })
        .from(items)
        .where(eq(items.userId, params.userId));

      for (const row of weightResult) {
        const weight = row.weight as { value?: number; unit?: string } | null;
        if (weight?.value) {
          let weightLbs = weight.value;
          if (weight.unit === 'kg') {
            weightLbs = weight.value * 2.205;
          }
          estimatedWeight += weightLbs;
        }
      }

      // Count all containers
      const [containerResult] = await this.db
        .select({ count: count() })
        .from(containers)
        .where(eq(containers.userId, params.userId));
      containerCount = containerResult?.count ?? 0;
    }

    // If no weight data, estimate based on item count
    // Average item weight assumption: 10 lbs per item
    if (estimatedWeight === 0 && itemCount > 0) {
      estimatedWeight = itemCount * 10;
    }

    return this.calculateLaborEstimation(itemCount, containerCount, estimatedWeight);
  }

  /**
   * Calculate labor estimation from item count, container count, and weight
   */
  calculateLaborEstimation(
    itemCount: number,
    containerCount: number,
    estimatedWeight: number
  ): LaborEstimation {
    const constants = LABOR_ESTIMATION_CONSTANTS;

    // Determine number of laborers needed based on thresholds
    let laborersNeeded: number = constants.MIN_LABORERS;
    for (const threshold of constants.LABORER_THRESHOLDS) {
      if (itemCount <= threshold.maxItems && estimatedWeight <= threshold.maxWeight) {
        laborersNeeded = threshold.laborers;
        break;
      }
    }

    // Calculate hours based on items and weight
    const hoursBasedOnItems = itemCount / (constants.ITEMS_PER_HOUR_PER_LABORER * laborersNeeded);
    const hoursBasedOnWeight = estimatedWeight / (constants.LBS_PER_HOUR_PER_LABORER * laborersNeeded);

    // Use the higher estimate (whichever is the limiting factor)
    let laborHoursEstimated = Math.max(hoursBasedOnItems, hoursBasedOnWeight);

    // Apply minimum hours
    laborHoursEstimated = Math.max(laborHoursEstimated, constants.MIN_HOURS);

    // Round to nearest 0.5 hour
    laborHoursEstimated = Math.ceil(laborHoursEstimated * 2) / 2;

    // Determine confidence based on data quality
    let confidence: 'low' | 'medium' | 'high' = 'low';
    if (itemCount > 50 && estimatedWeight > 500) {
      confidence = 'high';
    } else if (itemCount > 10 || estimatedWeight > 100) {
      confidence = 'medium';
    }

    return {
      itemCount,
      containerCount,
      estimatedWeight: Math.round(estimatedWeight),
      laborHoursEstimated,
      laborersNeeded,
      confidence,
      breakdown: {
        itemsPerHourPerLaborer: constants.ITEMS_PER_HOUR_PER_LABORER,
        weightPerHourPerLaborer: constants.LBS_PER_HOUR_PER_LABORER,
        hoursBasedOnItems: Math.round(hoursBasedOnItems * 10) / 10,
        hoursBasedOnWeight: Math.round(hoursBasedOnWeight * 10) / 10,
      },
    };
  }

  // ============================================
  // Quote Management
  // ============================================

  /**
   * Fetch quotes from all providers for a moving project
   */
  async fetchQuotes(params: LaborQuoteRequestParams): Promise<LaborQuoteComparison> {
    // Get labor estimation
    const estimation = await this.estimateLaborHours({
      userId: params.userId,
      projectId: params.projectId,
    });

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

    // Clear existing quotes for this project (they may be stale)
    await this.db.delete(laborQuotes).where(eq(laborQuotes.projectId, params.projectId));

    // Fetch quotes from each provider with retry logic
    const providers: LaborProvider[] = ['hireahelper', 'dolly', 'taskrabbit'];
    const quotePromises = providers.map((provider) =>
      this.fetchProviderQuote(provider, {
        ...params,
        estimation,
        zipCode: params.zipCode || project.fromLocation?.address?.slice(-5) || '',
      })
    );

    const providerQuotes = await Promise.allSettled(quotePromises);

    // Save successful quotes to database
    const savedQuotes: LaborQuote[] = [];
    for (let i = 0; i < providerQuotes.length; i++) {
      const result = providerQuotes[i];
      if (result.status === 'fulfilled' && result.value) {
        const quote = result.value;
        try {
          const [saved] = await this.db
            .insert(laborQuotes)
            .values({
              projectId: params.projectId,
              provider: quote.provider,
              providerQuoteId: quote.providerQuoteId,
              laborHoursEstimated: quote.laborHoursEstimated.toFixed(1),
              laborersNeeded: quote.laborersNeeded,
              laborerDescription: quote.laborerDescription,
              hourlyRate: quote.hourlyRate.toFixed(2),
              minimumHours: quote.minimumHours.toFixed(1),
              travelFee: quote.travelFee.toFixed(2),
              totalPrice: quote.totalPrice.toFixed(2),
              itemCount: estimation.itemCount,
              estimatedWeight: estimation.estimatedWeight.toFixed(2),
              containerCount: estimation.containerCount,
              serviceType: quote.serviceType,
              serviceDescription: quote.serviceDescription,
              zipCode: params.zipCode,
              moveDate: params.moveDate,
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
      estimation,
      quotes: savedQuotes,
      cheapestQuote,
      projectId: params.projectId,
      hasQuotes: savedQuotes.length > 0,
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quote from a specific provider using retry logic
   */
  private async fetchProviderQuote(
    provider: LaborProvider,
    params: LaborQuoteRequestParams & {
      estimation: LaborEstimation;
      zipCode: string;
    }
  ): Promise<ProviderLaborQuote> {
    // Check rate limit before making API call
    const partnerSlug = provider;
    const partner = await this.integrationService.getPartnerBySlug(partnerSlug);
    if (partner) {
      const allowed = await this.integrationService.checkRateLimit(partner.id);
      if (!allowed) {
        throw new Error(`Rate limit exceeded for ${provider}`);
      }
    }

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
    provider: LaborProvider,
    params: {
      moveDate: Date;
      estimation: LaborEstimation;
      zipCode: string;
      serviceType?: string;
    }
  ): ProviderLaborQuote {
    const _config = PROVIDER_CONFIGS[provider];
    const providerInfo = LABOR_PROVIDER_INFO[provider];
    const rates = LABOR_ESTIMATION_CONSTANTS.PROVIDER_RATES[provider];

    const { laborHoursEstimated, laborersNeeded } = params.estimation;
    const serviceType = params.serviceType || 'full_move';

    // Calculate pricing
    const hourlyRate = rates.baseHourlyRate;
    const minimumHours = LABOR_ESTIMATION_CONSTANTS.MIN_HOURS;
    const billableHours = Math.max(laborHoursEstimated, minimumHours);
    const travelFee = rates.travelFee;
    const laborCost = hourlyRate * laborersNeeded * billableHours;
    const totalPrice = laborCost + travelFee;

    // Build booking URL with affiliate parameters
    const bookingUrl = this.buildBookingUrl(provider, {
      moveDate: params.moveDate,
      zipCode: params.zipCode,
      hours: billableHours,
      helpers: laborersNeeded,
      serviceType,
    });

    // Quote expires in 24 hours
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    return {
      provider,
      providerQuoteId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      laborHoursEstimated: billableHours,
      laborersNeeded,
      laborerDescription: `${laborersNeeded} professional mover${laborersNeeded > 1 ? 's' : ''}`,
      hourlyRate,
      minimumHours,
      travelFee,
      totalPrice: Math.round(totalPrice * 100) / 100,
      serviceType,
      serviceDescription: providerInfo.description,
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
    provider: LaborProvider,
    params: {
      moveDate: Date;
      zipCode: string;
      hours: number;
      helpers: number;
      serviceType: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add common parameters
    url.searchParams.set('date', params.moveDate.toISOString().split('T')[0]);
    url.searchParams.set('zip', params.zipCode);
    url.searchParams.set('hours', params.hours.toString());
    url.searchParams.set('helpers', params.helpers.toString());
    url.searchParams.set('service', params.serviceType);

    // Add affiliate tracking (in production, use actual affiliate IDs from environment)
    const affiliateId = process.env[`${provider.toUpperCase()}_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'moving-labor');

    return url.toString();
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a moving project
   */
  async getQuotes(projectId: string): Promise<LaborQuote[]> {
    return this.db.query.laborQuotes.findMany({
      where: eq(laborQuotes.projectId, projectId),
      orderBy: [desc(laborQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string): Promise<LaborQuote | null> {
    const result = await this.db.query.laborQuotes.findFirst({
      where: eq(laborQuotes.id, quoteId),
    });
    return result || null;
  }

  /**
   * Get quote comparison with estimation
   */
  async getQuoteComparison(userId: string, projectId: string): Promise<LaborQuoteComparison | null> {
    const quotes = await this.getQuotes(projectId);
    const estimation = await this.estimateLaborHours({ userId, projectId });

    const availableQuotes = quotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.totalPrice) < parseFloat(min.totalPrice) ? q : min
          )
        : null;

    return {
      estimation,
      quotes,
      cheapestQuote,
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
  async selectQuote(quoteId: string): Promise<LaborQuote | null> {
    // First, unselect any previously selected quote for this project
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    await this.db
      .update(laborQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(laborQuotes.projectId, quote.projectId));

    // Select the new quote
    const [updated] = await this.db
      .update(laborQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(eq(laborQuotes.id, quoteId))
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
  ): Promise<{ quote: LaborQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(laborQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(laborQuotes.id, quoteId))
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
          sourceType: 'labor_quote',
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
   * Record a booking conversion
   */
  async recordBookingConversion(
    quoteId: string,
    _bookingDetails?: {
      externalBookingId?: string;
      finalPrice?: number;
    }
  ): Promise<LaborQuote | null> {
    const quote = await this.getQuote(quoteId);
    if (!quote) return null;

    const [updated] = await this.db
      .update(laborQuotes)
      .set({
        bookedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(laborQuotes.id, quoteId))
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
    await this.db.delete(laborQuotes).where(eq(laborQuotes.projectId, projectId));
  }

  /**
   * Get provider info for display
   */
  getProviderInfo(provider: LaborProvider): (typeof LABOR_PROVIDER_INFO)[LaborProvider] {
    return LABOR_PROVIDER_INFO[provider];
  }

  /**
   * Get all provider infos
   */
  getAllProviderInfos(): typeof LABOR_PROVIDER_INFO {
    return LABOR_PROVIDER_INFO;
  }
}
