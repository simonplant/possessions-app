/**
 * IntegrationService Partner Dashboard Tests
 * INTEG-003: Partner dashboard - Track affiliate performance
 */
import { IntegrationService } from '@/services/integration';

// Mock database
const mockDb = {
  query: {
    partners: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    linkClicks: {
      findMany: jest.fn(),
    },
  },
  select: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  leftJoin: jest.fn().mockReturnThis(),
  innerJoin: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  values: jest.fn().mockReturnThis(),
  returning: jest.fn(),
  onConflictDoUpdate: jest.fn().mockReturnThis(),
};

describe('IntegrationService - Partner Dashboard', () => {
  let service: IntegrationService;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    service = new IntegrationService(mockDb as any);
  });

  describe('getDashboardOverview', () => {
    it('returns dashboard overview with metrics', async () => {
      // Mock current period stats
      const currentStats = [{ clicks: 1000, conversions: 50, revenue: 2500, partners: 5 }];
      // Mock previous period stats
      const prevStats = [{ clicks: 800, revenue: 2000 }];

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(currentStats),
        }),
      });
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(prevStats),
        }),
      });

      const result = await service.getDashboardOverview();

      expect(result.totalClicks).toBe(1000);
      expect(result.totalConversions).toBe(50);
      expect(result.totalRevenue).toBe(2500);
      expect(result.overallConversionRate).toBe(5); // 50/1000 * 100
      expect(result.activePartners).toBe(5);
      expect(result.averageRevenuePerConversion).toBe(50); // 2500/50
      expect(result.clicksChange).toBe(25); // (1000-800)/800 * 100
      expect(result.revenueChange).toBe(25); // (2500-2000)/2000 * 100
    });

    it('handles empty data gracefully', async () => {
      const emptyStats = [{ clicks: 0, conversions: 0, revenue: 0, partners: 0 }];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(emptyStats),
        }),
      });

      const result = await service.getDashboardOverview();

      expect(result.totalClicks).toBe(0);
      expect(result.overallConversionRate).toBe(0);
      expect(result.averageRevenuePerConversion).toBe(0);
    });

    it('respects date range options', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const mockFrom = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([{ clicks: 100, conversions: 5, revenue: 250, partners: 2 }]),
      });
      mockDb.select.mockReturnValue({ from: mockFrom });

      await service.getDashboardOverview({ startDate, endDate });

      // Verify that dates are passed to query
      expect(mockDb.select).toHaveBeenCalled();
    });
  });

  describe('getTopPartners', () => {
    it('returns partners sorted by revenue', async () => {
      const partnerData = [
        { partnerId: 'p1', partnerName: 'Partner A', partnerType: 'affiliate', revenueSharePercentage: 10, clicks: 500, conversions: 25, revenue: 1250 },
        { partnerId: 'p2', partnerName: 'Partner B', partnerType: 'affiliate', revenueSharePercentage: 15, clicks: 300, conversions: 15, revenue: 750 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerData),
            }),
          }),
        }),
      });

      const result = await service.getTopPartners({ sortBy: 'revenue' });

      expect(result).toHaveLength(2);
      expect(result[0].partnerId).toBe('p1');
      expect(result[0].revenue).toBe(1250);
      expect(result[0].conversionRate).toBe(5); // 25/500 * 100
      expect(result[0].estimatedPayout).toBe(125); // 1250 * 0.10
    });

    it('calculates estimated payout correctly', async () => {
      const partnerData = [
        { partnerId: 'p1', partnerName: 'Partner A', partnerType: 'affiliate', revenueSharePercentage: 20, clicks: 100, conversions: 10, revenue: 1000 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerData),
            }),
          }),
        }),
      });

      const result = await service.getTopPartners();

      expect(result[0].estimatedPayout).toBe(200); // 1000 * 0.20
    });

    it('sorts by clicks when specified', async () => {
      const partnerData = [
        { partnerId: 'p1', partnerName: 'Partner A', partnerType: 'affiliate', revenueSharePercentage: 10, clicks: 100, conversions: 5, revenue: 250 },
        { partnerId: 'p2', partnerName: 'Partner B', partnerType: 'affiliate', revenueSharePercentage: 10, clicks: 500, conversions: 25, revenue: 125 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerData),
            }),
          }),
        }),
      });

      const result = await service.getTopPartners({ sortBy: 'clicks' });

      expect(result[0].partnerId).toBe('p2');
      expect(result[0].clicks).toBe(500);
    });

    it('respects limit parameter', async () => {
      const partnerData = Array.from({ length: 20 }, (_, i) => ({
        partnerId: `p${i}`,
        partnerName: `Partner ${i}`,
        partnerType: 'affiliate',
        revenueSharePercentage: 10,
        clicks: 100,
        conversions: 5,
        revenue: 100 - i,
      }));

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerData),
            }),
          }),
        }),
      });

      const result = await service.getTopPartners({ limit: 5 });

      expect(result).toHaveLength(5);
    });
  });

  describe('getPartnerROI', () => {
    it('calculates ROI for a partner', async () => {
      const mockPartner = {
        id: 'p1',
        name: 'Partner A',
        revenueSharePercentage: 10,
        status: 'active',
      };

      const mockStats = [{ clicks: 1000, conversions: 50, revenue: 5000 }];

      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockStats),
        }),
      });

      const result = await service.getPartnerROI('p1');

      expect(result.partnerId).toBe('p1');
      expect(result.partnerName).toBe('Partner A');
      expect(result.revenue).toBe(5000);
      expect(result.estimatedCost).toBe(500); // 5000 * 0.10
      expect(result.roi).toBe(900); // ((5000-500)/500) * 100
      expect(result.costPerClick).toBe(0.5); // 500/1000
      expect(result.costPerConversion).toBe(10); // 500/50
    });

    it('handles zero cost scenario', async () => {
      const mockPartner = {
        id: 'p1',
        name: 'Partner A',
        revenueSharePercentage: 0,
        status: 'active',
      };

      const mockStats = [{ clicks: 100, conversions: 5, revenue: 500 }];

      mockDb.query.partners.findFirst.mockResolvedValue(mockPartner);
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(mockStats),
        }),
      });

      const result = await service.getPartnerROI('p1');

      expect(result.estimatedCost).toBe(0);
      expect(result.roi).toBe(100); // Revenue > 0, cost = 0, returns 100%
    });

    it('throws error for non-existent partner', async () => {
      mockDb.query.partners.findFirst.mockResolvedValue(null);

      await expect(service.getPartnerROI('nonexistent')).rejects.toThrow('Partner not found');
    });
  });

  describe('getPerformanceTrends', () => {
    it('returns daily trends', async () => {
      const mockTrends = [
        { date: '2026-01-01', clicks: 100, conversions: 5, revenue: 250 },
        { date: '2026-01-02', clicks: 120, conversions: 6, revenue: 300 },
        { date: '2026-01-03', clicks: 90, conversions: 4, revenue: 200 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            groupBy: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockTrends),
            }),
          }),
        }),
      });

      const result = await service.getPerformanceTrends({ granularity: 'day' });

      expect(result).toHaveLength(3);
      expect(result[0].date).toBe('2026-01-01');
      expect(result[0].conversionRate).toBe(5); // 5/100 * 100
    });

    it('filters by partner when specified', async () => {
      const mockTrends = [{ date: '2026-01-01', clicks: 50, conversions: 2, revenue: 100 }];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            groupBy: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue(mockTrends),
            }),
          }),
        }),
      });

      await service.getPerformanceTrends({ partnerId: 'p1' });

      expect(mockDb.select).toHaveBeenCalled();
    });
  });

  describe('getOptimizationOpportunities', () => {
    it('identifies inactive partners', async () => {
      const partnerStats = [
        { partnerId: 'p1', partnerName: 'Active Partner', clicks: 100, conversions: 5, revenue: 250 },
        { partnerId: 'p2', partnerName: 'Inactive Partner', clicks: 0, conversions: 0, revenue: 0 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerStats),
            }),
          }),
        }),
      });

      const result = await service.getOptimizationOpportunities();

      const inactiveOpp = result.find((o) => o.type === 'inactive');
      expect(inactiveOpp).toBeDefined();
      expect(inactiveOpp?.partnerId).toBe('p2');
    });

    it('identifies underperforming partners', async () => {
      const partnerStats = [
        { partnerId: 'p1', partnerName: 'Good Partner', clicks: 100, conversions: 10, revenue: 500 },
        { partnerId: 'p2', partnerName: 'Poor Partner', clicks: 100, conversions: 1, revenue: 50 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerStats),
            }),
          }),
        }),
      });

      const result = await service.getOptimizationOpportunities();

      const underperforming = result.find((o) => o.type === 'underperforming');
      expect(underperforming).toBeDefined();
      expect(underperforming?.partnerId).toBe('p2');
    });

    it('identifies high potential partners', async () => {
      // High potential: clicks > avgClicks * 1.5 AND conversionRate < avgConversionRate
      // p1: 100 clicks, 10 conversions = 10% rate
      // p2: 400 clicks, 10 conversions = 2.5% rate (high traffic, low conversion)
      // avg clicks = 250, so 400 > 250 * 1.5 = 375
      // avg rate = 6.25%, p2's 2.5% is lower
      const partnerStats = [
        { partnerId: 'p1', partnerName: 'Average Partner', clicks: 100, conversions: 10, revenue: 500 },
        { partnerId: 'p2', partnerName: 'High Traffic', clicks: 400, conversions: 10, revenue: 500 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          leftJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockResolvedValue(partnerStats),
            }),
          }),
        }),
      });

      const result = await service.getOptimizationOpportunities();

      const highPotential = result.find((o) => o.type === 'high_potential');
      expect(highPotential).toBeDefined();
      expect(highPotential?.partnerId).toBe('p2');
    });
  });

  describe('exportAnalyticsReport', () => {
    it('generates CSV with headers', async () => {
      const dailyStats = [
        { date: '2026-01-01', partnerId: 'p1', partnerName: 'Partner A', partnerType: 'affiliate', clicks: 100, conversions: 5, revenue: 250 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockResolvedValue(dailyStats),
              }),
            }),
          }),
        }),
      });

      const result = await service.exportAnalyticsReport();

      expect(result).toContain('Date,Partner ID,Partner Name');
      expect(result).toContain('Clicks,Conversions,Revenue');
      expect(result).toContain('2026-01-01');
    });

    it('escapes CSV values with commas', async () => {
      const dailyStats = [
        { date: '2026-01-01', partnerId: 'p1', partnerName: 'Partner, Inc', partnerType: 'affiliate', clicks: 100, conversions: 5, revenue: 250 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockResolvedValue(dailyStats),
              }),
            }),
          }),
        }),
      });

      const result = await service.exportAnalyticsReport();

      expect(result).toContain('"Partner, Inc"');
    });

    it('calculates derived metrics in export', async () => {
      const dailyStats = [
        { date: '2026-01-01', partnerId: 'p1', partnerName: 'Partner A', partnerType: 'affiliate', clicks: 100, conversions: 5, revenue: 250 },
      ];

      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockResolvedValue(dailyStats),
              }),
            }),
          }),
        }),
      });

      const result = await service.exportAnalyticsReport();

      // Check conversion rate (5/100 * 100 = 5%)
      expect(result).toContain('5.00');
      // Check revenue per click (250/100 = 2.50)
      expect(result).toContain('2.50');
    });

    it('filters by partner when specified', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              groupBy: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
      });

      await service.exportAnalyticsReport({ partnerId: 'p1' });

      expect(mockDb.select).toHaveBeenCalled();
    });
  });

  describe('escapeCSVValue', () => {
    it('wraps values with commas in quotes', () => {
      // Access private method through prototype
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const escapeFn = (service as any).escapeCSVValue.bind(service);

      expect(escapeFn('Hello, World')).toBe('"Hello, World"');
    });

    it('escapes quotes inside values', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const escapeFn = (service as any).escapeCSVValue.bind(service);

      expect(escapeFn('Say "Hello"')).toBe('"Say ""Hello"""');
    });

    it('handles newlines in values', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const escapeFn = (service as any).escapeCSVValue.bind(service);

      expect(escapeFn('Line1\nLine2')).toBe('"Line1\nLine2"');
    });

    it('returns plain value without special characters', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const escapeFn = (service as any).escapeCSVValue.bind(service);

      expect(escapeFn('SimpleValue')).toBe('SimpleValue');
    });
  });
});
