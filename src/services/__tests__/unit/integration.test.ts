/**
 * Integration Service Unit Tests
 * INTEG-001: Integration framework - Base architecture for partner connections
 *
 * Tests cover:
 * - Partner management (CRUD, status updates)
 * - User integration preferences
 * - Affiliate link tracking with attribution
 * - A/B testing framework (variant assignment, results)
 * - Analytics aggregation
 * - Rate limiting and retry with backoff
 */

// Configure allowed redirect domains for tests (SEC-007)
process.env.ALLOWED_REDIRECT_DOMAINS = 'amazon.com,example.com';

import { IntegrationService } from '@/services/integration';
import type { Partner, AbVariant, PartnerType } from '@/db/schema';

// Mock database - needs full chain support
const mockReturning = jest.fn();
const mockWhere = jest.fn().mockReturnValue({ returning: mockReturning });
const mockSet = jest.fn().mockReturnValue({ where: mockWhere });
const mockUpdateFn = jest.fn().mockReturnValue({ set: mockSet });
const mockValuesFn = jest.fn().mockReturnValue({ returning: mockReturning });
const mockInsertFn = jest.fn().mockReturnValue({ values: mockValuesFn });
const mockOnConflictDoUpdate = jest.fn();
// mockInsertWithConflict for upsert operations
jest.fn().mockReturnValue({
  values: jest.fn().mockReturnValue({
    onConflictDoUpdate: mockOnConflictDoUpdate,
  }),
});
const mockLimit = jest.fn().mockReturnThis();
const mockOrderBy = jest.fn().mockReturnValue({ limit: mockLimit });
const mockSelectWhere = jest.fn().mockReturnValue({ orderBy: mockOrderBy, where: jest.fn(), limit: mockLimit });
const mockFrom = jest.fn().mockReturnValue({ where: mockSelectWhere, leftJoin: jest.fn().mockReturnValue({ where: jest.fn(), groupBy: jest.fn() }) });
const mockSelectFn = jest.fn().mockReturnValue({ from: mockFrom });

const mockDb = {
  insert: mockInsertFn,
  update: mockUpdateFn,
  select: mockSelectFn,
  query: {
    partners: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    userIntegrationPreferences: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    linkClicks: {
      findMany: jest.fn(),
    },
    abTests: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    abTestAssignments: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  },
};

