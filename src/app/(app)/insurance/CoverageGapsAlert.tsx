'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface Item {
  id: string;
  name: string;
  category: string | null;
  currentValue: string | null;
  value: string | null;
}

interface CoverageGapsAlertProps {
  items: Item[];
}

export function CoverageGapsAlert({ items }: CoverageGapsAlertProps) {
  const [expanded, setExpanded] = useState(false);

  const displayItems = expanded ? items : items.slice(0, 5);
  const totalUncoveredValue = items.reduce((sum, item) => {
    const value = parseFloat(item.currentValue || item.value || '0');
    return sum + value;
  }, 0);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 mb-8">
      <div className="flex items-start space-x-3">
        <div className="p-2 bg-amber-100 rounded-lg">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
        </div>
        <div className="flex-1">
          <h3 className="font-medium text-amber-900">Coverage Gaps Detected</h3>
          <p className="text-sm text-amber-700 mt-1">
            {items.length} item{items.length !== 1 ? 's' : ''} worth{' '}
            <span className="font-semibold">{formatCurrency(totalUncoveredValue)}</span> may not be
            covered by insurance
          </p>

          {/* Items List */}
          <div className="mt-4 space-y-2">
            {displayItems.map((item) => {
              const value = parseFloat(item.currentValue || item.value || '0');
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2 border-b border-amber-200 last:border-0"
                >
                  <div className="flex items-center space-x-3">
                    <Link
                      href={`/items/${item.id}`}
                      className="text-sm font-medium text-amber-900 hover:text-amber-700 flex items-center"
                    >
                      {item.name}
                      <ExternalLink className="h-3 w-3 ml-1" />
                    </Link>
                    {item.category && (
                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded">
                        {item.category}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-medium text-amber-900">
                    {formatCurrency(value)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Expand/Collapse Button */}
          {items.length > 5 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-3 text-sm text-amber-700 hover:text-amber-800 flex items-center"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4 mr-1" />
                  Show less
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 mr-1" />
                  Show {items.length - 5} more items
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
