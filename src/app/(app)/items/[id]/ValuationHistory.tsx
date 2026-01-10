'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Minus, Plus, DollarSign } from 'lucide-react';

interface Valuation {
  id: string;
  value: string;
  valuationType: string;
  source: string | null;
  confidence: string | null;
  notes: string | null;
  valuedAt: string;
}

interface DepreciationData {
  rate: number;
  trend: 'appreciating' | 'depreciating' | 'stable';
  dataPoints: number;
}

interface ValuationHistoryProps {
  itemId: string;
  currentValue: string | null;
}

export function ValuationHistory({ itemId, currentValue }: ValuationHistoryProps) {
  const [valuations, setValuations] = useState<Valuation[]>([]);
  const [depreciation, setDepreciation] = useState<DepreciationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newValuation, setNewValuation] = useState({
    value: '',
    valuationType: 'manual',
    source: '',
    notes: '',
  });

  async function fetchValuations() {
    try {
      const res = await fetch(`/api/items/${itemId}/valuations`);
      if (res.ok) {
        const data = await res.json();
        setValuations(data.valuations || []);
        setDepreciation(data.depreciation || null);
      }
    } catch (error) {
      logError(error, { componentName: 'ValuationHistory', userAction: 'fetchValuations' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchValuations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const handleAddValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValuation.value) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/items/${itemId}/valuations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newValuation),
      });

      if (res.ok) {
        await fetchValuations();
        setShowAddForm(false);
        setNewValuation({ value: '', valuationType: 'manual', source: '', notes: '' });
      }
    } catch (error) {
      logError(error, { componentName: 'ValuationHistory', userAction: 'addValuation' });
    } finally {
      setSubmitting(false);
    }
  };

  const getTrendIcon = () => {
    if (!depreciation) return <Minus className="h-5 w-5 text-gray-400" />;
    switch (depreciation.trend) {
      case 'appreciating':
        return <TrendingUp className="h-5 w-5 text-green-500" />;
      case 'depreciating':
        return <TrendingDown className="h-5 w-5 text-red-500" />;
      default:
        return <Minus className="h-5 w-5 text-gray-400" />;
    }
  };

  const formatCurrency = (value: string | number) => {
    const num = typeof value === 'string' ? parseFloat(value) : value;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(num);
  };

  if (loading) {
    return <div className="animate-pulse bg-gray-100 rounded-lg h-48"></div>;
  }

  return (
    <div className="bg-white shadow rounded-lg mt-6">
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <DollarSign className="h-5 w-5 text-gray-400" />
          <h2 className="text-lg font-medium text-gray-900">Valuation History</h2>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center px-3 py-1.5 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <Plus className="h-4 w-4 mr-1" />
          Record Value
        </button>
      </div>

      <div className="px-6 py-4">
        {/* Current Value Summary */}
        <div className="flex items-center justify-between mb-6 p-4 bg-gray-50 rounded-lg">
          <div>
            <p className="text-sm text-gray-500">Current Value</p>
            <p className="text-2xl font-bold text-gray-900">
              {currentValue ? formatCurrency(currentValue) : 'Not set'}
            </p>
          </div>
          {depreciation && depreciation.dataPoints >= 2 && (
            <div className="text-right">
              <div className="flex items-center justify-end space-x-2">
                {getTrendIcon()}
                <span
                  className={`text-sm font-medium ${
                    depreciation.trend === 'appreciating'
                      ? 'text-green-600'
                      : depreciation.trend === 'depreciating'
                        ? 'text-red-600'
                        : 'text-gray-600'
                  }`}
                >
                  {depreciation.trend === 'stable'
                    ? 'Stable'
                    : `${(depreciation.rate * 100).toFixed(1)}% / year`}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Based on {depreciation.dataPoints} data points
              </p>
            </div>
          )}
        </div>

        {/* Add Valuation Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddValuation}
            className="mb-6 p-4 border border-gray-200 rounded-lg"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700">Value</label>
                <div className="mt-1 relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-gray-500 sm:text-sm">$</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newValuation.value}
                    onChange={(e) => setNewValuation({ ...newValuation, value: e.target.value })}
                    className="block w-full pl-7 pr-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Type</label>
                <select
                  value={newValuation.valuationType}
                  onChange={(e) =>
                    setNewValuation({ ...newValuation, valuationType: e.target.value })
                  }
                  className="mt-1 block w-full pl-3 pr-10 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                >
                  <option value="manual">Manual Estimate</option>
                  <option value="purchase">Purchase Price</option>
                  <option value="appraisal">Professional Appraisal</option>
                  <option value="market">Market Research</option>
                  <option value="insurance">Insurance Value</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Source (optional)</label>
                <input
                  type="text"
                  value={newValuation.source}
                  onChange={(e) => setNewValuation({ ...newValuation, source: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  placeholder="e.g., eBay, Appraiser name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Notes (optional)</label>
                <input
                  type="text"
                  value={newValuation.notes}
                  onChange={(e) => setNewValuation({ ...newValuation, notes: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  placeholder="Any additional notes"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-blue-600 border border-transparent rounded-md text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Valuation'}
              </button>
            </div>
          </form>
        )}

        {/* Valuation Timeline */}
        {valuations.length > 0 ? (
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-700">History</h3>
            <div className="flow-root">
              <ul className="-mb-8">
                {valuations.map((valuation, idx) => (
                  <li key={valuation.id}>
                    <div className="relative pb-8">
                      {idx !== valuations.length - 1 && (
                        <span
                          className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <DollarSign className="h-4 w-4 text-blue-600" />
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-gray-900 flex items-baseline justify-between">
                            <span className="font-medium">{formatCurrency(valuation.value)}</span>
                            <span className="text-gray-500 text-xs">
                              {new Date(valuation.valuedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-gray-500">
                            {valuation.valuationType.replace('_', ' ')}
                            {valuation.source && ` · ${valuation.source}`}
                          </p>
                          {valuation.notes && (
                            <p className="mt-1 text-xs text-gray-600">{valuation.notes}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="text-center py-6 text-gray-500">
            <DollarSign className="mx-auto h-12 w-12 text-gray-300" />
            <p className="mt-2 text-sm">No valuation history yet</p>
            <p className="text-xs">Record values over time to track appreciation/depreciation</p>
          </div>
        )}
      </div>
    </div>
  );
}
