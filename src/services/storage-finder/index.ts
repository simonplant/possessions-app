import { Database } from '@/db/client';
import {
  storageFinderQuotes,
  StorageFinderQuote,
  StorageUnitSize,
  StorageProvider,
  StorageUnitFeatures,
  STORAGE_SIZE_RECOMMENDATIONS,
  containers,
  items,
} from '@/db/schema';
import { eq, and, desc, count, isNull } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { DeepLinkService } from '@/services/deep-link';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'StorageFinderService' });

/**
 * StorageFinderService
 * STOR-INT-001: Self-storage finder - Find and reserve units
 *
 * Provides:
 * - Unit size recommendations based on container/item count
 * - Storage facility search by location
 * - Price and feature comparison
 * - Affiliate deep link generation for reservations
 * - Conversion tracking for reservations
 */

// Search parameters for storage facilities
export interface StorageSearchParams {
  userId: string;
  zipCode: string;
  radius?: number; // miles, default 25
  unitSize?: StorageUnitSize;
  features?: Partial<StorageUnitFeatures>;
  maxPrice?: number;
  moveInDate?: Date;
}

// Facility search result
export interface StorageFacility {
  provider: StorageProvider;
  facilityId: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  phone: string;
  rating: number;
  reviewCount: number;
  distanceMiles: number;
  units: StorageUnit[];
}

// Individual storage unit listing
export interface StorageUnit {
  unitSize: StorageUnitSize;
  squareFeet: number;
  description: string;
  floor?: number;
  features: StorageUnitFeatures;
  monthlyPrice: number;
  firstMonthPrice?: number;
  adminFee?: number;
  securityDeposit?: number;
  moveInCost: number;
  promotionText?: string;
  promotionEndDate?: Date;
  isAvailable: boolean;
  availableDate?: Date;
  reservationUrl: string;
}

// Size recommendation result
export interface StorageSizeRecommendation {
  recommendedSize: StorageUnitSize;
  containerCount: number;
  itemCount: number;
  squareFeet: number;
  description: string;
  typicalUse: string;
  confidence: 'low' | 'medium' | 'high';
  alternativeSizes: {
    size: StorageUnitSize;
    reason: string;
  }[];
}

// Search results with recommendation
export interface StorageSearchResults {
  recommendation: StorageSizeRecommendation;
  facilities: StorageFacility[];
  cheapestQuote: StorageFinderQuote | null;
  searchParams: {
    zipCode: string;
    radius: number;
    unitSize: StorageUnitSize;
  };
  fetchedAt: Date;
}

// Default retry configuration for external API calls
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

// Provider-specific configurations
const PROVIDER_CONFIGS: Record<
  StorageProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
    logoUrl?: string;
  }
> = {
  sparefoot: {
    name: 'SpareFoot',
    baseUrl: 'https://www.sparefoot.com',
    affiliateParam: 'aid',
  },
  public_storage: {
    name: 'Public Storage',
    baseUrl: 'https://www.publicstorage.com',
    affiliateParam: 'ref',
  },
  extra_space: {
    name: 'Extra Space Storage',
    baseUrl: 'https://www.extraspace.com',
    affiliateParam: 'partner',
  },
  cubesmart: {
    name: 'CubeSmart',
    baseUrl: 'https://www.cubesmart.com',
    affiliateParam: 'aff',
  },
  life_storage: {
    name: 'Life Storage',
    baseUrl: 'https://www.lifestorage.com',
    affiliateParam: 'ref',
  },
  other: {
    name: 'Other',
    baseUrl: '',
    affiliateParam: 'ref',
  },
};

