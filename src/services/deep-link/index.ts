import { Database } from '@/db/client';
import {
  partners,
  partnerDeepLinkTemplates,
  generatedDeepLinks,
  deepLinkClicks,
  linkClicks,
  items,
  Partner,
  PartnerDeepLinkTemplate,
  NewPartnerDeepLinkTemplate,
  GeneratedDeepLink,
  NewGeneratedDeepLink,
  DeepLinkClick,
  DeepLinkPlatform,
  DeepLinkStatus,
} from '@/db/schema';
import { eq, and, desc, sql, gte, lt } from 'drizzle-orm';
import { logError, logWarning } from '@/lib/error-logger';
import { validateRedirectUrl } from '@/lib/url-validation';

/**
 * Deep Linking Service
 * INTEG-002: Deep linking service - Generate tracked links to partners
 *
 * Provides:
 * - Partner-specific URL generation with templates
 * - Inventory context inclusion in links
 * - Click-through rate tracking per link
 * - Link expiration and automatic refresh
 * - Mobile app deep link support (iOS/Android)
 * - Attribution pass-through to partners
 */

// Short code configuration
const SHORT_CODE_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const SHORT_CODE_LENGTH = 10;

// Retry configuration for external operations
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

// Link generation parameters
export interface DeepLinkGenerationParams {
  partnerId: string;
  templateId?: string;
  userId: string;

  // Inventory context (optional)
  itemId?: string;
  inventoryContext?: {
    itemName?: string;
    category?: string;
    subCategory?: string;
    value?: number;
    quantity?: number;
    dimensions?: { length?: number; width?: number; height?: number; unit?: string };
    weight?: { value?: number; unit?: string };
  };

  // Tracking context
  sourceType?: string;
  sourceId?: string;
  placement?: string;
  campaignId?: string;

  // Link configuration overrides
  expirationHours?: number;
  maxClicks?: number;

  // Custom URL parameters to add
  customParams?: Record<string, string>;
}

// Platform-specific link result
export interface PlatformDeepLinks {
  web: string;
  ios?: string;
  android?: string;
  shortLink: string;
}

// Click tracking parameters
export interface DeepLinkClickParams {
  shortCode: string;
  platform: DeepLinkPlatform;
  deviceType?: 'mobile' | 'tablet' | 'desktop';
  userAgent?: string;
  ipCountry?: string;
  referrer?: string;
  isAppInstalled?: boolean;
}

// Analytics summary
export interface DeepLinkAnalytics {
  totalLinks: number;
  activeLinks: number;
  totalClicks: number;
  uniqueLinks: number;
  conversionCount: number;
  conversionRate: number;
  clicksByPlatform: { web: number; ios: number; android: number };
}

export class DeepLinkService {
  constructor(private db: Database) {}

  // ============================================
  // Template Management
  // ============================================

  /**
   * Create a deep link template for a partner
   */
  async createTemplate(
    data: Omit<NewPartnerDeepLinkTemplate, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<PartnerDeepLinkTemplate> {
    // Verify partner exists
    const partner = await this.db.query.partners.findFirst({
      where: eq(partners.id, data.partnerId),
    });

    if (!partner) {
      throw new Error(`Partner not found: ${data.partnerId}`);
    }

    const [template] = await this.db
      .insert(partnerDeepLinkTemplates)
      .values(data)
      .returning();

    return template;
  }

  /**
   * Get templates for a partner
   */
  async getPartnerTemplates(partnerId: string): Promise<PartnerDeepLinkTemplate[]> {
    return this.db.query.partnerDeepLinkTemplates.findMany({
      where: and(
        eq(partnerDeepLinkTemplates.partnerId, partnerId),
        eq(partnerDeepLinkTemplates.isActive, true)
      ),
      orderBy: [desc(partnerDeepLinkTemplates.createdAt)],
    });
  }

  /**
   * Get a specific template
   */
  async getTemplate(templateId: string): Promise<PartnerDeepLinkTemplate | null> {
    const result = await this.db.query.partnerDeepLinkTemplates.findFirst({
      where: eq(partnerDeepLinkTemplates.id, templateId),
    });
    return result || null;
  }

  /**
   * Update a template
   */
  async updateTemplate(
    templateId: string,
    updates: Partial<Omit<NewPartnerDeepLinkTemplate, 'id' | 'partnerId'>>
  ): Promise<PartnerDeepLinkTemplate | null> {
    const [updated] = await this.db
      .update(partnerDeepLinkTemplates)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(partnerDeepLinkTemplates.id, templateId))
      .returning();

    return updated || null;
  }