describe('IntegrationService', () => {
  let service: IntegrationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new IntegrationService(mockDb as never);
  });

  // ============================================
  // Partner Management Tests
  // ============================================
  describe('Partner Management', () => {
    describe('getActivePartners', () => {
      it('should return all active partners', async () => {
        const mockPartners: Partial<Partner>[] = [
          { id: 'partner-1', name: 'Amazon', slug: 'amazon', status: 'active', type: 'affiliate' },
          { id: 'partner-2', name: 'eBay', slug: 'ebay', status: 'active', type: 'marketplace' },
        ];
        mockDb.query.partners.findMany.mockResolvedValue(mockPartners);

        const result = await service.getActivePartners();

        expect(result).toHaveLength(2);
        expect(result[0].name).toBe('Amazon');
        expect(mockDb.query.partners.findMany).toHaveBeenCalled();
      });

      it('should return empty array when no active partners', async () => {
        mockDb.query.partners.findMany.mockResolvedValue([]);

        const result = await service.getActivePartners();

        expect(result).toHaveLength(0);
      });
    });

    describe('getPartnersByType', () => {
      it('should filter partners by type', async () => {
        const mockPartners: Partial<Partner>[] = [
          { id: 'partner-1', name: 'Amazon', type: 'affiliate', status: 'active' },
        ];
        mockDb.query.partners.findMany.mockResolvedValue(mockPartners);

        const result = await service.getPartnersByType('affiliate' as PartnerType);

        expect(result).toHaveLength(1);
        expect(result[0].type).toBe('affiliate');
      });
    });

    describe('getPartner', () => {
      it('should return partner by ID', async () => {
        const mockPartner = { id: 'partner-1', name: 'Amazon', slug: 'amazon' };
        mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);

        const result = await service.getPartner('partner-1');

        expect(result).toEqual(mockPartner);
      });

      it('should return null for non-existent partner', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue(null);

        const result = await service.getPartner('nonexistent');

        expect(result).toBeNull();
      });
    });

    describe('getPartnerBySlug', () => {
      it('should return partner by slug', async () => {
        const mockPartner = { id: 'partner-1', name: 'Amazon', slug: 'amazon' };
        mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);

        const result = await service.getPartnerBySlug('amazon');

        expect(result).toEqual(mockPartner);
      });
    });

    describe('createPartner', () => {
      it('should create a new partner', async () => {
        const newPartner = {
          name: 'New Partner',
          slug: 'new-partner',
          type: 'affiliate' as const,
          status: 'active' as const,
        };
        const createdPartner = { id: 'new-id', ...newPartner };
        mockReturning.mockResolvedValue([createdPartner]);

        const result = await service.createPartner(newPartner);

        expect(result.id).toBe('new-id');
        expect(result.name).toBe('New Partner');
        expect(mockInsertFn).toHaveBeenCalled();
      });
    });

    describe('updatePartner', () => {
      it('should update partner fields', async () => {
        const updatedPartner = { id: 'partner-1', name: 'Updated Name' };
        mockReturning.mockResolvedValue([updatedPartner]);

        const result = await service.updatePartner('partner-1', { name: 'Updated Name' });

        expect(result?.name).toBe('Updated Name');
        expect(mockUpdateFn).toHaveBeenCalled();
      });

      it('should return null for non-existent partner', async () => {
        mockReturning.mockResolvedValue([]);

        const result = await service.updatePartner('nonexistent', { name: 'Updated' });

        expect(result).toBeNull();
      });
    });

    describe('updatePartnerStatus', () => {
      it('should update partner status', async () => {
        const updatedPartner = { id: 'partner-1', status: 'suspended' };
        mockReturning.mockResolvedValue([updatedPartner]);

        const result = await service.updatePartnerStatus('partner-1', 'suspended');

        expect(result?.status).toBe('suspended');
      });
    });
  });

  // ============================================
  // User Preferences Tests
  // ============================================
  describe('User Integration Preferences', () => {
    describe('getUserPreferences', () => {
      it('should return all preferences for user', async () => {
        const mockPrefs = [
          { userId: 'user-1', partnerId: 'partner-1', enabled: true },
          { userId: 'user-1', partnerId: 'partner-2', enabled: false },
        ];
        mockDb.query.userIntegrationPreferences.findMany.mockResolvedValue(mockPrefs);

        const result = await service.getUserPreferences('user-1');

        expect(result).toHaveLength(2);
        expect(result[0].enabled).toBe(true);
        expect(result[1].enabled).toBe(false);
      });
    });

    describe('getUserPartnerPreference', () => {
      it('should return specific partner preference', async () => {
        const mockPref = { userId: 'user-1', partnerId: 'partner-1', enabled: true };
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue(mockPref);

        const result = await service.getUserPartnerPreference('user-1', 'partner-1');

        expect(result?.enabled).toBe(true);
      });

      it('should return null when no preference exists', async () => {
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue(null);

        const result = await service.getUserPartnerPreference('user-1', 'partner-1');

        expect(result).toBeNull();
      });
    });

    describe('setUserPreference', () => {
      it('should create new preference when none exists', async () => {
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue(null);
        const newPref = { id: 'pref-1', userId: 'user-1', partnerId: 'partner-1', enabled: false };
        mockReturning.mockResolvedValue([newPref]);

        const result = await service.setUserPreference('user-1', 'partner-1', false);

        expect(result.enabled).toBe(false);
        expect(mockInsertFn).toHaveBeenCalled();
      });

      it('should update existing preference', async () => {
        const existingPref = { id: 'pref-1', userId: 'user-1', partnerId: 'partner-1', enabled: true };
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue(existingPref);
        const updatedPref = { ...existingPref, enabled: false };
        mockReturning.mockResolvedValue([updatedPref]);

        const result = await service.setUserPreference('user-1', 'partner-1', false);

        expect(result.enabled).toBe(false);
        expect(mockUpdateFn).toHaveBeenCalled();
      });
    });

    describe('isIntegrationEnabled', () => {
      it('should return true when enabled', async () => {
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue({
          enabled: true,
        });

        const result = await service.isIntegrationEnabled('user-1', 'partner-1');

        expect(result).toBe(true);
      });

      it('should return false when disabled', async () => {
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue({
          enabled: false,
        });

        const result = await service.isIntegrationEnabled('user-1', 'partner-1');

        expect(result).toBe(false);
      });

      it('should return true by default when no preference exists', async () => {
        mockDb.query.userIntegrationPreferences.findFirst.mockResolvedValue(null);

        const result = await service.isIntegrationEnabled('user-1', 'partner-1');

        expect(result).toBe(true);
      });
    });
  });

  // ============================================
  // Affiliate Link Tracking Tests
  // ============================================
  describe('Affiliate Link Tracking', () => {
    describe('generateAffiliateLink', () => {
      it('should generate link with affiliate parameters', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue({
          id: 'partner-1',
          status: 'active',
          affiliateId: 'aff123',
        });

        const result = await service.generateAffiliateLink({
          partnerId: 'partner-1',
          targetUrl: 'https://amazon.com/product/123',
          context: { sourceType: 'item_detail', userId: 'user-1' },
        });

        expect(result).toContain('https://amazon.com/product/123');
        expect(result).toContain('affiliate_id=aff123');
        expect(result).toContain('tracking_id=');
      });

      it('should throw error for inactive partner', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue({
          id: 'partner-1',
          status: 'suspended',
        });

        await expect(
          service.generateAffiliateLink({
            partnerId: 'partner-1',
            targetUrl: 'https://example.com',
            context: { sourceType: 'test' },
          })
        ).rejects.toThrow('Partner not found or inactive');
      });

      it('should throw error for non-existent partner', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue(null);

        await expect(
          service.generateAffiliateLink({
            partnerId: 'nonexistent',
            targetUrl: 'https://example.com',
            context: { sourceType: 'test' },
          })
        ).rejects.toThrow('Partner not found or inactive');
      });
    });

    describe('trackClick', () => {
      it('should record click with full context', async () => {
        const mockClick = {
          id: 'click-1',
          partnerId: 'partner-1',
          userId: 'user-1',
          sourceType: 'item_detail',
        };
        mockReturning.mockResolvedValue([mockClick]);
        mockWhere.mockReturnValue({ returning: mockReturning });

        const result = await service.trackClick({
          partnerId: 'partner-1',
          targetUrl: 'https://example.com',
          context: {
            userId: 'user-1',
            sourceType: 'item_detail',
            sourceId: 'item-123',
            placement: 'sidebar',
            deviceType: 'desktop',
          },
        });

        expect(result.id).toBe('click-1');
        expect(mockInsertFn).toHaveBeenCalled();
      });

      it('should update A/B test assignment clicks when applicable', async () => {
        const mockClick = {
          id: 'click-1',
          partnerId: 'partner-1',
          userId: 'user-1',
          abTestId: 'test-1',
          abVariant: 'variant_a',
        };
        mockReturning.mockResolvedValue([mockClick]);

        await service.trackClick({
          partnerId: 'partner-1',
          targetUrl: 'https://example.com',
          context: { userId: 'user-1', sourceType: 'test' },
          abTestId: 'test-1',
          abVariant: 'variant_a',
        });

        // Should update both linkClicks insert and abTestAssignments update
        expect(mockInsertFn).toHaveBeenCalled();
        expect(mockUpdateFn).toHaveBeenCalled();
      });
    });

    describe('recordConversion', () => {
      it('should update click with conversion data', async () => {
        const updatedClick = {
          id: 'click-1',
          conversionId: 'order-123',
          conversionValue: 99.99,
          convertedAt: new Date(),
        };
        mockReturning.mockResolvedValue([updatedClick]);

        const result = await service.recordConversion('click-1', 'order-123', 99.99);

        expect(result?.conversionId).toBe('order-123');
        expect(result?.conversionValue).toBe(99.99);
      });

      it('should return null for non-existent click', async () => {
        mockReturning.mockResolvedValue([]);

        const result = await service.recordConversion('nonexistent', 'order-123', 99.99);

        expect(result).toBeNull();
      });
    });
  });

  // ============================================
  // A/B Testing Framework Tests
  // ============================================
  describe('A/B Testing Framework', () => {
    describe('createAbTest', () => {
      it('should create new A/B test', async () => {
        const newTest = {
          name: 'Button Color Test',
          testType: 'placement',
          targetPlacement: 'item_detail_cta',
          variants: {
            control: { enabled: true, config: {} },
            variant_a: { enabled: true, config: { buttonColor: 'blue' } },
          },
          trafficAllocation: { control: 50, variant_a: 50 },
          primaryMetric: 'click_rate',
          status: 'draft' as const,
        };
        const createdTest = { id: 'test-1', ...newTest };
        mockReturning.mockResolvedValue([createdTest]);

        const result = await service.createAbTest(newTest);

        expect(result.id).toBe('test-1');
        expect(result.name).toBe('Button Color Test');
      });
    });

    describe('getAbTest', () => {
      it('should return test by ID', async () => {
        const mockTest = { id: 'test-1', name: 'Test', status: 'running' };
        mockDb.query.abTests.findFirst.mockResolvedValue(mockTest);

        const result = await service.getAbTest('test-1');

        expect(result?.id).toBe('test-1');
      });

      it('should return null for non-existent test', async () => {
        mockDb.query.abTests.findFirst.mockResolvedValue(null);

        const result = await service.getAbTest('nonexistent');

        expect(result).toBeNull();
      });
    });

    describe('getRunningTests', () => {
      it('should return only running tests', async () => {
        const mockTests = [
          { id: 'test-1', status: 'running' },
          { id: 'test-2', status: 'running' },
        ];
        mockDb.query.abTests.findMany.mockResolvedValue(mockTests);

        const result = await service.getRunningTests();

        expect(result).toHaveLength(2);
      });
    });

    describe('getTestForPlacement', () => {
      it('should return running test for placement', async () => {
        const mockTest = { id: 'test-1', targetPlacement: 'sidebar', status: 'running' };
        mockDb.query.abTests.findFirst.mockResolvedValue(mockTest);

        const result = await service.getTestForPlacement('sidebar');

        expect(result?.targetPlacement).toBe('sidebar');
      });
    });

    describe('startAbTest', () => {
      it('should update test status to running', async () => {
        const updatedTest = { id: 'test-1', status: 'running', startedAt: new Date() };
        mockReturning.mockResolvedValue([updatedTest]);

        const result = await service.startAbTest('test-1');

        expect(result?.status).toBe('running');
        expect(result?.startedAt).toBeDefined();
      });
    });

    describe('stopAbTest', () => {
      it('should update test status to completed', async () => {
        const updatedTest = { id: 'test-1', status: 'completed', endedAt: new Date() };
        mockReturning.mockResolvedValue([updatedTest]);

        const result = await service.stopAbTest('test-1', 'completed');

        expect(result?.status).toBe('completed');
        expect(result?.endedAt).toBeDefined();
      });

      it('should set endedAt to null for paused status', async () => {
        const updatedTest = { id: 'test-1', status: 'paused', endedAt: null };
        mockReturning.mockResolvedValue([updatedTest]);

        const result = await service.stopAbTest('test-1', 'paused');

        expect(result?.status).toBe('paused');
      });
    });

    describe('getOrAssignVariant', () => {
      it('should return existing assignment for user', async () => {
        mockDb.query.abTestAssignments.findFirst.mockResolvedValue({
          id: 'assign-1',
          testId: 'test-1',
          userId: 'user-1',
          variant: 'variant_a' as AbVariant,
          impressions: 5,
        });

        const result = await service.getOrAssignVariant('test-1', 'user-1');

        expect(result).toBe('variant_a');
        // Should update impressions
        expect(mockUpdateFn).toHaveBeenCalled();
      });

      it('should return control for non-running test', async () => {
        mockDb.query.abTestAssignments.findFirst.mockResolvedValue(null);
        mockDb.query.abTests.findFirst.mockResolvedValue({
          id: 'test-1',
          status: 'paused',
        });

        const result = await service.getOrAssignVariant('test-1', 'user-1');

        expect(result).toBe('control');
      });

      it('should assign variant based on traffic allocation', async () => {
        mockDb.query.abTestAssignments.findFirst.mockResolvedValue(null);
        mockDb.query.abTests.findFirst.mockResolvedValue({
          id: 'test-1',
          status: 'running',
          trafficAllocation: { control: 50, variant_a: 50 },
        });
        mockReturning.mockResolvedValue([{}]);

        // Run multiple times to test distribution (mocked random should be tested separately)
        const result = await service.getOrAssignVariant('test-1', 'user-1');

        expect(['control', 'variant_a', 'variant_b']).toContain(result);
        expect(mockInsertFn).toHaveBeenCalled();
      });
    });

    describe('getAbTestResults', () => {
      it('should aggregate results by variant', async () => {
        mockDb.query.abTestAssignments.findMany.mockResolvedValue([
          { variant: 'control' as AbVariant, impressions: 100, clicks: 10, conversions: 2, revenue: 50 },
          { variant: 'control' as AbVariant, impressions: 50, clicks: 5, conversions: 1, revenue: 25 },
          { variant: 'variant_a' as AbVariant, impressions: 80, clicks: 12, conversions: 3, revenue: 75 },
        ]);

        const result = await service.getAbTestResults('test-1');

        expect(result.control.impressions).toBe(150);
        expect(result.control.clicks).toBe(15);
        expect(result.variant_a?.impressions).toBe(80);
        expect(result.variant_a?.conversions).toBe(3);
      });
    });
  });

  // ============================================
  // Analytics Tests
  // ============================================
  describe('Analytics', () => {
    describe('getPartnerAnalytics', () => {
      it('should return analytics summary', async () => {
        mockFrom.mockReturnValue({
          where: jest.fn().mockResolvedValue([{
            total: 100,
            conversions: 5,
            revenue: 500,
          }]),
        });

        const result = await service.getPartnerAnalytics('partner-1');

        expect(result.totalClicks).toBe(100);
        expect(result.totalConversions).toBe(5);
        expect(result.totalRevenue).toBe(500);
        expect(result.conversionRate).toBe(0.05);
      });

      it('should handle empty results', async () => {
        mockFrom.mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        });

        const result = await service.getPartnerAnalytics('partner-1');

        expect(result.totalClicks).toBe(0);
        expect(result.conversionRate).toBe(0);
      });
    });

    describe('getAnalyticsByType', () => {
      it('should return analytics grouped by partner', async () => {
        mockFrom.mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue([
                { partnerId: 'p1', partnerName: 'Partner 1', clicks: 50, conversions: 2, revenue: 100 },
                { partnerId: 'p2', partnerName: 'Partner 2', clicks: 30, conversions: 1, revenue: 50 },
              ]),
            }),
          }),
        });

        const result = await service.getAnalyticsByType('affiliate' as PartnerType);

        expect(result).toHaveLength(2);
        expect(result[0].clicks).toBe(50);
      });
    });
  });

  // ============================================
  // Retry and Rate Limiting Tests
  // ============================================
  describe('Retry and Rate Limiting', () => {
    describe('executeWithRetry', () => {
      it('should return result on first success', async () => {
        const operation = jest.fn().mockResolvedValue('success');

        const result = await service.executeWithRetry(operation);

        expect(result).toBe('success');
        expect(operation).toHaveBeenCalledTimes(1);
      });

      it('should retry on failure and succeed', async () => {
        const operation = jest.fn()
          .mockRejectedValueOnce(new Error('Fail 1'))
          .mockRejectedValueOnce(new Error('Fail 2'))
          .mockResolvedValueOnce('success');

        const result = await service.executeWithRetry(operation, {
          maxRetries: 3,
          baseDelayMs: 10,
          maxDelayMs: 100,
        });

        expect(result).toBe('success');
        expect(operation).toHaveBeenCalledTimes(3);
      });

      it('should throw after max retries', async () => {
        const operation = jest.fn().mockRejectedValue(new Error('Always fails'));

        await expect(
          service.executeWithRetry(operation, {
            maxRetries: 2,
            baseDelayMs: 10,
            maxDelayMs: 50,
          })
        ).rejects.toThrow('Always fails');

        expect(operation).toHaveBeenCalledTimes(2);
      });
    });

    describe('checkRateLimit', () => {
      it('should return true when under limit', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue({
          id: 'partner-1',
          rateLimitPerMinute: 60,
        });
        mockFrom.mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 30 }]),
        });

        const result = await service.checkRateLimit('partner-1');

        expect(result).toBe(true);
      });

      it('should return false when at limit', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue({
          id: 'partner-1',
          rateLimitPerMinute: 60,
        });
        mockFrom.mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 60 }]),
        });

        const result = await service.checkRateLimit('partner-1');

        expect(result).toBe(false);
      });

      it('should return false for non-existent partner', async () => {
        mockDb.query.partners.findFirst.mockResolvedValue(null);

        const result = await service.checkRateLimit('nonexistent');

        expect(result).toBe(false);
      });
    });
  });
});