export class StorageFinderService {
  private integrationService: IntegrationService;
  private deepLinkService: DeepLinkService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
    this.deepLinkService = new DeepLinkService(db);
  }

  // ============================================
  // Storage Size Recommendation
  // ============================================

  /**
   * Calculate recommended storage unit size based on user's inventory
   */
  async getStorageSizeRecommendation(userId: string): Promise<StorageSizeRecommendation> {
    // Count all containers for the user
    const [containerResult] = await this.db
      .select({ count: count() })
      .from(containers)
      .where(eq(containers.userId, userId));
    const containerCount = containerResult?.count ?? 0;

    // Count items not in containers (loose items need space too)
    const [looseItemResult] = await this.db
      .select({ count: count() })
      .from(items)
      .where(and(eq(items.userId, userId), isNull(items.currentContainerId)));
    const looseItemCount = looseItemResult?.count ?? 0;

    // Estimate: loose items roughly equal to 0.5 containers
    const effectiveContainerCount = containerCount + Math.ceil(looseItemCount / 10);

    return this.calculateStorageSizeFromCount(effectiveContainerCount, containerCount, looseItemCount);
  }

  /**
   * Calculate recommended storage unit size based on container count at a specific location
   */
  async getStorageSizeForLocation(
    userId: string,
    locationId: string
  ): Promise<StorageSizeRecommendation> {
    // Count containers at the specific location
    const [containerResult] = await this.db
      .select({ count: count() })
      .from(containers)
      .where(and(eq(containers.userId, userId), eq(containers.currentLocationId, locationId)));
    const containerCount = containerResult?.count ?? 0;

    // Count items at the location not in containers
    const [looseItemResult] = await this.db
      .select({ count: count() })
      .from(items)
      .where(
        and(
          eq(items.userId, userId),
          eq(items.currentLocationId, locationId),
          isNull(items.currentContainerId)
        )
      );
    const looseItemCount = looseItemResult?.count ?? 0;

    const effectiveContainerCount = containerCount + Math.ceil(looseItemCount / 10);

    return this.calculateStorageSizeFromCount(effectiveContainerCount, containerCount, looseItemCount);
  }

  /**
   * Calculate storage size recommendation from container count
   */
  private calculateStorageSizeFromCount(
    effectiveCount: number,
    actualContainerCount: number,
    looseItemCount: number
  ): StorageSizeRecommendation {
    const sizes = Object.entries(STORAGE_SIZE_RECOMMENDATIONS) as [
      StorageUnitSize,
      (typeof STORAGE_SIZE_RECOMMENDATIONS)[StorageUnitSize],
    ][];

    // Find the appropriate size based on container count
    let recommendedSize: StorageUnitSize = '5x5';
    let config = STORAGE_SIZE_RECOMMENDATIONS['5x5'];

    for (const [size, sizeConfig] of sizes) {
      if (effectiveCount >= sizeConfig.minContainers && effectiveCount <= sizeConfig.maxContainers) {
        recommendedSize = size;
        config = sizeConfig;
        break;
      }
    }

    // If count exceeds all ranges, use largest size
    if (effectiveCount > STORAGE_SIZE_RECOMMENDATIONS['10x30'].maxContainers) {
      recommendedSize = '10x30';
      config = STORAGE_SIZE_RECOMMENDATIONS['10x30'];
    }

    // Determine confidence based on data quality
    let confidence: 'low' | 'medium' | 'high' = 'low';
    if (actualContainerCount > 20) {
      confidence = 'high';
    } else if (actualContainerCount > 5) {
      confidence = 'medium';
    }

    // Generate alternative size suggestions
    const alternatives: { size: StorageUnitSize; reason: string }[] = [];

    // Suggest one size smaller if budget-conscious
    const currentIndex = sizes.findIndex(([s]) => s === recommendedSize);
    if (currentIndex > 0) {
      const [smallerSize, smallerConfig] = sizes[currentIndex - 1];
      alternatives.push({
        size: smallerSize,
        reason: `Save money with ${smallerConfig.squareFeet} sq ft - may need to stack items`,
      });
    }

    // Suggest one size larger for extra room
    if (currentIndex < sizes.length - 1) {
      const [largerSize, largerConfig] = sizes[currentIndex + 1];
      alternatives.push({
        size: largerSize,
        reason: `Extra space (${largerConfig.squareFeet} sq ft) for easier access and future items`,
      });
    }

    return {
      recommendedSize,
      containerCount: actualContainerCount,
      itemCount: looseItemCount,
      squareFeet: config.squareFeet,
      description: config.description,
      typicalUse: config.typicalUse,
      confidence,
      alternativeSizes: alternatives,
    };
  }

  // ============================================
  // Storage Facility Search
  // ============================================

  /**
   * Search for storage facilities near a location
   */
  async searchFacilities(params: StorageSearchParams): Promise<StorageSearchResults> {
    // Get size recommendation if not specified
    let unitSize = params.unitSize;
    let recommendation: StorageSizeRecommendation;

    if (!unitSize) {
      recommendation = await this.getStorageSizeRecommendation(params.userId);
      unitSize = recommendation.recommendedSize;
    } else {
      recommendation = await this.getStorageSizeRecommendation(params.userId);
    }

    const radius = params.radius ?? 25;

    // Clear existing quotes for this user/search
    await this.db
      .delete(storageFinderQuotes)
      .where(
        and(
          eq(storageFinderQuotes.userId, params.userId),
          eq(storageFinderQuotes.searchZipCode, params.zipCode)
        )
      );

    // Fetch from providers
    const providers: StorageProvider[] = [
      'sparefoot',
      'public_storage',
      'extra_space',
      'cubesmart',
      'life_storage',
    ];

    const facilityPromises = providers.map((provider) =>
      this.fetchProviderFacilities(provider, {
        ...params,
        unitSize: unitSize!,
        radius,
      })
    );

    const providerResults = await Promise.allSettled(facilityPromises);

    // Collect successful results
    const facilities: StorageFacility[] = [];
    const savedQuotes: StorageFinderQuote[] = [];

    for (let i = 0; i < providerResults.length; i++) {
      const result = providerResults[i];
      if (result.status === 'fulfilled' && result.value.length > 0) {
        facilities.push(...result.value);

        // Save quotes to database
        for (const facility of result.value) {
          for (const unit of facility.units) {
            try {
              const [saved] = await this.db
                .insert(storageFinderQuotes)
                .values({
                  userId: params.userId,
                  provider: facility.provider,
                  providerFacilityId: facility.facilityId,
                  facilityName: facility.name,
                  facilityAddress: facility.address,
                  facilityCity: facility.city,
                  facilityState: facility.state,
                  facilityZipCode: facility.zipCode,
                  facilityPhone: facility.phone,
                  facilityRating: facility.rating,
                  facilityReviewCount: facility.reviewCount,
                  distanceMiles: facility.distanceMiles,
                  unitSize: unit.unitSize,
                  unitSquareFeet: unit.squareFeet,
                  unitDescription: unit.description,
                  unitFloor: unit.floor,
                  features: unit.features,
                  monthlyPrice: unit.monthlyPrice.toFixed(2),
                  firstMonthPrice: unit.firstMonthPrice?.toFixed(2),
                  adminFee: unit.adminFee?.toFixed(2),
                  securityDeposit: unit.securityDeposit?.toFixed(2),
                  moveInCost: unit.moveInCost.toFixed(2),
                  promotionText: unit.promotionText,
                  promotionEndDate: unit.promotionEndDate,
                  isAvailable: unit.isAvailable,
                  availableDate: unit.availableDate,
                  containerCount: recommendation.containerCount,
                  recommendedReason: `Recommended for ${recommendation.containerCount} containers`,
                  reservationUrl: unit.reservationUrl,
                  searchZipCode: params.zipCode,
                  searchRadius: radius,
                  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
                })
                .returning();
              savedQuotes.push(saved);
            } catch (err) {
              logger.warning('Failed to save storage quote', {
                metadata: { facilityId: facility.facilityId, error: err instanceof Error ? err.message : String(err) },
              });
            }
          }
        }
      } else if (result.status === 'rejected') {
        logger.warning(`Failed to fetch from ${providers[i]}`, {
          metadata: { error: result.reason?.message, zipCode: params.zipCode },
        });
      }
    }

    // Sort facilities by distance
    facilities.sort((a, b) => a.distanceMiles - b.distanceMiles);

    // Find cheapest available quote
    const availableQuotes = savedQuotes.filter((q) => q.isAvailable);
    const cheapestQuote =
      availableQuotes.length > 0
        ? availableQuotes.reduce((min, q) =>
            parseFloat(q.monthlyPrice) < parseFloat(min.monthlyPrice) ? q : min
          )
        : null;

    return {
      recommendation,
      facilities,
      cheapestQuote,
      searchParams: {
        zipCode: params.zipCode,
        radius,
        unitSize: unitSize!,
      },
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch facilities from a specific provider
   * In production, this would call the actual provider API
   */
  private async fetchProviderFacilities(
    provider: StorageProvider,
    params: StorageSearchParams & { unitSize: StorageUnitSize; radius: number }
  ): Promise<StorageFacility[]> {
    return this.integrationService.executeWithRetry(async () => {
      // Generate mock facility data
      // In production, this would call the actual provider API
      return this.generateMockFacilities(provider, params);
    }, DEFAULT_RETRY_CONFIG);
  }

  /**
   * Generate mock facilities for development/testing
   * In production, replace with actual API calls
   */
  private generateMockFacilities(
    provider: StorageProvider,
    params: StorageSearchParams & { unitSize: StorageUnitSize; radius: number }
  ): StorageFacility[] {
    const config = PROVIDER_CONFIGS[provider];
    const sizeConfig = STORAGE_SIZE_RECOMMENDATIONS[params.unitSize];
    const facilitiesCount = Math.floor(Math.random() * 3) + 1; // 1-3 facilities per provider

    const facilities: StorageFacility[] = [];

    for (let i = 0; i < facilitiesCount; i++) {
      const distance = Math.random() * params.radius;
      const _basePrice = sizeConfig.squareFeet * (0.8 + Math.random() * 0.4); // $0.80-1.20 per sq ft (used for variation)

      // Generate units at this facility
      const units: StorageUnit[] = [];
      const sizesToShow: StorageUnitSize[] = [params.unitSize];

      // Add adjacent sizes for comparison
      const allSizes = Object.keys(STORAGE_SIZE_RECOMMENDATIONS) as StorageUnitSize[];
      const currentIdx = allSizes.indexOf(params.unitSize);
      if (currentIdx > 0) sizesToShow.push(allSizes[currentIdx - 1]);
      if (currentIdx < allSizes.length - 1) sizesToShow.push(allSizes[currentIdx + 1]);

      for (const size of sizesToShow) {
        const unitConfig = STORAGE_SIZE_RECOMMENDATIONS[size];
        const unitBasePrice = unitConfig.squareFeet * (0.8 + Math.random() * 0.4);
        const hasPromotion = Math.random() > 0.6;
        const hasClimateControl = Math.random() > 0.5;

        const unit: StorageUnit = {
          unitSize: size,
          squareFeet: unitConfig.squareFeet,
          description: `${size} ${hasClimateControl ? 'Climate-Controlled' : 'Standard'} Unit`,
          floor: Math.floor(Math.random() * 3) + 1,
          features: {
            climateControl: hasClimateControl,
            driveUpAccess: !hasClimateControl && Math.random() > 0.5,
            firstFloor: Math.random() > 0.5,
            security24hr: Math.random() > 0.3,
            videoSurveillance: true,
            alarmSystem: Math.random() > 0.5,
            lighting: true,
          },
          monthlyPrice: Math.round(unitBasePrice * 100) / 100,
          firstMonthPrice: hasPromotion ? Math.round(unitBasePrice * 0.5 * 100) / 100 : undefined,
          adminFee: Math.random() > 0.5 ? 25 : undefined,
          securityDeposit: 0,
          moveInCost: Math.round((unitBasePrice + (Math.random() > 0.5 ? 25 : 0)) * 100) / 100,
          promotionText: hasPromotion ? 'First month 50% off!' : undefined,
          isAvailable: Math.random() > 0.1, // 90% availability
          reservationUrl: this.buildReservationUrl(provider, {
            facilityId: `${provider}-${i}`,
            unitSize: size,
            zipCode: params.zipCode,
          }),
        };

        units.push(unit);
      }

      facilities.push({
        provider,
        facilityId: `${provider}-facility-${i}-${Date.now()}`,
        name: `${config.name} - ${params.zipCode} #${i + 1}`,
        address: `${1000 + i * 100} Storage Lane`,
        city: 'Nearby City',
        state: 'CA',
        zipCode: params.zipCode,
        phone: `(555) ${100 + i}-${1000 + i}`,
        rating: 3.5 + Math.random() * 1.5, // 3.5-5.0 rating
        reviewCount: Math.floor(Math.random() * 500) + 50,
        distanceMiles: Math.round(distance * 10) / 10,
        units,
      });
    }

    return facilities;
  }

  /**
   * Build affiliate reservation URL with tracking parameters
   */
  private buildReservationUrl(
    provider: StorageProvider,
    params: {
      facilityId: string;
      unitSize: StorageUnitSize;
      zipCode: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    if (!config.baseUrl) {
      return '';
    }

    const url = new URL(`${config.baseUrl}/reserve`);

    // Add common parameters
    url.searchParams.set('facility', params.facilityId);
    url.searchParams.set('size', params.unitSize);
    url.searchParams.set('zip', params.zipCode);

    // Add affiliate tracking
    const affiliateId = process.env[`${provider.toUpperCase()}_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add UTM tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'storage-finder');

    return url.toString();
  }

  // ============================================
  // Quote Retrieval
  // ============================================

  /**
   * Get quotes for a user
   */
  async getQuotes(userId: string, zipCode?: string): Promise<StorageFinderQuote[]> {
    const conditions = [eq(storageFinderQuotes.userId, userId)];

    if (zipCode) {
      conditions.push(eq(storageFinderQuotes.searchZipCode, zipCode));
    }

    return this.db.query.storageFinderQuotes.findMany({
      where: and(...conditions),
      orderBy: [desc(storageFinderQuotes.createdAt)],
    });
  }

  /**
   * Get a specific quote
   */
  async getQuote(quoteId: string, userId: string): Promise<StorageFinderQuote | null> {
    const result = await this.db.query.storageFinderQuotes.findFirst({
      where: and(eq(storageFinderQuotes.id, quoteId), eq(storageFinderQuotes.userId, userId)),
    });
    return result || null;
  }

  /**
   * Get quotes grouped by facility
   */
  async getQuotesByFacility(
    userId: string,
    zipCode: string
  ): Promise<Map<string, StorageFinderQuote[]>> {
    const quotes = await this.getQuotes(userId, zipCode);
    const grouped = new Map<string, StorageFinderQuote[]>();

    for (const quote of quotes) {
      const key = quote.providerFacilityId || quote.facilityName;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(quote);
    }

    return grouped;
  }

  // ============================================
  // Quote Actions & Conversion Tracking
  // ============================================

  /**
   * Mark a quote as selected by the user
   */
  async selectQuote(quoteId: string, userId: string): Promise<StorageFinderQuote | null> {
    // First, unselect any previously selected quotes for this user
    await this.db
      .update(storageFinderQuotes)
      .set({ isSelected: false, updatedAt: new Date() })
      .where(eq(storageFinderQuotes.userId, userId));

    // Select the new quote
    const [updated] = await this.db
      .update(storageFinderQuotes)
      .set({ isSelected: true, updatedAt: new Date() })
      .where(and(eq(storageFinderQuotes.id, quoteId), eq(storageFinderQuotes.userId, userId)))
      .returning();

    return updated || null;
  }

  /**
   * Track when a user clicks a reservation link
   */
  async trackReservationClick(
    quoteId: string,
    userId: string,
    context?: {
      deviceType?: 'mobile' | 'tablet' | 'desktop';
      userAgent?: string;
    }
  ): Promise<{ quote: StorageFinderQuote; trackingId: string } | null> {
    const quote = await this.getQuote(quoteId, userId);
    if (!quote) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(storageFinderQuotes)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(storageFinderQuotes.id, quoteId))
      .returning();

    if (!updated) return null;

    // Track click in integration service for analytics
    const trackingId = crypto.randomUUID();
    try {
      // Get or create partner for this provider
      let partner = await this.integrationService.getPartnerBySlug(quote.provider);
      if (!partner) {
        partner = await this.integrationService.createPartner({
          slug: quote.provider,
          name: PROVIDER_CONFIGS[quote.provider].name,
          type: 'storage',
          status: 'active',
        });
      }

      await this.integrationService.trackClick({
        partnerId: partner.id,
        targetUrl: quote.reservationUrl || '',
        context: {
          userId,
          sourceType: 'storage_finder_quote',
          sourceId: quoteId,
          placement: 'storage_search_results',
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
   * Record a reservation conversion
   */
  async recordConversion(quoteId: string, userId: string): Promise<StorageFinderQuote | null> {
    const [updated] = await this.db
      .update(storageFinderQuotes)
      .set({ convertedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(storageFinderQuotes.id, quoteId), eq(storageFinderQuotes.userId, userId)))
      .returning();

    if (updated) {
      try {
        // Record conversion in integration analytics
        const partner = await this.integrationService.getPartnerBySlug(updated.provider);
        if (partner) {
          // Find the click record and update it with conversion
          const clicks = await this.integrationService.getPartnerClicks(partner.id, {
            limit: 100,
          });
          const matchingClick = clicks.find(
            (c) => c.sourceId === quoteId && c.sourceType === 'storage_finder_quote'
          );
          if (matchingClick) {
            await this.integrationService.recordConversion(
              matchingClick.id,
              crypto.randomUUID(),
              parseFloat(updated.monthlyPrice)
            );
          }
        }
      } catch (err) {
        logger.warning('Failed to record conversion in integration service', {
          metadata: { quoteId, error: err instanceof Error ? err.message : String(err) },
        });
      }
    }

    return updated || null;
  }

  /**
   * Check if quotes are still valid (not expired)
   */
  async hasValidQuotes(userId: string, zipCode: string): Promise<boolean> {
    const quotes = await this.getQuotes(userId, zipCode);
    const now = new Date();

    return quotes.some((q) => q.isAvailable && (!q.expiresAt || q.expiresAt > now));
  }

  /**
   * Delete all quotes for a user
   */
  async deleteQuotes(userId: string, zipCode?: string): Promise<void> {
    const conditions = [eq(storageFinderQuotes.userId, userId)];
    if (zipCode) {
      conditions.push(eq(storageFinderQuotes.searchZipCode, zipCode));
    }
    await this.db.delete(storageFinderQuotes).where(and(...conditions));
  }

  // ============================================
  // Feature Comparison
  // ============================================

  /**
   * Compare features across facilities
   */
  async compareFacilities(
    userId: string,
    quoteIds: string[]
  ): Promise<{
    quotes: StorageFinderQuote[];
    featureMatrix: Record<string, Record<string, boolean | undefined>>;
    priceComparison: {
      quoteId: string;
      facilityName: string;
      monthlyPrice: number;
      moveInCost: number;
    }[];
  }> {
    const quotes = await Promise.all(
      quoteIds.map((id) => this.getQuote(id, userId))
    );
    const validQuotes = quotes.filter((q): q is StorageFinderQuote => q !== null);

    // Build feature matrix
    const featureMatrix: Record<string, Record<string, boolean | undefined>> = {};
    const featureKeys = [
      'climateControl',
      'driveUpAccess',
      'firstFloor',
      'security24hr',
      'videoSurveillance',
      'alarmSystem',
    ];

    for (const quote of validQuotes) {
      const features = (quote.features as StorageUnitFeatures) || {};
      featureMatrix[quote.id] = {};
      for (const key of featureKeys) {
        featureMatrix[quote.id][key] = features[key as keyof StorageUnitFeatures] as boolean | undefined;
      }
    }

    // Build price comparison
    const priceComparison = validQuotes.map((q) => ({
      quoteId: q.id,
      facilityName: q.facilityName,
      monthlyPrice: parseFloat(q.monthlyPrice),
      moveInCost: parseFloat(q.moveInCost || '0'),
    }));

    // Sort by monthly price
    priceComparison.sort((a, b) => a.monthlyPrice - b.monthlyPrice);

    return {
      quotes: validQuotes,
      featureMatrix,
      priceComparison,
    };
  }
}
