import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  DollarSign,
  MousePointerClick,
  ShoppingCart,
  Users,
  AlertTriangle,
  ArrowUpRight,
  Download,
  Settings,
} from 'lucide-react';
import Link from 'next/link';

/**
 * Partner Dashboard Page
 * INTEG-003: Partner dashboard - Track affiliate performance
 *
 * Shows:
 * - Overview metrics (clicks, conversions, revenue)
 * - Top performing integrations
 * - Performance trends
 * - ROI per integration
 * - Optimization opportunities
 * - Export reports
 */

export default async function PartnerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const params = await searchParams;

  const range = (params.range || '30D') as '7D' | '30D' | '90D' | '12M';

  const factory = ServiceFactory.getInstance();
  const integrationService = factory.getIntegrationService();

  // Calculate date range
  const endDate = new Date();
  const startDate = new Date();
  switch (range) {
    case '7D':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30D':
      startDate.setDate(startDate.getDate() - 30);
      break;
    case '90D':
      startDate.setDate(startDate.getDate() - 90);
      break;
    case '12M':
      startDate.setFullYear(startDate.getFullYear() - 1);
      break;
  }

  const dateOptions = { startDate, endDate };

  // Fetch all dashboard data in parallel
  const [overview, topPartners, trends, opportunities] = await Promise.all([
    integrationService.getDashboardOverview(dateOptions),
    integrationService.getTopPartners({ ...dateOptions, limit: 10, sortBy: 'revenue' }),
    integrationService.getPerformanceTrends({ ...dateOptions, granularity: 'day' }),
    integrationService.getOptimizationOpportunities(dateOptions),
  ]);

  const rangeOptions = [
    { value: '7D', label: '7 Days' },
    { value: '30D', label: '30 Days' },
    { value: '90D', label: '90 Days' },
    { value: '12M', label: '12 Months' },
  ];

  // Find max values for trend chart scaling
  const maxClicks = Math.max(...trends.map((t) => t.clicks), 1);
  const maxRevenue = Math.max(...trends.map((t) => t.revenue), 1);

  return (
    <div className="min-h-screen bg-muted">
      {/* Header */}
      <div className="bg-background border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <BarChart3 className="h-8 w-8 text-primary" />
              <div>
                <h1 className="text-3xl font-bold text-foreground">Partner Dashboard</h1>
                <p className="mt-1 text-muted-foreground">
                  Track affiliate performance and integration metrics
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              {/* Export Button */}
              <a
                href={`/api/integrations/analytics/export?startDate=${startDate.toISOString()}&endDate=${endDate.toISOString()}`}
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-muted text-muted-foreground hover:bg-muted/80 transition-colors min-h-[44px]"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </a>

              {/* Settings Link */}
              <Link
                href="/settings/integrations"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-muted text-muted-foreground hover:bg-muted/80 transition-colors min-h-[44px]"
              >
                <Settings className="h-4 w-4" />
                Settings
              </Link>
            </div>
          </div>

          {/* Time Range Selector */}
          <div className="flex gap-2 flex-wrap mt-4">
            {rangeOptions.map((option) => (
              <Link
                key={option.value}
                href={`/settings/integrations/dashboard?range=${option.value}`}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[44px] flex items-center ${
                  range === option.value
                    ? 'bg-primary text-white'
                    : 'bg-background text-muted-foreground hover:bg-muted border border-border'
                }`}
              >
                {option.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <MousePointerClick className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Total Clicks</p>
                <div className="flex items-center gap-2">
                  <p className="text-2xl font-bold text-foreground">
                    {overview.totalClicks.toLocaleString()}
                  </p>
                  {overview.clicksChange !== 0 && (
                    <span
                      className={`flex items-center text-sm ${
                        overview.clicksChange > 0 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {overview.clicksChange > 0 ? (
                        <TrendingUp className="h-4 w-4" />
                      ) : (
                        <TrendingDown className="h-4 w-4" />
                      )}
                      {Math.abs(overview.clicksChange).toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <ShoppingCart className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Conversions</p>
                <p className="text-2xl font-bold text-foreground">
                  {overview.totalConversions.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">
                  {overview.overallConversionRate.toFixed(1)}% rate
                </p>
              </div>
            </div>
          </div>

          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-purple-600" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">Total Revenue</p>
                <div className="flex items-center gap-2">
                  <p className="text-2xl font-bold text-foreground">
                    ${overview.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  {overview.revenueChange !== 0 && (
                    <span
                      className={`flex items-center text-sm ${
                        overview.revenueChange > 0 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {overview.revenueChange > 0 ? (
                        <TrendingUp className="h-4 w-4" />
                      ) : (
                        <TrendingDown className="h-4 w-4" />
                      )}
                      {Math.abs(overview.revenueChange).toFixed(1)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-background rounded-lg border border-border p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-orange-100 rounded-lg">
                <Users className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Active Partners</p>
                <p className="text-2xl font-bold text-foreground">{overview.activePartners}</p>
                <p className="text-xs text-muted-foreground">
                  ${overview.averageRevenuePerConversion.toFixed(2)} avg/conversion
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Optimization Alerts */}
        {opportunities.length > 0 && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-orange-600 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-orange-900">Optimization Opportunities</h3>
                <p className="text-sm text-orange-800 mt-1">
                  {opportunities.length} partner{opportunities.length !== 1 ? 's' : ''} may need
                  attention
                </p>
                <ul className="mt-3 space-y-2">
                  {opportunities.slice(0, 3).map((opp, index) => (
                    <li key={index} className="text-sm text-orange-800 flex items-start gap-2">
                      <ArrowUpRight className="h-4 w-4 mt-0.5 shrink-0" />
                      <span>
                        <strong>{opp.partnerName}</strong>: {opp.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Top Partners */}
        <div className="bg-background rounded-lg border border-border p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4">Top Performing Partners</h2>
          {topPartners.length > 0 ? (
            <div className="space-y-4">
              {topPartners.slice(0, 5).map((partner, index) => (
                <div key={partner.partnerId}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-muted-foreground w-6">
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-medium text-foreground">{partner.partnerName}</p>
                        <p className="text-xs text-muted-foreground">
                          {partner.partnerType} &bull; {partner.clicks.toLocaleString()} clicks
                          &bull; {partner.conversionRate.toFixed(1)}% conversion
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-foreground">
                        ${partner.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ${partner.estimatedPayout.toFixed(2)} payout
                      </p>
                    </div>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div
                      className="bg-primary h-2 rounded-full"
                      style={{
                        width: `${
                          topPartners[0].revenue > 0
                            ? (partner.revenue / topPartners[0].revenue) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              No partner data available for this period.
            </p>
          )}
        </div>

        {/* Performance Trends */}
        {trends.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Clicks Trend */}
            <div className="bg-background rounded-lg border border-border p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">Clicks Trend</h2>
              <div className="flex items-end gap-1 h-32">
                {trends.slice(-14).map((point, index) => (
                  <div
                    key={index}
                    className="flex-1 bg-primary/20 hover:bg-primary/40 rounded-t transition-colors relative group"
                    style={{
                      height: `${Math.max((point.clicks / maxClicks) * 100, 4)}%`,
                    }}
                  >
                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-foreground text-background text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
                      {point.date}: {point.clicks.toLocaleString()} clicks
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                <span>{trends[Math.max(0, trends.length - 14)]?.date}</span>
                <span>{trends[trends.length - 1]?.date}</span>
              </div>
            </div>

            {/* Revenue Trend */}
            <div className="bg-background rounded-lg border border-border p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">Revenue Trend</h2>
              <div className="flex items-end gap-1 h-32">
                {trends.slice(-14).map((point, index) => (
                  <div
                    key={index}
                    className="flex-1 bg-green-200 hover:bg-green-300 rounded-t transition-colors relative group"
                    style={{
                      height: `${Math.max((point.revenue / maxRevenue) * 100, 4)}%`,
                    }}
                  >
                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-foreground text-background text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
                      {point.date}: ${point.revenue.toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                <span>{trends[Math.max(0, trends.length - 14)]?.date}</span>
                <span>{trends[trends.length - 1]?.date}</span>
              </div>
            </div>
          </div>
        )}

        {/* ROI by Partner */}
        {topPartners.length > 0 && (
          <div className="bg-background rounded-lg border border-border p-6">
            <h2 className="text-lg font-semibold text-foreground mb-4">ROI by Partner</h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Partner
                    </th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">
                      Type
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Clicks
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Conversions
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Revenue
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Conv. Rate
                    </th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">
                      Est. Payout
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {topPartners.map((partner) => (
                    <tr
                      key={partner.partnerId}
                      className="border-b border-border last:border-0 hover:bg-muted/50"
                    >
                      <td className="py-3 px-4 font-medium">{partner.partnerName}</td>
                      <td className="py-3 px-4 text-muted-foreground capitalize">
                        {partner.partnerType.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-right">{partner.clicks.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right">
                        {partner.conversions.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-medium">
                        ${partner.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={
                            partner.conversionRate > 5
                              ? 'text-green-600'
                              : partner.conversionRate > 2
                                ? 'text-foreground'
                                : 'text-orange-600'
                          }
                        >
                          {partner.conversionRate.toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-muted-foreground">
                        ${partner.estimatedPayout.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