  /**
   * Deactivate a template
   */
  async deactivateTemplate(templateId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(partnerDeepLinkTemplates)
      .set({
        isActive: false,
        updatedAt: new Date(),
      })
      .where(eq(partnerDeepLinkTemplates.id, templateId))
      .returning();

    return !!updated;
  }

  // ============================================
  // Deep Link Generation
  // ============================================

  /**
   * Generate a tracked deep link
   */
  async generateDeepLink(params: DeepLinkGenerationParams): Promise<{
    deepLink: GeneratedDeepLink;
    urls: PlatformDeepLinks;
  }> {
    // Get partner
    const partner = await this.db.query.partners.findFirst({
      where: eq(partners.id, params.partnerId),
    });

    if (!partner || partner.status !== 'active') {
      throw new Error(`Partner not found or inactive: ${params.partnerId}`);
    }

    // Get template if specified
    let template: PartnerDeepLinkTemplate | null = null;
    if (params.templateId) {
      template = await this.getTemplate(params.templateId);
      if (!template || !template.isActive) {
        throw new Error(`Template not found or inactive: ${params.templateId}`);
      }
    } else {
      // Get default template for partner (first active one)
      const templates = await this.getPartnerTemplates(params.partnerId);
      template = templates[0] || null;
    }

    // Get inventory context from item if provided
    let inventoryContext = params.inventoryContext;
    if (params.itemId && !inventoryContext) {
      const item = await this.db.query.items.findFirst({
        where: eq(items.id, params.itemId),
      });

      if (item) {
        inventoryContext = {
          itemName: item.name,
          category: item.category || undefined,
          subCategory: item.subCategory || undefined,
          value: item.value ? Number(item.value) : undefined,
          quantity: item.quantity ? Number(item.quantity) : undefined,
          dimensions: item.dimensions || undefined,
          weight: item.weight || undefined,
        };
      }
    }

    // Generate short code
    const shortCode = this.generateShortCode();

    // Build URLs using template or partner default
    const urls = this.buildUrls({
      partner,
      template,
      inventoryContext,
      customParams: params.customParams,
      shortCode,
    });

    // Calculate expiration
    const expirationHours =
      params.expirationHours ??
      template?.defaultExpirationHours ??
      24;

    const expiresAt =
      expirationHours > 0
        ? new Date(Date.now() + expirationHours * 60 * 60 * 1000)
        : null;

    // Build affiliate params for partner tracking
    const affiliateParams: Record<string, string> = {};
    if (partner.affiliateId) {
      affiliateParams.affiliate_id = partner.affiliateId;
    }
    affiliateParams.tracking_id = shortCode;
    if (params.campaignId) {
      affiliateParams.campaign_id = params.campaignId;
    }

    // Create the deep link record
    const linkData: NewGeneratedDeepLink = {
      shortCode,
      userId: params.userId,
      partnerId: params.partnerId,
      templateId: template?.id,
      webUrl: urls.web,
      iosUrl: urls.ios,
      androidUrl: urls.android,
      status: 'active',
      itemId: params.itemId,
      inventoryContext,
      maxClicks: params.maxClicks ?? template?.maxClicksDefault ?? 0,
      expiresAt,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      placement: params.placement,
      campaignId: params.campaignId,
      affiliateParams,
    };

    const [deepLink] = await this.db
      .insert(generatedDeepLinks)
      .values(linkData)
      .returning();

    return {
      deepLink,
      urls: {
        ...urls,
        shortLink: this.buildShortLink(shortCode),
      },
    };
  }

  /**
   * Generate a batch of deep links
   */
  async generateBatchDeepLinks(
    params: DeepLinkGenerationParams[]
  ): Promise<Array<{ deepLink: GeneratedDeepLink; urls: PlatformDeepLinks }>> {
    const results: Array<{ deepLink: GeneratedDeepLink; urls: PlatformDeepLinks }> = [];

    for (const linkParams of params) {
      try {
        const result = await this.generateDeepLink(linkParams);
        results.push(result);
      } catch (error) {
        logError(error instanceof Error ? error : new Error(String(error)), {
          componentName: 'DeepLinkService',
          userAction: 'generateBatchDeepLinks',
          metadata: { partnerId: linkParams.partnerId, itemId: linkParams.itemId },
        });
        // Continue with other links even if one fails
      }
    }

    return results;
  }

