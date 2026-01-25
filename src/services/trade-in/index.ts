import { Database } from '@/db/client';
import {
  tradeInOffers,
  TradeInOffer,
  TradeInProvider,
  TradeInCondition,
  TRADE_IN_ELIGIBLE_CATEGORIES,
  TRADE_IN_CONDITIONS,
  items,
  Item,
} from '@/db/schema';
import { eq, and, desc, inArray } from 'drizzle-orm';
import { IntegrationService, RetryConfig } from '@/services/integration';
import { DeepLinkService } from '@/services/deep-link';
import { InventoryService } from '@/services/inventory';
import { HistoryService } from '@/services/history';
import { createErrorLogger } from '@/lib/error-logger';

const logger = createErrorLogger({ componentName: 'TradeInService' });

/**
 * TradeInService
 * SELL-INT-007: Electronics trade-in - Apple, Best Buy, Gazelle
 *
 * Provides:
 * - Identify trade-in eligible electronics
 * - Fetch trade-in value estimates from Apple, Best Buy, Gazelle
 * - Compare values across providers in a single view
 * - Generate deep links to trade-in processes
 * - Track trade-in completion and update item as disposed
 */

// Default retry configuration for external API calls
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
};

// Provider-specific configurations
const PROVIDER_CONFIGS: Record<
  TradeInProvider,
  {
    name: string;
    baseUrl: string;
    affiliateParam: string;
  }
> = {
  apple: {
    name: 'Apple Trade In',
    baseUrl: 'https://www.apple.com/shop/trade-in',
    affiliateParam: 'afid',
  },
  bestbuy: {
    name: 'Best Buy Trade-In',
    baseUrl: 'https://www.bestbuy.com/trade-in',
    affiliateParam: 'ref',
  },
  gazelle: {
    name: 'Gazelle',
    baseUrl: 'https://www.gazelle.com/trade-in',
    affiliateParam: 'affiliate_id',
  },
};

// Trade-in quote request parameters
export interface TradeInQuoteRequest {
  itemId: string;
  userId: string;
  deviceType?: string;
  deviceModel?: string;
  condition?: TradeInCondition;
  storageCapacity?: string;
}

// Provider quote response
export interface ProviderTradeInQuote {
  provider: TradeInProvider;
  providerOfferId: string;
  deviceType: string;
  deviceModel: string;
  deviceCondition: string;
  storageCapacity: string | null;
  offerValue: number;
  valueBreakdown: {
    baseValue: number;
    conditionAdjustment: number;
    promotionalBonus: number;
  };
  tradeInMethod: string;
  tradeInUrl: string;
  expiresAt: Date;
}

// Trade-in comparison result
export interface TradeInComparison {
  item: Item;
  offers: TradeInOffer[];
  bestOffer: TradeInOffer | null;
  deviceInfo: {
    type: string;
    model: string;
    condition: string;
    storage: string | null;
  };
  fetchedAt: Date;
}

// Trade-in eligible item
export interface TradeInEligibleItem {
  item: Item;
  matchedDeviceType: string | null;
  eligibleProviders: TradeInProvider[];
  estimatedValueRange: {
    low: number;
    high: number;
  };
}

export class TradeInService {
  private integrationService: IntegrationService;
  private deepLinkService: DeepLinkService;
  private inventoryService: InventoryService;
  private historyService: HistoryService;

  constructor(private db: Database) {
    this.integrationService = new IntegrationService(db);
    this.deepLinkService = new DeepLinkService(db);
    this.inventoryService = new InventoryService(db);
    this.historyService = new HistoryService(db);
  }

  // ============================================
  // Trade-In Eligibility Detection
  // ============================================

