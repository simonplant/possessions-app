import { DeepLinkService } from '../../deep-link';

/**
 * Unit tests for DeepLinkService
 * INTEG-002: Deep linking service - Generate tracked links to partners
 */

// Configure allowed redirect domains for tests
process.env.ALLOWED_REDIRECT_DOMAINS = 'partner.example.com';

// Mock database
const mockDb = {
  query: {
    partners: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    partnerDeepLinkTemplates: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    generatedDeepLinks: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    items: {
      findFirst: jest.fn(),
    },
  },
  insert: jest.fn(),
  update: jest.fn(),
  select: jest.fn(),
};

// Mock partner data
const mockPartner = {
  id: 'partner-1',
  name: 'Test Partner',
  slug: 'test-partner',
  type: 'affiliate',
  status: 'active',
  affiliateId: 'aff-123',
  websiteUrl: 'https://partner.example.com',
  rateLimitPerMinute: 60,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Mock template data
const mockTemplate = {
  id: 'template-1',
  partnerId: 'partner-1',
  name: 'Product Search',
  description: 'Search for products',
  webUrlTemplate: 'https://partner.example.com/search?q={{itemName}}&ref={{trackingId}}',
  iosUrlTemplate: 'partnerapp://search?q={{itemName}}&ref={{trackingId}}',
  androidUrlTemplate: 'intent://search?q={{itemName}}#Intent;scheme=partnerapp;end',
  iosAppId: '123456789',
  iosFallbackUrl: 'https://partner.example.com/app',
  androidPackageName: 'com.partner.app',
  androidFallbackUrl: 'https://partner.example.com/app',
  supportedParams: ['itemName', 'category', 'value'],
  requiresInventoryContext: true,
  defaultExpirationHours: 24,
  maxClicksDefault: 0,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Mock generated deep link
const mockDeepLink = {
  id: 'link-1',
  shortCode: 'abc123xyz0',
  userId: 'user-1',
  partnerId: 'partner-1',
  templateId: 'template-1',
  webUrl: 'https://partner.example.com/search?q=Camera&ref=abc123xyz0',
  iosUrl: 'partnerapp://search?q=Camera&ref=abc123xyz0',
  androidUrl: 'intent://search?q=Camera#Intent;scheme=partnerapp;end',
  status: 'active',
  itemId: 'item-1',
  inventoryContext: {
    itemName: 'Camera',
    category: 'Electronics',
    value: 500,
  },
  clickCount: 0,
  maxClicks: 0,
  lastClickedAt: null,
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  refreshedAt: null,
  sourceType: 'item_detail',
  sourceId: 'item-1',
  placement: 'product_card',
  campaignId: null,
  affiliateParams: { affiliate_id: 'aff-123', tracking_id: 'abc123xyz0' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

// Mock item data
const mockItem = {
  id: 'item-1',
  userId: 'user-1',
  name: 'Camera',
  category: 'Electronics',
  subCategory: 'Cameras',
  value: '500',
  quantity: '1',
  dimensions: { length: 10, width: 8, height: 6, unit: 'cm' },
  weight: { value: 500, unit: 'g' },
};

describe('DeepLinkService', () => {
  let service: DeepLinkService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DeepLinkService(mockDb as never);
  });

  // ============================================
  // Template Management Tests
  // ============================================

  describe('createTemplate', () => {
    it('creates a template successfully', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockTemplate]),
        }),
      });

      const result = await service.createTemplate({
        partnerId: 'partner-1',
        name: 'Product Search',
        webUrlTemplate: 'https://partner.example.com/search?q={{itemName}}',
      });

      expect(result).toEqual(mockTemplate);
      expect(mockDb.query.partners.findFirst).toHaveBeenCalled();
    });

    it('throws error when partner not found', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(null);

      await expect(
        service.createTemplate({
          partnerId: 'invalid-partner',
          name: 'Test',
          webUrlTemplate: 'https://example.com',
        })
      ).rejects.toThrow('Partner not found: invalid-partner');
    });
  });

  describe('getPartnerTemplates', () => {
    it('returns templates for a partner', async () => {
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);

      const result = await service.getPartnerTemplates('partner-1');

      expect(result).toEqual([mockTemplate]);
      expect(mockDb.query.partnerDeepLinkTemplates.findMany).toHaveBeenCalled();
    });

    it('returns empty array when no templates exist', async () => {
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([]);

      const result = await service.getPartnerTemplates('partner-1');

      expect(result).toEqual([]);
    });
  });

  describe('getTemplate', () => {
    it('returns a specific template', async () => {
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(mockTemplate);

      const result = await service.getTemplate('template-1');

      expect(result).toEqual(mockTemplate);
    });

    it('returns null when template not found', async () => {
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(null);

      const result = await service.getTemplate('invalid-template');

      expect(result).toBeNull();
    });
  });

  describe('updateTemplate', () => {
    it('updates a template successfully', async () => {
      const updatedTemplate = { ...mockTemplate, name: 'Updated Name' };
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updatedTemplate]),
          }),
        }),
      });

      const result = await service.updateTemplate('template-1', { name: 'Updated Name' });

      expect(result?.name).toBe('Updated Name');
    });

    it('returns null when template not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.updateTemplate('invalid-template', { name: 'Test' });

      expect(result).toBeNull();
    });
  });

  describe('deactivateTemplate', () => {
    it('deactivates a template successfully', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ ...mockTemplate, isActive: false }]),
          }),
        }),
      });

      const result = await service.deactivateTemplate('template-1');

      expect(result).toBe(true);
    });

    it('returns false when template not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.deactivateTemplate('invalid-template');

      expect(result).toBe(false);
    });
  });

  // ============================================
  // Deep Link Generation Tests
  // ============================================

  describe('generateDeepLink', () => {
    it('generates a deep link successfully', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(mockTemplate);
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockDeepLink]),
        }),
      });

      const result = await service.generateDeepLink({
        partnerId: 'partner-1',
        userId: 'user-1',
        itemId: 'item-1',
        sourceType: 'item_detail',
      });

      expect(result.deepLink).toBeDefined();
      expect(result.urls).toBeDefined();
      expect(result.urls.web).toBeDefined();
      expect(result.urls.shortLink).toBeDefined();
    });

    it('throws error when partner not found', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(null);

      await expect(
        service.generateDeepLink({
          partnerId: 'invalid-partner',
          userId: 'user-1',
        })
      ).rejects.toThrow('Partner not found or inactive: invalid-partner');
    });

    it('throws error when partner is inactive', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue({ ...mockPartner, status: 'inactive' });

      await expect(
        service.generateDeepLink({
          partnerId: 'partner-1',
          userId: 'user-1',
        })
      ).rejects.toThrow('Partner not found or inactive: partner-1');
    });

    it('throws error when template not found', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(null);

      await expect(
        service.generateDeepLink({
          partnerId: 'partner-1',
          templateId: 'invalid-template',
          userId: 'user-1',
        })
      ).rejects.toThrow('Template not found or inactive: invalid-template');
    });

    it('uses inventory context from item when provided', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);
      mockDb.query.items.findFirst.mockResolvedValue(mockItem);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockDeepLink]),
        }),
      });

      const result = await service.generateDeepLink({
        partnerId: 'partner-1',
        userId: 'user-1',
        itemId: 'item-1',
      });

      expect(result.deepLink).toBeDefined();
    });

    it('uses provided inventory context over item lookup', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockDeepLink]),
        }),
      });

      const customContext = {
        itemName: 'Custom Item',
        category: 'Custom Category',
        value: 1000,
      };

      const result = await service.generateDeepLink({
        partnerId: 'partner-1',
        userId: 'user-1',
        inventoryContext: customContext,
      });

      expect(result.deepLink).toBeDefined();
      // Item lookup should not be called when context is provided
      expect(mockDb.query.items.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('generateBatchDeepLinks', () => {
    it('generates multiple deep links', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockDeepLink]),
        }),
      });

      const params = [
        { partnerId: 'partner-1', userId: 'user-1' },
        { partnerId: 'partner-1', userId: 'user-1' },
      ];

      const results = await service.generateBatchDeepLinks(params);

      expect(results).toHaveLength(2);
    });

    it('continues with remaining links when one fails', async () => {
      mockDb.query.partners.findFirst
        .mockResolvedValueOnce(null) // First will fail
        .mockResolvedValueOnce(mockPartner); // Second will succeed

      mockDb.query.partnerDeepLinkTemplates.findMany.mockResolvedValue([mockTemplate]);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockDeepLink]),
        }),
      });

      const params = [
        { partnerId: 'invalid-partner', userId: 'user-1' },
        { partnerId: 'partner-1', userId: 'user-1' },
      ];

      const results = await service.generateBatchDeepLinks(params);

      // Should have one successful result
      expect(results).toHaveLength(1);
    });
  });

  // ============================================
  // Link Resolution & Click Tracking Tests
  // ============================================

  describe('resolveShortCode', () => {
    it('resolves an active link', async () => {
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(mockDeepLink);

      const result = await service.resolveShortCode('abc123xyz0');

      expect(result).toBeDefined();
      expect(result?.deepLink.shortCode).toBe('abc123xyz0');
    });

    it('returns null for non-existent link', async () => {
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(null);

      const result = await service.resolveShortCode('invalid');

      expect(result).toBeNull();
    });

    it('returns null for expired link and marks it expired', async () => {
      const expiredLink = {
        ...mockDeepLink,
        expiresAt: new Date(Date.now() - 1000), // Expired
      };
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(expiredLink);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const result = await service.resolveShortCode('abc123xyz0');

      expect(result).toBeNull();
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('returns null for exhausted link and marks it exhausted', async () => {
      const exhaustedLink = {
        ...mockDeepLink,
        maxClicks: 10,
        clickCount: 10, // Max reached
      };
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(exhaustedLink);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const result = await service.resolveShortCode('abc123xyz0');

      expect(result).toBeNull();
    });

    it('returns null for revoked link', async () => {
      const revokedLink = { ...mockDeepLink, status: 'revoked' };
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(revokedLink);

      const result = await service.resolveShortCode('abc123xyz0');

      expect(result).toBeNull();
    });
  });

  describe('trackClick', () => {
    it('tracks a click successfully', async () => {
      const mockClick = {
        id: 'click-1',
        deepLinkId: 'link-1',
        platform: 'web',
        resolvedUrl: mockDeepLink.webUrl,
        clickedAt: new Date(),
      };

      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(mockDeepLink);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockClick]),
        }),
      });
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const result = await service.trackClick({
        shortCode: 'abc123xyz0',
        platform: 'web',
        deviceType: 'desktop',
        userAgent: 'Mozilla/5.0',
      });

      expect(result).toBeDefined();
      expect(result?.platform).toBe('web');
    });

    it('returns null for invalid short code', async () => {
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(null);

      const result = await service.trackClick({
        shortCode: 'invalid',
        platform: 'web',
      });

      expect(result).toBeNull();
    });

    it('tracks iOS platform clicks', async () => {
      const mockClick = {
        id: 'click-1',
        deepLinkId: 'link-1',
        platform: 'ios',
        resolvedUrl: mockDeepLink.iosUrl,
        clickedAt: new Date(),
      };

      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(mockDeepLink);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockClick]),
        }),
      });
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const result = await service.trackClick({
        shortCode: 'abc123xyz0',
        platform: 'ios',
        isAppInstalled: true,
      });

      expect(result?.platform).toBe('ios');
    });

    it('tracks Android platform clicks', async () => {
      const mockClick = {
        id: 'click-1',
        deepLinkId: 'link-1',
        platform: 'android',
        resolvedUrl: mockDeepLink.androidUrl,
        clickedAt: new Date(),
      };

      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(mockDeepLink);
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockClick]),
        }),
      });
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      const result = await service.trackClick({
        shortCode: 'abc123xyz0',
        platform: 'android',
      });

      expect(result?.platform).toBe('android');
    });
  });

  describe('recordConversion', () => {
    it('records a conversion successfully', async () => {
      const convertedClick = {
        id: 'click-1',
        conversionId: 'conv-123',
        conversionValue: 100,
        convertedAt: new Date(),
      };

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([convertedClick]),
          }),
        }),
      });

      const result = await service.recordConversion('click-1', 'conv-123', 100);

      expect(result?.conversionId).toBe('conv-123');
      expect(result?.conversionValue).toBe(100);
    });

    it('returns null when click not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.recordConversion('invalid-click', 'conv-123', 100);

      expect(result).toBeNull();
    });
  });

  // ============================================
  // Link Expiration & Refresh Tests
  // ============================================

  describe('refreshLink', () => {
    it('refreshes an active link', async () => {
      const refreshedLink = {
        ...mockDeepLink,
        status: 'active',
        refreshedAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      };

      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(mockDeepLink);
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(mockTemplate);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([refreshedLink]),
          }),
        }),
      });

      const result = await service.refreshLink('link-1', 48);

      expect(result?.status).toBe('active');
      expect(result?.refreshedAt).toBeDefined();
    });

    it('refreshes an expired link', async () => {
      const expiredLink = {
        ...mockDeepLink,
        status: 'expired',
        expiresAt: new Date(Date.now() - 1000),
      };

      const refreshedLink = {
        ...expiredLink,
        status: 'active',
        refreshedAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };

      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(expiredLink);
      mockDb.query.partnerDeepLinkTemplates.findFirst.mockResolvedValue(mockTemplate);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([refreshedLink]),
          }),
        }),
      });

      const result = await service.refreshLink('link-1');

      expect(result?.status).toBe('active');
    });

    it('returns null for revoked link', async () => {
      const revokedLink = { ...mockDeepLink, status: 'revoked' };
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(revokedLink);

      const result = await service.refreshLink('link-1');

      expect(result).toBeNull();
    });

    it('returns null for exhausted link', async () => {
      const exhaustedLink = { ...mockDeepLink, status: 'exhausted' };
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(exhaustedLink);

      const result = await service.refreshLink('link-1');

      expect(result).toBeNull();
    });

    it('returns null when link not found', async () => {
      mockDb.query.generatedDeepLinks.findFirst.mockResolvedValue(null);

      const result = await service.refreshLink('invalid-link');

      expect(result).toBeNull();
    });
  });

  describe('revokeLink', () => {
    it('revokes a link successfully', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ ...mockDeepLink, status: 'revoked' }]),
          }),
        }),
      });

      const result = await service.revokeLink('link-1');

      expect(result).toBe(true);
    });

    it('returns false when link not found', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.revokeLink('invalid-link');

      expect(result).toBe(false);
    });
  });

  describe('getExpiringLinks', () => {
    it('returns links expiring within threshold', async () => {
      const expiringLinks = [
        { ...mockDeepLink, expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000) },
      ];

      mockDb.query.generatedDeepLinks.findMany.mockResolvedValue(expiringLinks);

      const result = await service.getExpiringLinks('user-1', 24);

      expect(result).toHaveLength(1);
    });

    it('returns empty array when no expiring links', async () => {
      mockDb.query.generatedDeepLinks.findMany.mockResolvedValue([]);

      const result = await service.getExpiringLinks('user-1', 24);

      expect(result).toEqual([]);
    });
  });

  describe('processExpiredLinks', () => {
    it('marks expired links as expired', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([mockDeepLink, mockDeepLink]),
          }),
        }),
      });

      const result = await service.processExpiredLinks();

      expect(result).toBe(2);
    });

    it('returns zero when no expired links', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      const result = await service.processExpiredLinks();

      expect(result).toBe(0);
    });
  });

  // ============================================
  // Mobile Deep Link Tests
  // ============================================

  describe('getPlatformUrl', () => {
    it('returns iOS URL for iOS platform', () => {
      const result = service.getPlatformUrl(mockDeepLink as never, 'ios');

      expect(result).toBe(mockDeepLink.iosUrl);
    });

    it('returns Android URL for Android platform', () => {
      const result = service.getPlatformUrl(mockDeepLink as never, 'android');

      expect(result).toBe(mockDeepLink.androidUrl);
    });

    it('returns web URL for web platform', () => {
      const result = service.getPlatformUrl(mockDeepLink as never, 'web');

      expect(result).toBe(mockDeepLink.webUrl);
    });

    it('falls back to web URL when platform URL not available', () => {
      const linkWithoutIos = { ...mockDeepLink, iosUrl: null };

      const result = service.getPlatformUrl(linkWithoutIos as never, 'ios');

      expect(result).toBe(mockDeepLink.webUrl);
    });
  });

  describe('detectPlatform', () => {
    it('detects iOS from iPhone user agent', () => {
      const result = service.detectPlatform(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)'
      );

      expect(result).toBe('ios');
    });

    it('detects iOS from iPad user agent', () => {
      const result = service.detectPlatform('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)');

      expect(result).toBe('ios');
    });

    it('detects Android from Android user agent', () => {
      const result = service.detectPlatform(
        'Mozilla/5.0 (Linux; Android 13; Pixel 7 Pro)'
      );

      expect(result).toBe('android');
    });

    it('returns web for desktop user agent', () => {
      const result = service.detectPlatform(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      );

      expect(result).toBe('web');
    });

    it('returns web for empty user agent', () => {
      const result = service.detectPlatform('');

      expect(result).toBe('web');
    });
  });

  // ============================================
  // Analytics Tests
  // ============================================

  describe('getUserAnalytics', () => {
    it('returns analytics for user', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { total: 10, active: 8, totalClicks: 50 },
          ]),
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue([
                { platform: 'web', count: 30, conversions: 5 },
                { platform: 'ios', count: 15, conversions: 2 },
                { platform: 'android', count: 5, conversions: 1 },
              ]),
            }),
          }),
        }),
      });

      const result = await service.getUserAnalytics('user-1');

      expect(result.totalLinks).toBe(10);
      expect(result.activeLinks).toBe(8);
      expect(result.totalClicks).toBe(50);
      expect(result.clicksByPlatform.web).toBe(30);
      expect(result.clicksByPlatform.ios).toBe(15);
      expect(result.clicksByPlatform.android).toBe(5);
    });

    it('returns zero values when no data', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: 0, active: 0, totalClicks: 0 }]),
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });

      const result = await service.getUserAnalytics('user-1');

      expect(result.totalLinks).toBe(0);
      expect(result.activeLinks).toBe(0);
      expect(result.totalClicks).toBe(0);
      expect(result.conversionRate).toBe(0);
    });
  });

  describe('getUserLinks', () => {
    it('returns user links', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([mockDeepLink]),
          }),
        }),
      });

      const result = await service.getUserLinks('user-1');

      expect(result).toHaveLength(1);
    });

    it('filters by status', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([mockDeepLink]),
          }),
        }),
      });

      await service.getUserLinks('user-1', { status: 'active' });

      expect(mockDb.select).toHaveBeenCalled();
    });

    it('applies pagination', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockReturnValue({
              limit: jest.fn().mockReturnValue({
                offset: jest.fn().mockResolvedValue([mockDeepLink]),
              }),
            }),
          }),
        }),
      });

      await service.getUserLinks('user-1', { limit: 10, offset: 5 });

      expect(mockDb.select).toHaveBeenCalled();
    });
  });

  // ============================================
  // Retry Logic Tests
  // ============================================

  describe('executeWithRetry', () => {
    it('succeeds on first attempt', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      const result = await service.executeWithRetry(operation);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('retries on failure and succeeds', async () => {
      const operation = jest
        .fn()
        .mockRejectedValueOnce(new Error('Failed'))
        .mockResolvedValueOnce('success');

      const result = await service.executeWithRetry(operation, {
        maxRetries: 3,
        baseDelayMs: 10,
        maxDelayMs: 100,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('throws after max retries', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Persistent failure'));

      await expect(
        service.executeWithRetry(operation, {
          maxRetries: 2,
          baseDelayMs: 10,
          maxDelayMs: 50,
        })
      ).rejects.toThrow('Persistent failure');

      expect(operation).toHaveBeenCalledTimes(2);
    });
  });
});
