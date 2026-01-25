/**
 * @jest-environment jsdom
 */

/**
 * Tests for Partner Dashboard Page
 * INTEG-003: Partner dashboard - Track affiliate performance
 */

import React from 'react';
import { render } from '@testing-library/react';

// Mock auth
jest.mock('@/lib/auth/config', () => ({
  auth: jest.fn().mockResolvedValue({
    user: { id: 'test-user-id', email: 'test@example.com' },
  }),
}));

// Mock service factory
const mockIntegrationService = {
  getDashboardOverview: jest.fn(),
  getTopPartners: jest.fn(),
  getPerformanceTrends: jest.fn(),
  getOptimizationOpportunities: jest.fn(),
};

jest.mock('@/lib/service-factory', () => ({
  ServiceFactory: {
    getInstance: jest.fn(() => ({
      getIntegrationService: jest.fn(() => mockIntegrationService),
    })),
  },
}));

// Mock Next.js Link
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  };
});

describe('Partner Dashboard Page', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockIntegrationService.getDashboardOverview.mockResolvedValue({
      totalClicks: 1000,
      totalConversions: 50,
      totalRevenue: 2500,
      overallConversionRate: 5,
      activePartners: 5,
      averageRevenuePerConversion: 50,
      clicksChange: 25,
      revenueChange: 10,
    });

    mockIntegrationService.getTopPartners.mockResolvedValue([
      {
        partnerId: 'p1',
        partnerName: 'Partner A',
        partnerType: 'affiliate',
        clicks: 500,
        conversions: 25,
        revenue: 1250,
        conversionRate: 5,
        revenueSharePercentage: 10,
        estimatedPayout: 125,
      },
      {
        partnerId: 'p2',
        partnerName: 'Partner B',
        partnerType: 'marketplace',
        clicks: 300,
        conversions: 15,
        revenue: 750,
        conversionRate: 5,
        revenueSharePercentage: 15,
        estimatedPayout: 112.5,
      },
    ]);

    mockIntegrationService.getPerformanceTrends.mockResolvedValue([
      { date: '2026-01-01', clicks: 100, conversions: 5, revenue: 250, conversionRate: 5 },
      { date: '2026-01-02', clicks: 120, conversions: 6, revenue: 300, conversionRate: 5 },
    ]);

    mockIntegrationService.getOptimizationOpportunities.mockResolvedValue([]);
  });

  it('renders page title', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Partner Dashboard');
  });

  it('displays stats cards with metrics', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('1,000'); // Total clicks
    expect(container.textContent).toContain('50'); // Conversions
    expect(container.textContent).toContain('2,500'); // Revenue
  });

  it('displays top partners table', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Partner A');
    expect(container.textContent).toContain('Partner B');
    expect(container.textContent).toContain('Top Performing Partners');
  });

  it('displays time range selector', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('7 Days');
    expect(container.textContent).toContain('30 Days');
    expect(container.textContent).toContain('90 Days');
    expect(container.textContent).toContain('12 Months');
  });

  it('displays export button', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Export CSV');
  });

  it('displays settings link', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Settings');
  });

  it('displays optimization alerts when present', async () => {
    mockIntegrationService.getOptimizationOpportunities.mockResolvedValue([
      {
        type: 'inactive',
        partnerId: 'p3',
        partnerName: 'Inactive Partner',
        message: 'No clicks recorded in this period',
        metric: 'clicks',
        value: 0,
        benchmark: 100,
      },
    ]);

    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Optimization Opportunities');
    expect(container.textContent).toContain('Inactive Partner');
  });

  it('respects range parameter', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    await PartnerDashboardPage({ searchParams: Promise.resolve({ range: '7D' }) });

    expect(mockIntegrationService.getDashboardOverview).toHaveBeenCalled();
  });

  it('displays conversion rate for partners', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('5.0%'); // Conversion rate
  });

  it('displays ROI table', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('ROI by Partner');
    expect(container.textContent).toContain('Partner');
    expect(container.textContent).toContain('Clicks');
    expect(container.textContent).toContain('Revenue');
  });

  it('shows empty state when no partners', async () => {
    mockIntegrationService.getTopPartners.mockResolvedValue([]);

    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('No partner data available');
  });

  it('displays trend charts when data exists', async () => {
    const PartnerDashboardPage = (await import('../page')).default;

    const { container } = render(
      await PartnerDashboardPage({ searchParams: Promise.resolve({}) })
    );

    expect(container.textContent).toContain('Clicks Trend');
    expect(container.textContent).toContain('Revenue Trend');
  });

  it('returns null when not authenticated', async () => {
    const { auth } = await import('@/lib/auth/config');
    (auth as jest.Mock).mockResolvedValueOnce(null);

    const PartnerDashboardPage = (await import('../page')).default;

    const result = await PartnerDashboardPage({ searchParams: Promise.resolve({}) });
    expect(result).toBeNull();
  });
});
