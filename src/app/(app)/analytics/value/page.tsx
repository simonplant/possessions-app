'use client';

import { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Package,
  PieChart,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';

interface PortfolioData {
  total: number;
  itemCount: number;
  averageValue: number;
  highestValue: {
    item: { id: string; name: string };
    value: number;
  } | null;
}

interface TrendsData {
  currentTotal: number;
  previousTotal: number;
  change: number;
  changePercent: number;
  byCategory: Record<string, { current: number; previous: number }>;
  timeline: Array<{ date: string; value: number }>;
}

interface ItemChange {
  item: { id: string; name: string; category: string | null };
  originalValue: number;
  currentValue: number;
  changePercent: number;
}

interface ValueData {
  portfolio: PortfolioData;
  trends: TrendsData;
  topAppreciating: ItemChange[];
  topDepreciating: ItemChange[];
}

export default function ValueAnalyticsPage() {
  const [data, setData] = useState<ValueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [months, setMonths] = useState(12);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const res = await fetch(`/api/valuations/trends?months=${months}`);
        if (res.ok) {
          const responseData = await res.json();
          setData(responseData);
        }
      } catch (error) {
        console.error('Failed to fetch value data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [months]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500">Failed to load data</p>
      </div>
    );
  }

  const { portfolio, trends, topAppreciating, topDepreciating } = data;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Link href="/analytics" className="text-gray-400 hover:text-gray-600">
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Value Analytics</h1>
                <p className="mt-1 text-gray-600">Track your portfolio value over time</p>
              </div>
            </div>
            <div>
              <select
                value={months}
                onChange={(e) => setMonths(parseInt(e.target.value))}
                className="px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 text-sm"
              >
                <option value={3}>Last 3 months</option>
                <option value={6}>Last 6 months</option>
                <option value={12}>Last 12 months</option>
                <option value={24}>Last 24 months</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Portfolio Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Total Portfolio Value</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {formatCurrency(portfolio.total)}
                </p>
              </div>
              <div className="p-3 bg-blue-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-blue-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Total Items</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{portfolio.itemCount}</p>
                <p className="text-sm text-gray-500 mt-1">
                  Avg: {formatCurrency(portfolio.averageValue)}
                </p>
              </div>
              <div className="p-3 bg-purple-100 rounded-lg">
                <Package className="w-6 h-6 text-purple-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Change ({months}mo)</p>
                <p
                  className={`text-2xl font-bold mt-1 ${
                    trends.change >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {trends.change >= 0 ? '+' : ''}
                  {formatCurrency(trends.change)}
                </p>
                <p
                  className={`text-sm mt-1 ${
                    trends.changePercent >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  {trends.changePercent >= 0 ? '+' : ''}
                  {trends.changePercent.toFixed(1)}%
                </p>
              </div>
              <div
                className={`p-3 rounded-lg ${
                  trends.change >= 0 ? 'bg-green-100' : 'bg-red-100'
                }`}
              >
                {trends.change >= 0 ? (
                  <TrendingUp className="w-6 h-6 text-green-600" />
                ) : (
                  <TrendingDown className="w-6 h-6 text-red-600" />
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500">Highest Value Item</p>
                {portfolio.highestValue ? (
                  <>
                    <p className="text-lg font-bold text-gray-900 mt-1 truncate">
                      {portfolio.highestValue.item.name}
                    </p>
                    <p className="text-sm text-gray-500 mt-1">
                      {formatCurrency(portfolio.highestValue.value)}
                    </p>
                  </>
                ) : (
                  <p className="text-gray-400 mt-1">-</p>
                )}
              </div>
              <div className="p-3 bg-amber-100 rounded-lg">
                <PieChart className="w-6 h-6 text-amber-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Value Timeline Chart (Simple Bar Chart) */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Value Over Time</h2>
          <div className="h-64 flex items-end space-x-2">
            {trends.timeline.map((point, idx) => {
              const maxValue = Math.max(...trends.timeline.map((p) => p.value));
              const height = maxValue > 0 ? (point.value / maxValue) * 100 : 0;
              return (
                <div key={idx} className="flex-1 flex flex-col items-center">
                  <div
                    className="w-full bg-blue-500 rounded-t hover:bg-blue-600 transition-colors cursor-pointer"
                    style={{ height: `${height}%`, minHeight: '4px' }}
                    title={`${point.date}: ${formatCurrency(point.value)}`}
                  />
                  <span className="text-xs text-gray-500 mt-2 transform -rotate-45 origin-top-left">
                    {point.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Value by Category */}
        {Object.keys(trends.byCategory).length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Value by Category</h2>
            <div className="space-y-4">
              {Object.entries(trends.byCategory)
                .sort((a, b) => b[1].current - a[1].current)
                .map(([category, data]) => {
                  const change = data.current - data.previous;
                  const changePercent =
                    data.previous > 0 ? ((change / data.previous) * 100).toFixed(1) : '0';
                  const maxValue = Math.max(
                    ...Object.values(trends.byCategory).map((d) => d.current)
                  );
                  const widthPercent = maxValue > 0 ? (data.current / maxValue) * 100 : 0;

                  return (
                    <div key={category}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium text-gray-900">{category}</span>
                        <div className="flex items-center space-x-3">
                          <span className="text-gray-900">{formatCurrency(data.current)}</span>
                          <span
                            className={`text-xs ${
                              change >= 0 ? 'text-green-600' : 'text-red-600'
                            }`}
                          >
                            {change >= 0 ? '+' : ''}
                            {changePercent}%
                          </span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Top Movers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Top Appreciating */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center space-x-2 mb-4">
              <TrendingUp className="h-5 w-5 text-green-500" />
              <h2 className="text-lg font-semibold text-gray-900">Top Appreciating</h2>
            </div>
            {topAppreciating.length > 0 ? (
              <div className="space-y-4">
                {topAppreciating.map((item, idx) => (
                  <Link
                    key={item.item.id}
                    href={`/items/${item.item.id}`}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="text-lg font-bold text-gray-400">#{idx + 1}</span>
                      <div>
                        <p className="font-medium text-gray-900">{item.item.name}</p>
                        {item.item.category && (
                          <p className="text-xs text-gray-500">{item.item.category}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-gray-900">
                        {formatCurrency(item.currentValue)}
                      </p>
                      <p className="text-sm text-green-600">+{item.changePercent.toFixed(1)}%</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">
                No items with appreciation data yet
              </p>
            )}
          </div>

          {/* Top Depreciating */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center space-x-2 mb-4">
              <TrendingDown className="h-5 w-5 text-red-500" />
              <h2 className="text-lg font-semibold text-gray-900">Top Depreciating</h2>
            </div>
            {topDepreciating.length > 0 ? (
              <div className="space-y-4">
                {topDepreciating.map((item, idx) => (
                  <Link
                    key={item.item.id}
                    href={`/items/${item.item.id}`}
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="text-lg font-bold text-gray-400">#{idx + 1}</span>
                      <div>
                        <p className="font-medium text-gray-900">{item.item.name}</p>
                        {item.item.category && (
                          <p className="text-xs text-gray-500">{item.item.category}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-gray-900">
                        {formatCurrency(item.currentValue)}
                      </p>
                      <p className="text-sm text-red-600">{item.changePercent.toFixed(1)}%</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">
                No items with depreciation data yet
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