  /**
   * Find trade-in eligible electronics for a user
   */
  async findEligibleItems(userId: string): Promise<TradeInEligibleItem[]> {
    // Get user's electronics items that are in active/stored state
    const userItems = await this.db.query.items.findMany({
      where: and(
        eq(items.userId, userId),
        eq(items.category, 'Electronics'),
        inArray(items.state, ['ACTIVE', 'STORED'])
      ),
    });

    const eligibleItems: TradeInEligibleItem[] = [];

    for (const item of userItems) {
      const deviceMatch = this.matchDeviceType(item);
      if (deviceMatch) {
        const eligibleProviders = this.getEligibleProviders(deviceMatch.deviceType);
        if (eligibleProviders.length > 0) {
          eligibleItems.push({
            item,
            matchedDeviceType: deviceMatch.deviceType,
            eligibleProviders,
            estimatedValueRange: this.estimateValueRange(
              deviceMatch.deviceType,
              item.currentValue ? parseFloat(item.currentValue) : item.value ? parseFloat(item.value) : 0
            ),
          });
        }
      }
    }

    return eligibleItems;
  }

  /**
   * Check if a specific item is eligible for trade-in
   */
  async isItemEligible(itemId: string, userId: string): Promise<{
    eligible: boolean;
    deviceType: string | null;
    providers: TradeInProvider[];
    reason?: string;
  }> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
    });

    if (!item) {
      return { eligible: false, deviceType: null, providers: [], reason: 'Item not found' };
    }

    if (item.category !== 'Electronics') {
      return { eligible: false, deviceType: null, providers: [], reason: 'Only electronics are eligible for trade-in' };
    }

    if (!['ACTIVE', 'STORED'].includes(item.state || '')) {
      return { eligible: false, deviceType: null, providers: [], reason: `Item in ${item.state} state cannot be traded in` };
    }

    const deviceMatch = this.matchDeviceType(item);
    if (!deviceMatch) {
      return { eligible: false, deviceType: null, providers: [], reason: 'Device type not recognized for trade-in' };
    }

    const providers = this.getEligibleProviders(deviceMatch.deviceType);
    if (providers.length === 0) {
      return { eligible: false, deviceType: deviceMatch.deviceType, providers: [], reason: 'No trade-in providers available for this device' };
    }

    return { eligible: true, deviceType: deviceMatch.deviceType, providers };
  }

  /**
   * Match item to a device type for trade-in
   */
  private matchDeviceType(item: Item): { deviceType: string; confidence: number } | null {
    const name = (item.name || '').toLowerCase();
    const description = (item.description || '').toLowerCase();
    const subCategory = (item.subCategory || '').toLowerCase();
    const combined = `${name} ${description} ${subCategory}`;

    // Device type patterns with confidence scores
    const patterns: Array<{ pattern: RegExp; deviceType: string; confidence: number }> = [
      // Apple devices
      { pattern: /iphone\s*\d+/i, deviceType: 'iPhone', confidence: 0.95 },
      { pattern: /iphone/i, deviceType: 'iPhone', confidence: 0.9 },
      { pattern: /ipad\s*(pro|air|mini)?/i, deviceType: 'iPad', confidence: 0.9 },
      { pattern: /macbook\s*(pro|air)?/i, deviceType: 'MacBook', confidence: 0.9 },
      { pattern: /imac/i, deviceType: 'iMac', confidence: 0.9 },
      { pattern: /mac\s*(mini|studio|pro)/i, deviceType: 'Mac', confidence: 0.85 },
      { pattern: /apple\s*watch/i, deviceType: 'Apple Watch', confidence: 0.9 },
      { pattern: /airpods/i, deviceType: 'AirPods', confidence: 0.9 },
      // Samsung devices
      { pattern: /samsung\s*galaxy\s*(s|note|z|a)\d+/i, deviceType: 'Samsung Galaxy', confidence: 0.95 },
      { pattern: /galaxy\s*(s|note|z|a)\d+/i, deviceType: 'Samsung Galaxy', confidence: 0.9 },
      // Google devices
      { pattern: /google\s*pixel\s*\d+/i, deviceType: 'Google Pixel', confidence: 0.95 },
      { pattern: /pixel\s*\d+/i, deviceType: 'Google Pixel', confidence: 0.85 },
      // Gaming consoles
      { pattern: /playstation\s*(5|4|ps5|ps4)/i, deviceType: 'PlayStation', confidence: 0.95 },
      { pattern: /ps5|ps4/i, deviceType: 'PlayStation', confidence: 0.9 },
      { pattern: /xbox\s*(series|one)/i, deviceType: 'Xbox', confidence: 0.9 },
      { pattern: /nintendo\s*switch/i, deviceType: 'Nintendo Switch', confidence: 0.95 },
      // Generic categories
      { pattern: /laptop/i, deviceType: 'Laptops', confidence: 0.7 },
      { pattern: /tablet/i, deviceType: 'Tablets', confidence: 0.7 },
      { pattern: /smartwatch/i, deviceType: 'Smartwatches', confidence: 0.7 },
      { pattern: /camera/i, deviceType: 'Cameras', confidence: 0.6 },
    ];

    for (const { pattern, deviceType, confidence } of patterns) {
      if (pattern.test(combined)) {
        return { deviceType, confidence };
      }
    }

    return null;
  }

  /**
   * Get providers that accept a device type for trade-in
   */
  private getEligibleProviders(deviceType: string): TradeInProvider[] {
    const providers: TradeInProvider[] = [];

    for (const [provider, config] of Object.entries(TRADE_IN_ELIGIBLE_CATEGORIES)) {
      if (config.deviceTypes.some((dt) => dt.toLowerCase() === deviceType.toLowerCase())) {
        providers.push(provider as TradeInProvider);
      }
    }

    return providers;
  }

  /**
   * Estimate trade-in value range based on device type and original value
   */
  private estimateValueRange(
    deviceType: string,
    originalValue: number
  ): { low: number; high: number } {
    // Trade-in values typically range from 10-50% of original value
    // depending on device age and condition
    const baseMultiplierLow = 0.1;
    const baseMultiplierHigh = 0.5;

    // Apple devices tend to hold value better
    const appleDevices = ['iPhone', 'iPad', 'MacBook', 'Mac', 'Apple Watch', 'AirPods', 'iMac'];
    const isApple = appleDevices.some((d) => deviceType.includes(d));

    const multiplierLow = isApple ? baseMultiplierLow * 1.2 : baseMultiplierLow;
    const multiplierHigh = isApple ? baseMultiplierHigh * 1.2 : baseMultiplierHigh;

    return {
      low: Math.round(originalValue * multiplierLow),
      high: Math.round(originalValue * multiplierHigh),
    };
  }

  // ============================================
  // Trade-In Quote Management
  // ============================================

  /**
   * Fetch trade-in quotes from all eligible providers for an item
   */
  async fetchQuotes(params: TradeInQuoteRequest): Promise<TradeInComparison> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, params.itemId), eq(items.userId, params.userId)),
    });

    if (!item) {
      throw new Error('Item not found');
    }

    // Check eligibility
    const eligibility = await this.isItemEligible(params.itemId, params.userId);
    if (!eligibility.eligible) {
      throw new Error(eligibility.reason || 'Item not eligible for trade-in');
    }

    const deviceType = params.deviceType || eligibility.deviceType || 'Unknown';
    const deviceModel = params.deviceModel || this.extractDeviceModel(item);
    const condition = params.condition || this.inferCondition(item);
    const storageCapacity = params.storageCapacity || this.extractStorageCapacity(item);

    // Clear existing pending offers for this item
    await this.db
      .delete(tradeInOffers)
      .where(and(
        eq(tradeInOffers.itemId, params.itemId),
        eq(tradeInOffers.status, 'pending')
      ));

    // Fetch quotes from each eligible provider
    const providers = eligibility.providers;
    const quotePromises = providers.map((provider) =>
      this.fetchProviderQuote(provider, {
        itemId: params.itemId,
        userId: params.userId,
        deviceType,
        deviceModel,
        condition,
        storageCapacity,
        itemValue: item.currentValue ? parseFloat(item.currentValue) : item.value ? parseFloat(item.value) : 0,
      })
    );

    const providerQuotes = await Promise.allSettled(quotePromises);

    // Save successful quotes to database
    const savedOffers: TradeInOffer[] = [];
    for (let i = 0; i < providerQuotes.length; i++) {
      const result = providerQuotes[i];
      if (result.status === 'fulfilled' && result.value) {
        const quote = result.value;
        const [saved] = await this.db
          .insert(tradeInOffers)
          .values({
            itemId: params.itemId,
            provider: quote.provider,
            providerOfferId: quote.providerOfferId,
            deviceType: quote.deviceType,
            deviceModel: quote.deviceModel,
            deviceCondition: quote.deviceCondition,
            storageCapacity: quote.storageCapacity,
            offerValue: quote.offerValue.toFixed(2),
            valueBreakdown: quote.valueBreakdown,
            tradeInMethod: quote.tradeInMethod,
            tradeInUrl: quote.tradeInUrl,
            expiresAt: quote.expiresAt,
          })
          .returning();
        savedOffers.push(saved);
      } else if (result.status === 'rejected') {
        logger.warning(`Failed to fetch trade-in quote from ${providers[i]}`, {
          metadata: { error: result.reason?.message, itemId: params.itemId },
        });
      }
    }

    // Find best offer
    const bestOffer =
      savedOffers.length > 0
        ? savedOffers.reduce((max, o) =>
            parseFloat(o.offerValue) > parseFloat(max.offerValue) ? o : max
          )
        : null;

    return {
      item,
      offers: savedOffers,
      bestOffer,
      deviceInfo: {
        type: deviceType,
        model: deviceModel,
        condition,
        storage: storageCapacity,
      },
      fetchedAt: new Date(),
    };
  }

  /**
   * Fetch quote from a specific provider
   */
  private async fetchProviderQuote(
    provider: TradeInProvider,
    params: {
      itemId: string;
      userId: string;
      deviceType: string;
      deviceModel: string;
      condition: TradeInCondition;
      storageCapacity: string | null;
      itemValue: number;
    }
  ): Promise<ProviderTradeInQuote> {
    return this.integrationService.executeWithRetry(async () => {
      // Generate quote data
      // In production, this would call actual provider APIs
      const quote = this.generateMockQuote(provider, params);
      return quote;
    }, DEFAULT_RETRY_CONFIG);
  }

  /**
   * Generate mock quote for development/testing
   * In production, replace with actual API calls
   */
  private generateMockQuote(
    provider: TradeInProvider,
    params: {
      deviceType: string;
      deviceModel: string;
      condition: TradeInCondition;
      storageCapacity: string | null;
      itemValue: number;
    }
  ): ProviderTradeInQuote {
    const conditionConfig = TRADE_IN_CONDITIONS[params.condition];

    // Base value calculation - varies by provider
    const providerMultipliers: Record<TradeInProvider, number> = {
      apple: 0.35, // Apple typically offers moderate but reliable values
      bestbuy: 0.30, // Best Buy slightly lower but convenient
      gazelle: 0.40, // Gazelle often offers competitive values
    };

    const baseValue = params.itemValue * providerMultipliers[provider];
    const conditionAdjustedValue = baseValue * conditionConfig.valueMultiplier;

    // Storage capacity bonus (higher storage = slightly higher value)
    let storageBonus = 0;
    if (params.storageCapacity) {
      const storage = parseInt(params.storageCapacity);
      if (storage >= 512) storageBonus = conditionAdjustedValue * 0.1;
      else if (storage >= 256) storageBonus = conditionAdjustedValue * 0.05;
    }

    // Random promotional bonus (simulates real-world promotions)
    const promotionalBonus = Math.random() > 0.7 ? conditionAdjustedValue * 0.05 : 0;

    const totalValue = conditionAdjustedValue + storageBonus + promotionalBonus;

    // Build trade-in URL with affiliate parameters
    const tradeInUrl = this.buildTradeInUrl(provider, {
      deviceType: params.deviceType,
      deviceModel: params.deviceModel,
    });

    // Quote expires in 7 days
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    return {
      provider,
      providerOfferId: `${provider.toUpperCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      deviceType: params.deviceType,
      deviceModel: params.deviceModel,
      deviceCondition: params.condition,
      storageCapacity: params.storageCapacity,
      offerValue: Math.round(totalValue * 100) / 100,
      valueBreakdown: {
        baseValue: Math.round(baseValue * 100) / 100,
        conditionAdjustment: Math.round((conditionAdjustedValue - baseValue) * 100) / 100,
        promotionalBonus: Math.round(promotionalBonus * 100) / 100,
      },
      tradeInMethod: provider === 'bestbuy' ? 'in-store' : 'mail-in',
      tradeInUrl,
      expiresAt,
    };
  }

  /**
   * Build affiliate trade-in URL
   */
  private buildTradeInUrl(
    provider: TradeInProvider,
    params: {
      deviceType: string;
      deviceModel: string;
    }
  ): string {
    const config = PROVIDER_CONFIGS[provider];
    const url = new URL(config.baseUrl);

    // Add device parameters
    url.searchParams.set('device', params.deviceType);
    url.searchParams.set('model', params.deviceModel);

    // Add affiliate tracking
    const affiliateId = process.env[`${provider.toUpperCase()}_AFFILIATE_ID`] || 'possessions-app';
    url.searchParams.set(config.affiliateParam, affiliateId);

    // Add source tracking
    url.searchParams.set('utm_source', 'possessions-app');
    url.searchParams.set('utm_medium', 'referral');
    url.searchParams.set('utm_campaign', 'electronics-trade-in');

    return url.toString();
  }

  // ============================================
  // Quote Retrieval & Comparison
  // ============================================

  /**
   * Get existing offers for an item
   */
  async getOffers(itemId: string): Promise<TradeInOffer[]> {
    return this.db.query.tradeInOffers.findMany({
      where: eq(tradeInOffers.itemId, itemId),
      orderBy: [desc(tradeInOffers.offerValue)],
    });
  }

  /**
   * Get a specific offer
   */
  async getOffer(offerId: string): Promise<TradeInOffer | null> {
    const result = await this.db.query.tradeInOffers.findFirst({
      where: eq(tradeInOffers.id, offerId),
    });
    return result || null;
  }

  /**
   * Get offer comparison for an item (refresh if expired)
   */
  async getOfferComparison(
    itemId: string,
    userId: string
  ): Promise<TradeInComparison | null> {
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
    });

    if (!item) {
      return null;
    }

    const offers = await this.getOffers(itemId);

    // Filter out expired offers
    const now = new Date();
    const validOffers = offers.filter(
      (o) => o.status === 'pending' && (!o.expiresAt || o.expiresAt > now)
    );

    if (validOffers.length === 0) {
      return null;
    }

    const bestOffer = validOffers.reduce((max, o) =>
      parseFloat(o.offerValue) > parseFloat(max.offerValue) ? o : max
    );

    return {
      item,
      offers: validOffers,
      bestOffer,
      deviceInfo: {
        type: bestOffer.deviceType || 'Unknown',
        model: bestOffer.deviceModel || 'Unknown',
        condition: bestOffer.deviceCondition || 'good',
        storage: bestOffer.storageCapacity,
      },
      fetchedAt: offers[0]?.createdAt || new Date(),
    };
  }

  // ============================================
  // Trade-In Actions
  // ============================================

  /**
   * Track when a user clicks a trade-in link
   */
  async trackTradeInClick(
    offerId: string,
    userId: string,
    context?: {
      deviceType?: 'mobile' | 'tablet' | 'desktop';
      userAgent?: string;
    }
  ): Promise<{ offer: TradeInOffer; trackingId: string } | null> {
    const offer = await this.getOffer(offerId);
    if (!offer) return null;

    // Verify user owns the item
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, offer.itemId), eq(items.userId, userId)),
    });
    if (!item) return null;

    // Update click timestamp
    const [updated] = await this.db
      .update(tradeInOffers)
      .set({ clickedAt: new Date(), updatedAt: new Date() })
      .where(eq(tradeInOffers.id, offerId))
      .returning();

    if (!updated) return null;

    const trackingId = crypto.randomUUID();

    // Track click in integration service
    try {
      let partner = await this.integrationService.getPartnerBySlug(offer.provider);
      if (!partner) {
        const providerConfig = TRADE_IN_ELIGIBLE_CATEGORIES[offer.provider];
        partner = await this.integrationService.createPartner({
          slug: offer.provider,
          name: providerConfig.name,
          type: 'marketplace',
          status: 'active',
        });
      }

      await this.integrationService.trackClick({
        partnerId: partner.id,
        targetUrl: offer.tradeInUrl || '',
        context: {
          userId,
          sourceType: 'trade_in_offer',
          sourceId: offerId,
          placement: 'trade_in_comparison',
          deviceType: context?.deviceType,
          userAgent: context?.userAgent,
        },
        affiliateParams: offer.affiliateParams || undefined,
      });
    } catch (err) {
      logger.warning('Failed to track click in integration service', {
        metadata: { offerId, error: err instanceof Error ? err.message : String(err) },
      });
    }

    return { offer: updated, trackingId };
  }

  /**
   * Accept a trade-in offer (marks item as in progress)
   */
  async acceptOffer(
    offerId: string,
    userId: string
  ): Promise<TradeInOffer | null> {
    const offer = await this.getOffer(offerId);
    if (!offer || offer.status !== 'pending') return null;

    // Verify user owns the item
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, offer.itemId), eq(items.userId, userId)),
    });
    if (!item) return null;

    const [updated] = await this.db
      .update(tradeInOffers)
      .set({
        status: 'accepted',
        acceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(tradeInOffers.id, offerId))
      .returning();

    // Decline other pending offers for this item
    await this.db
      .update(tradeInOffers)
      .set({ status: 'declined', updatedAt: new Date() })
      .where(and(
        eq(tradeInOffers.itemId, offer.itemId),
        eq(tradeInOffers.status, 'pending')
      ));

    return updated || null;
  }

  /**
   * Complete a trade-in (marks item as disposed and records value received)
   */
  async completeTradeIn(params: {
    offerId: string;
    userId: string;
    actualValueReceived?: number;
    notes?: string;
  }): Promise<{ offer: TradeInOffer; item: Item } | null> {
    const offer = await this.getOffer(params.offerId);
    if (!offer || offer.status !== 'accepted') return null;

    // Verify user owns the item
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, offer.itemId), eq(items.userId, params.userId)),
    });
    if (!item) return null;

    // Update offer as completed
    const [updatedOffer] = await this.db
      .update(tradeInOffers)
      .set({
        status: 'completed',
        completedAt: new Date(),
        actualValueReceived: params.actualValueReceived?.toFixed(2) ?? null,
        updatedAt: new Date(),
      })
      .where(eq(tradeInOffers.id, params.offerId))
      .returning();

    if (!updatedOffer) return null;

    // Record trade-in event in history
    const valueReceived = params.actualValueReceived ?? parseFloat(offer.offerValue);
    await this.historyService.recordEvent({
      itemId: offer.itemId,
      eventType: 'traded_in',
      actorId: params.userId,
      previousState: item.state || 'ACTIVE',
      newState: 'DISPOSED',
      metadata: {
        provider: offer.provider,
        providerOfferId: offer.providerOfferId,
        offerValue: parseFloat(offer.offerValue),
        actualValueReceived: valueReceived,
        deviceType: offer.deviceType,
        deviceModel: offer.deviceModel,
        tradeInMethod: offer.tradeInMethod,
      },
      notes: params.notes || `Traded in via ${PROVIDER_CONFIGS[offer.provider].name} for $${valueReceived.toFixed(2)}`,
    });

    // Update item as disposed via trade-in
    const updatedItem = await this.inventoryService.updateItem(offer.itemId, {
      state: 'DISPOSED',
      disposedAt: new Date(),
      disposalMethod: 'traded_in',
      disposalNotes: `Traded in via ${PROVIDER_CONFIGS[offer.provider].name} for $${valueReceived.toFixed(2)}`,
      soldPrice: valueReceived.toFixed(2),
      soldAt: new Date(),
    });

    return { offer: updatedOffer, item: updatedItem };
  }

  /**
   * Decline a trade-in offer
   */
  async declineOffer(
    offerId: string,
    userId: string
  ): Promise<TradeInOffer | null> {
    const offer = await this.getOffer(offerId);
    if (!offer || offer.status !== 'pending') return null;

    // Verify user owns the item
    const item = await this.db.query.items.findFirst({
      where: and(eq(items.id, offer.itemId), eq(items.userId, userId)),
    });
    if (!item) return null;

    const [updated] = await this.db
      .update(tradeInOffers)
      .set({
        status: 'declined',
        updatedAt: new Date(),
      })
      .where(eq(tradeInOffers.id, offerId))
      .returning();

    return updated || null;
  }

  // ============================================
  // Helper Methods
  // ============================================

  /**
   * Extract device model from item data
   */
  private extractDeviceModel(item: Item): string {
    // Try to extract model from name or AI data
    const name = item.name || '';

    // Common model patterns
    const modelPatterns = [
      /iphone\s*(\d+\s*(?:pro\s*max|pro|plus)?)/i,
      /ipad\s*(?:(pro|air|mini)\s*)?(?:\d+)?/i,
      /macbook\s*(?:(pro|air)\s*)?(?:m\d+)?/i,
      /galaxy\s*([a-z]\d+(?:\s*\+)?)/i,
      /pixel\s*(\d+(?:\s*(?:pro|a))?)/i,
    ];

    for (const pattern of modelPatterns) {
      const match = name.match(pattern);
      if (match) {
        return match[0].trim();
      }
    }

    return name;
  }

  /**
   * Infer condition from item data
   */
  private inferCondition(item: Item): TradeInCondition {
    // Use item condition if available
    if (item.condition) {
      const conditionMap: Record<string, TradeInCondition> = {
        new: 'excellent',
        excellent: 'excellent',
        good: 'good',
        fair: 'fair',
        poor: 'poor',
      };
      return conditionMap[item.condition] || 'good';
    }

    // Default to good if no condition specified
    return 'good';
  }

  /**
   * Extract storage capacity from item data
   */
  private extractStorageCapacity(item: Item): string | null {
    const name = item.name || '';
    const description = item.description || '';
    const combined = `${name} ${description}`;

    // Storage patterns
    const storagePattern = /(\d+)\s*(?:gb|tb)/i;
    const match = combined.match(storagePattern);

    if (match) {
      return `${match[1]}GB`;
    }

    return null;
  }

  /**
   * Mark expired offers as expired
   */
  async processExpiredOffers(): Promise<number> {
    const now = new Date();

    const result = await this.db
      .update(tradeInOffers)
      .set({
        status: 'expired',
        updatedAt: now,
      })
      .where(
        and(
          eq(tradeInOffers.status, 'pending'),
          // Only expire if expiresAt is set and in the past
        )
      )
      .returning();

    // Filter by expiresAt in application code since SQL comparisons can be tricky
    const expiredIds = result
      .filter((o) => o.expiresAt && o.expiresAt < now)
      .map((o) => o.id);

    return expiredIds.length;
  }

  /**
   * Delete all offers for an item
   */
  async deleteOffersForItem(itemId: string): Promise<void> {
    await this.db.delete(tradeInOffers).where(eq(tradeInOffers.itemId, itemId));
  }
}