  // ============================================
  // Link Resolution & Click Tracking
  // ============================================

  /**
   * Resolve a short code to full URLs
   */
  async resolveShortCode(
    shortCode: string
  ): Promise<{ deepLink: GeneratedDeepLink; urls: PlatformDeepLinks } | null> {
    const deepLink = await this.db.query.generatedDeepLinks.findFirst({
      where: eq(generatedDeepLinks.shortCode, shortCode),
    });

    if (!deepLink) {
      return null;
    }

    // Check if link is expired or exhausted
    if (deepLink.status !== 'active') {
      return null;
    }

    // Check expiration
    if (deepLink.expiresAt && new Date() > deepLink.expiresAt) {
      // Mark as expired
      await this.db
        .update(generatedDeepLinks)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(generatedDeepLinks.id, deepLink.id));
      return null;
    }

    // Check max clicks
    const maxClicks = deepLink.maxClicks ?? 0;
    const clickCount = deepLink.clickCount ?? 0;
    if (maxClicks > 0 && clickCount >= maxClicks) {
      // Mark as exhausted
      await this.db
        .update(generatedDeepLinks)
        .set({ status: 'exhausted', updatedAt: new Date() })
        .where(eq(generatedDeepLinks.id, deepLink.id));
      return null;
    }

    // Validate stored URLs are still allowed (defense-in-depth)
    const webValidation = validateRedirectUrl(deepLink.webUrl);
    if (!webValidation.valid) {
      logWarning('Stored deep link URL failed domain validation', {
        componentName: 'DeepLinkService',
        userAction: 'resolveShortCode',
        metadata: { shortCode, webUrl: deepLink.webUrl, error: webValidation.error },
      });
      return null;
    }

