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
    if (!depreciation) return <Minus className="h-5 w-5 text-muted-foreground" />;
    switch (depreciation.trend) {
      case 'appreciating':
        return <TrendingUp className="h-5 w-5 text-green-500" />;
      case 'depreciating':
        return <TrendingDown className="h-5 w-5 text-destructive" />;
      default:
        return <Minus className="h-5 w-5 text-muted-foreground" />;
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
    return <div className="animate-pulse bg-muted rounded-lg h-48"></div>;
  }

  return (
    <div className="bg-background shadow rounded-lg mt-6">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <DollarSign className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-lg font-medium text-foreground">Valuation History</h2>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center px-3 py-1.5 border border-border rounded-md text-sm font-medium text-muted-foreground hover:bg-muted"
        >
          <Plus className="h-4 w-4 mr-1" />
          Record Value
        </button>
      </div>

      <div className="px-6 py-4">
        {/* Current Value Summary */}
        <div className="flex items-center justify-between mb-6 p-4 bg-muted rounded-lg">
          <div>
            <p className="text-sm text-muted-foreground">Current Value</p>
            <p className="text-2xl font-bold text-foreground">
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
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                  }`}
                >
                  {depreciation.trend === 'stable'
                    ? 'Stable'
                    : `${(depreciation.rate * 100).toFixed(1)}% / year`}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Based on {depreciation.dataPoints} data points
              </p>
            </div>
          )}
        </div>

        {/* Add Valuation Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddValuation}
            className="mb-6 p-4 border border-border rounded-lg"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-muted-foreground">Value</label>
                <div className="mt-1 relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-muted-foreground sm:text-sm">$</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newValuation.value}
                    onChange={(e) => setNewValuation({ ...newValuation, value: e.target.value })}
                    className="block w-full pl-7 pr-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground">Type</label>
                <select
                  value={newValuation.valuationType}
                  onChange={(e) =>
                    setNewValuation({ ...newValuation, valuationType: e.target.value })
                  }
                  className="mt-1 block w-full pl-3 pr-10 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                >
                  <option value="manual">Manual Estimate</option>
                  <option value="purchase">Purchase Price</option>
                  <option value="appraisal">Professional Appraisal</option>
                  <option value="market">Market Research</option>
                  <option value="insurance">Insurance Value</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground">Source (optional)</label>
                <input
                  type="text"
                  value={newValuation.source}
                  onChange={(e) => setNewValuation({ ...newValuation, source: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="e.g., eBay, Appraiser name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-muted-foreground">Notes (optional)</label>
                <input
                  type="text"
                  value={newValuation.notes}
                  onChange={(e) => setNewValuation({ ...newValuation, notes: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-border rounded-md focus:ring-ring focus:border-ring sm:text-sm"
                  placeholder="Any additional notes"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 border border-border rounded-md text-sm font-medium text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-primary border border-transparent rounded-md text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Valuation'}
              </button>
            </div>
          </form>
        )}

        {/* Valuation Timeline */}
        {valuations.length > 0 ? (
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">History</h3>
            <div className="flow-root">
              <ul className="-mb-8">
                {valuations.map((valuation, idx) => (
                  <li key={valuation.id}>
                    <div className="relative pb-8">
                      {idx !== valuations.length - 1 && (
                        <span
                          className="absolute top-4 left-4 -ml-px h-full w-0.5 bg-muted"
                          aria-hidden="true"
                        />
                      )}
                      <div className="relative flex space-x-3">
                        <div>
                          <span className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center">
                            <DollarSign className="h-4 w-4 text-primary" />
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-foreground flex items-baseline justify-between">
                            <span className="font-medium">{formatCurrency(valuation.value)}</span>
                            <span className="text-muted-foreground text-xs">
                              {new Date(valuation.valuedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {valuation.valuationType.replace('_', ' ')}
                            {valuation.source && ` · ${valuation.source}`}
                          </p>
                          {valuation.notes && (
                            <p className="mt-1 text-xs text-muted-foreground">{valuation.notes}</p>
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
          <div className="text-center py-6 text-muted-foreground">
            <DollarSign className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-2 text-sm">No valuation history yet</p>
            <p className="text-xs">Record values over time to track appreciation/depreciation</p>
          </div>
        )}
      </div>
    </div>
  );
}
