import { auth } from '@/lib/auth/config';
import { ServiceFactory } from '@/lib/service-factory';
import { DollarSign, TrendingUp, AlertTriangle, Calendar } from 'lucide-react';
import Link from 'next/link';

export default async function CostAnalyticsPage({
  searchParams,
}: {
  searchParams: { range?: string };
}) {
  const session = await auth();
  const userId = session!.user!.id;

  const range = (searchParams.range || '3M') as '1M' | '3M' | '6M' | '12M' | 'ALL';

  const factory = ServiceFactory.getInstance();
  const analyticsService = factory.getAnalyticsService();

  const [monthlyCosts, costsByType, trends, efficiency, longTermItems] = await Promise.all([
    analyticsService.getMonthlyStorageCosts(userId),
    analyticsService.getCostsByPropertyType(userId),
    analyticsService.getCostTrends(userId, range),
    analyticsService.getCostEfficiency(userId),
    analyticsService.getLongTermStorageItems(userId),
  ]);

  const rangeOptions = [
    { value: '1M', label: '1 Month' },
    { value: '3M', label: '3 Months' },
    { value: '6M', label: '6 Months' },
    { value: '12M', label: '12 Months' },
    { value: 'ALL', label: 'All Time' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Cost Analytics</h1>
              <p className="mt-1 text-gray-600">
                Track storage costs and identify savings opportunities
              </p>
            </div>

            {/* Time Range Selector */}
            <div className="flex gap-2 flex-wrap">
              {rangeOptions.map((option) => (
                <Link
                  key={option.value}
                  href={`/analytics/costs?range=${option.value}`}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    range === option.value
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {option.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Monthly Cost</p>
                <p className="text-2xl font-bold text-gray-900">
                  ${monthlyCosts.total.toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <TrendingUp className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Value</p>
                <p className="text-2xl font-bold text-gray-900">
                  ${efficiency.totalItemValue.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <Calendar className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Cumulative Cost</p>
                <p className="text-2xl font-bold text-gray-900">
                  ${efficiency.totalCumulativeCost.toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-orange-100 rounded-lg">
                <AlertTriangle className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">Long-term Storage</p>
                <p className="text-2xl font-bold text-gray-900">
                  {longTermItems.alertCount}
                </p>
                <p className="text-xs text-gray-500">items &gt; 6 months</p>
              </div>
            </div>
          </div>
        </div>

        {/* Cost Efficiency Alert */}
        {efficiency.efficiencyRatio > 25 && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-orange-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-orange-900">
                  Cost Efficiency Alert
                </h3>
                <p className="text-sm text-orange-800 mt-1">
                  You&apos;ve spent {efficiency.efficiencyRatio.toFixed(1)}% of your total item
                  value on storage. {efficiency.recommendation}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Cost by Property */}
        {monthlyCosts.byProperty.length > 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              Monthly Cost by Property
            </h2>
            <div className="space-y-4">
              {monthlyCosts.byProperty.map((property) => (
                <div key={property.propertyId}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/properties/${property.propertyId}`}
                        className="font-medium text-gray-900 hover:text-blue-600"
                      >
                        {property.propertyName}
                      </Link>
                      <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">
                        {property.propertyType.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-gray-900">
                        ${property.monthlyCost.toFixed(2)}/mo
                      </p>
                      <p className="text-xs text-gray-500">
                        ${property.cumulativeCost.toFixed(2)} total
                      </p>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full"
                      style={{
                        width: `${(property.monthlyCost / monthlyCosts.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              Monthly Cost by Property
            </h2>
            <p className="text-gray-600 text-center py-8">
              No properties with cost tracking configured yet.
            </p>
          </div>
        )}

        {/* Cost Trends */}
        {trends.months.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              Cost Trends ({range})
            </h2>
            <div className="space-y-3">
              {trends.months.slice(-6).map((month) => (
                <div key={month.month}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-700">{month.month}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-gray-900">
                        ${month.totalCost.toFixed(2)}
                      </span>
                      <span className="text-xs text-gray-500">
                        ({month.propertiesWithCost} properties)
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-purple-600 h-2 rounded-full"
                      style={{
                        width: `${
                          monthlyCosts.total > 0
                            ? (month.totalCost / monthlyCosts.total) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Long-term Storage Items */}
        {longTermItems.items.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              Long-term Storage Items
            </h2>
            <div className="space-y-3">
              {longTermItems.items.slice(0, 10).map((item) => (
                <div
                  key={item.itemId}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <p className="font-medium text-gray-900">
                      {item.itemName}
                    </p>
                    <p className="text-sm text-gray-600">
                      {item.propertyName || 'No property'} • {item.state}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">
                      {item.daysInStorage} days
                    </p>
                    <p className="text-xs text-gray-500">
                      ~${item.estimatedCost.toFixed(2)} cost
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