    return {
      deepLink,
      urls: {
        web: deepLink.webUrl,
        ios: deepLink.iosUrl || undefined,
        android: deepLink.androidUrl || undefined,
        shortLink: this.buildShortLink(shortCode),
      },
    };
  }

  /**
   * Track a click on a deep link
   */
  async trackClick(params: DeepLinkClickParams): Promise<DeepLinkClick | null> {
    const resolved = await this.resolveShortCode(params.shortCode);

    if (!resolved) {
      logWarning('Deep link not found or expired', {
        componentName: 'DeepLinkService',
        userAction: 'trackClick',
        metadata: { shortCode: params.shortCode },
      });
      return null;
    }

    const { deepLink } = resolved;

    // Determine which URL was resolved based on platform
    let resolvedUrl = deepLink.webUrl;
    if (params.platform === 'ios' && deepLink.iosUrl) {
      resolvedUrl = deepLink.iosUrl;
    } else if (params.platform === 'android' && deepLink.androidUrl) {
      resolvedUrl = deepLink.androidUrl;
    }

    // Create click record
    const [click] = await this.db
      .insert(deepLinkClicks)
      .values({
        deepLinkId: deepLink.id,
        platform: params.platform,
        resolvedUrl,
        deviceType: params.deviceType,
        userAgent: params.userAgent,
        ipCountry: params.ipCountry,
        referrer: params.referrer,
        isAppInstalled: params.isAppInstalled,
      })
      .returning();

    // Update click count on deep link
    await this.db
      .update(generatedDeepLinks)
      .set({
        clickCount: sql`${generatedDeepLinks.clickCount} + 1`,
        lastClickedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(generatedDeepLinks.id, deepLink.id));

    // Also track in the main link_clicks table for integration analytics
    await this.db.insert(linkClicks).values({
      userId: deepLink.userId,
      partnerId: deepLink.partnerId,
      sourceType: deepLink.sourceType || 'deep_link',
      sourceId: deepLink.sourceId,
      placement: deepLink.placement,
      targetUrl: resolvedUrl,
      affiliateParams: deepLink.affiliateParams as Record<string, string> | undefined,
      deviceType: params.deviceType,
      userAgent: params.userAgent,
      ipCountry: params.ipCountry,
    });

    return click;
  }

  /**
   * Record a conversion for a deep link click
   */
  async recordConversion(
    clickId: string,
    conversionId: string,
    conversionValue: number
  ): Promise<DeepLinkClick | null> {
    const [updated] = await this.db
      .update(deepLinkClicks)
      .set({
        conversionId,
        conversionValue,
        convertedAt: new Date(),
      })
      .where(eq(deepLinkClicks.id, clickId))
      .returning();

    return updated || null;
  }

  // ============================================
  // Link Expiration & Refresh
  // ============================================

  /**
   * Refresh an expiring or expired link
   */
  async refreshLink(
    linkId: string,
    newExpirationHours?: number
  ): Promise<GeneratedDeepLink | null> {
    const deepLink = await this.db.query.generatedDeepLinks.findFirst({
      where: eq(generatedDeepLinks.id, linkId),
    });

    if (!deepLink) {
      return null;
    }

    // Can only refresh active or expired links
    if (deepLink.status === 'revoked' || deepLink.status === 'exhausted') {
      return null;
    }

    // Get template for default expiration
    let expirationHours = newExpirationHours;
    if (!expirationHours && deepLink.templateId) {
      const template = await this.getTemplate(deepLink.templateId);
      expirationHours = template?.defaultExpirationHours || 24;
    }
    expirationHours = expirationHours || 24;

    const newExpiresAt = new Date(Date.now() + expirationHours * 60 * 60 * 1000);

    const [updated] = await this.db
      .update(generatedDeepLinks)
      .set({
        status: 'active',
        expiresAt: newExpiresAt,
        refreshedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(generatedDeepLinks.id, linkId))
      .returning();

    return updated || null;
  }

  /**
   * Revoke a link (manual expiration)
   */
  async revokeLink(linkId: string): Promise<boolean> {
    const [updated] = await this.db
      .update(generatedDeepLinks)
      .set({
        status: 'revoked',
        updatedAt: new Date(),
      })
      .where(eq(generatedDeepLinks.id, linkId))
      .returning();

    return !!updated;
  }

  /**
   * Get links expiring soon (for proactive refresh)
   */
  async getExpiringLinks(
    userId: string,
    hoursUntilExpiration: number = 24
  ): Promise<GeneratedDeepLink[]> {
    const expirationThreshold = new Date(
      Date.now() + hoursUntilExpiration * 60 * 60 * 1000
    );

    return this.db.query.generatedDeepLinks.findMany({
      where: and(
        eq(generatedDeepLinks.userId, userId),
        eq(generatedDeepLinks.status, 'active'),
        lt(generatedDeepLinks.expiresAt, expirationThreshold)
      ),
      orderBy: [generatedDeepLinks.expiresAt],
    });
  }

  /**
   * Process expired links (batch cleanup)
   */
  async processExpiredLinks(): Promise<number> {
    const now = new Date();

    const result = await this.db
      .update(generatedDeepLinks)
      .set({
        status: 'expired',
        updatedAt: now,
      })
      .where(
        and(
          eq(generatedDeepLinks.status, 'active'),
          lt(generatedDeepLinks.expiresAt, now)
        )
      )
      .returning();

    return result.length;
  }

  // ============================================
  // Mobile Deep Link Support
  // ============================================

  /**
   * Get the appropriate URL for a platform
   */
  getPlatformUrl(
    deepLink: GeneratedDeepLink,
    platform: DeepLinkPlatform
  ): string {
    switch (platform) {
      case 'ios':
        return deepLink.iosUrl || deepLink.webUrl;
      case 'android':
        return deepLink.androidUrl || deepLink.webUrl;
      default:
        return deepLink.webUrl;
    }
  }

  /**
   * Detect platform from user agent
   */
  detectPlatform(userAgent: string): DeepLinkPlatform {
    const ua = userAgent.toLowerCase();

    if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) {
      return 'ios';
    }

    if (ua.includes('android')) {
      return 'android';
    }

    return 'web';
  }

  // ============================================
  // Analytics
  // ============================================

  /**
   * Get analytics for a user's deep links
   */
  async getUserAnalytics(
    userId: string,
    options?: { startDate?: Date; endDate?: Date }
  ): Promise<DeepLinkAnalytics> {
    const conditions = [eq(generatedDeepLinks.userId, userId)];

    if (options?.startDate) {
      conditions.push(gte(generatedDeepLinks.createdAt, options.startDate));
    }
    if (options?.endDate) {
      conditions.push(lt(generatedDeepLinks.createdAt, options.endDate));
    }

    const links = await this.db
      .select({
        total: sql<number>`count(*)`,
        active: sql<number>`count(*) filter (where ${generatedDeepLinks.status} = 'active')`,
        totalClicks: sql<number>`coalesce(sum(${generatedDeepLinks.clickCount}), 0)`,
      })
      .from(generatedDeepLinks)
      .where(and(...conditions));

    const linkStats = links[0] || { total: 0, active: 0, totalClicks: 0 };

    // Get click breakdown by platform
    const clickStats = await this.db
      .select({
        platform: deepLinkClicks.platform,
        count: sql<number>`count(*)`,
        conversions: sql<number>`count(${deepLinkClicks.conversionId})`,
      })
      .from(deepLinkClicks)
      .innerJoin(
        generatedDeepLinks,
        eq(deepLinkClicks.deepLinkId, generatedDeepLinks.id)
      )
      .where(and(...conditions))
      .groupBy(deepLinkClicks.platform);

    const clicksByPlatform = { web: 0, ios: 0, android: 0 };
    let totalConversions = 0;

    for (const stat of clickStats) {
      if (stat.platform === 'web' || stat.platform === 'universal') {
        clicksByPlatform.web += Number(stat.count);
      } else if (stat.platform === 'ios') {
        clicksByPlatform.ios += Number(stat.count);
      } else if (stat.platform === 'android') {
        clicksByPlatform.android += Number(stat.count);
      }
      totalConversions += Number(stat.conversions);
    }

    const totalClicks = Number(linkStats.totalClicks);

    return {
      totalLinks: Number(linkStats.total),
      activeLinks: Number(linkStats.active),
      totalClicks,
      uniqueLinks: Number(linkStats.total),
      conversionCount: totalConversions,
      conversionRate: totalClicks > 0 ? totalConversions / totalClicks : 0,
      clicksByPlatform,
    };
  }

  /**
   * Get analytics for a specific partner
   */
  async getPartnerAnalytics(
    partnerId: string,
    options?: { startDate?: Date; endDate?: Date }
  ): Promise<DeepLinkAnalytics> {
    const conditions = [eq(generatedDeepLinks.partnerId, partnerId)];

    if (options?.startDate) {
      conditions.push(gte(generatedDeepLinks.createdAt, options.startDate));
    }
    if (options?.endDate) {
      conditions.push(lt(generatedDeepLinks.createdAt, options.endDate));
    }

    const links = await this.db
      .select({
        total: sql<number>`count(*)`,
        active: sql<number>`count(*) filter (where ${generatedDeepLinks.status} = 'active')`,
        totalClicks: sql<number>`coalesce(sum(${generatedDeepLinks.clickCount}), 0)`,
      })
      .from(generatedDeepLinks)
      .where(and(...conditions));

    const linkStats = links[0] || { total: 0, active: 0, totalClicks: 0 };

    // Get click breakdown by platform
    const clickStats = await this.db
      .select({
        platform: deepLinkClicks.platform,
        count: sql<number>`count(*)`,
        conversions: sql<number>`count(${deepLinkClicks.conversionId})`,
      })
      .from(deepLinkClicks)
      .innerJoin(
        generatedDeepLinks,
        eq(deepLinkClicks.deepLinkId, generatedDeepLinks.id)
      )
      .where(and(...conditions))
      .groupBy(deepLinkClicks.platform);

    const clicksByPlatform = { web: 0, ios: 0, android: 0 };
    let totalConversions = 0;

    for (const stat of clickStats) {
      if (stat.platform === 'web' || stat.platform === 'universal') {
        clicksByPlatform.web += Number(stat.count);
      } else if (stat.platform === 'ios') {
        clicksByPlatform.ios += Number(stat.count);
      } else if (stat.platform === 'android') {
        clicksByPlatform.android += Number(stat.count);
      }
      totalConversions += Number(stat.conversions);
    }

    const totalClicks = Number(linkStats.totalClicks);

    return {
      totalLinks: Number(linkStats.total),
      activeLinks: Number(linkStats.active),
      totalClicks,
      uniqueLinks: Number(linkStats.total),
      conversionCount: totalConversions,
      conversionRate: totalClicks > 0 ? totalConversions / totalClicks : 0,
      clicksByPlatform,
    };
  }

  /**
   * Get user's generated links
   */
  async getUserLinks(
    userId: string,
    options?: { status?: DeepLinkStatus; limit?: number; offset?: number }
  ): Promise<GeneratedDeepLink[]> {
    const conditions = [eq(generatedDeepLinks.userId, userId)];

    if (options?.status) {
      conditions.push(eq(generatedDeepLinks.status, options.status));
    }

    let query = this.db
      .select()
      .from(generatedDeepLinks)
      .where(and(...conditions))
      .orderBy(desc(generatedDeepLinks.createdAt));

    if (options?.limit) {
      query = query.limit(options.limit) as typeof query;
    }

    if (options?.offset) {
      query = query.offset(options.offset) as typeof query;
    }

    return query;
  }

  // ============================================
  // Internal Utilities
  // ============================================

  /**
   * Generate a unique short code
   */
  private generateShortCode(): string {
    let code = '';
    for (let i = 0; i < SHORT_CODE_LENGTH; i++) {
      code += SHORT_CODE_CHARS.charAt(
        Math.floor(Math.random() * SHORT_CODE_CHARS.length)
      );
    }
    return code;
  }

  /**
   * Build the short link URL
   */
  private buildShortLink(shortCode: string): string {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://possessions.app';
    return `${baseUrl}/go/${shortCode}`;
  }

  /**
   * Build URLs from template and context
   */
  private buildUrls(params: {
    partner: Partner;
    template: PartnerDeepLinkTemplate | null;
    inventoryContext?: DeepLinkGenerationParams['inventoryContext'];
    customParams?: Record<string, string>;
    shortCode: string;
  }): { web: string; ios?: string; android?: string } {
    const { partner, template, inventoryContext, customParams, shortCode } = params;

    // Build parameter values for template substitution
    const paramValues: Record<string, string> = {
      trackingId: shortCode,
      affiliateId: partner.affiliateId || '',
      ...customParams,
    };

    if (inventoryContext) {
      if (inventoryContext.itemName) {
        paramValues.itemName = encodeURIComponent(inventoryContext.itemName);
      }
      if (inventoryContext.category) {
        paramValues.category = encodeURIComponent(inventoryContext.category);
      }
      if (inventoryContext.value !== undefined) {
        paramValues.value = String(inventoryContext.value);
      }
      if (inventoryContext.quantity !== undefined) {
        paramValues.quantity = String(inventoryContext.quantity);
      }
    }

    // Build web URL
    let webUrl = template?.webUrlTemplate || partner.websiteUrl || '';
    webUrl = this.substituteTemplate(webUrl, paramValues);

    // Validate web URL domain is whitelisted
    if (webUrl) {
      const webValidation = validateRedirectUrl(webUrl);
      if (!webValidation.valid) {
        throw new Error(`Web URL validation failed: ${webValidation.error}`);
      }
    }

    // Build iOS URL
    let iosUrl: string | undefined;
    if (template?.iosUrlTemplate) {
      iosUrl = this.substituteTemplate(template.iosUrlTemplate, paramValues);
      // Validate iOS URL domain is whitelisted (only for http/https URLs)
      // Native app schemes (e.g., partnerapp://) don't need web redirect validation
      if (iosUrl.startsWith('http://') || iosUrl.startsWith('https://')) {
        const iosValidation = validateRedirectUrl(iosUrl);
        if (!iosValidation.valid) {
          throw new Error(`iOS URL validation failed: ${iosValidation.error}`);
        }
      }
    }

    // Build Android URL
    let androidUrl: string | undefined;
    if (template?.androidUrlTemplate) {
      androidUrl = this.substituteTemplate(template.androidUrlTemplate, paramValues);
      // Validate Android URL domain is whitelisted (only for http/https URLs)
      // Intent URLs (e.g., intent://) and native schemes don't need web redirect validation
      if (androidUrl.startsWith('http://') || androidUrl.startsWith('https://')) {
        const androidValidation = validateRedirectUrl(androidUrl);
        if (!androidValidation.valid) {
          throw new Error(`Android URL validation failed: ${androidValidation.error}`);
        }
      }
    }

    return { web: webUrl, ios: iosUrl, android: androidUrl };
  }

  /**
   * Substitute template placeholders with values
   */
  private substituteTemplate(
    template: string,
    values: Record<string, string>
  ): string {
    let result = template;

    for (const [key, value] of Object.entries(values)) {
      result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
    }

    // Remove any remaining unsubstituted placeholders
    result = result.replace(/\{\{[^}]+\}\}/g, '');

    return result;
  }

  /**
   * Execute with retry and backoff for external operations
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
}
