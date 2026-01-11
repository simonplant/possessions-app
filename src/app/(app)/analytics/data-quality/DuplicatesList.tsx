'use client';

import Link from 'next/link';
import type { DuplicatePair } from '@/services/duplicate-detection';

interface DuplicatesListProps {
  duplicatePairs: DuplicatePair[];
}

export function DuplicatesList({ duplicatePairs }: DuplicatesListProps) {
  if (duplicatePairs.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {duplicatePairs.map((pair, index) => (
        <div key={index} className="border border-orange-200 rounded-lg p-4 bg-orange-50">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-orange-800">
              {pair.confidence}% confidence
            </span>
            <span className="text-xs text-orange-600">
              {pair.reasons[0]?.description || 'Similar items'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[pair.item1, pair.item2].map((item) => (
              <Link
                key={item.id}
                href={`/items/${item.id}`}
                className="flex items-center p-3 bg-white rounded-lg hover:shadow-md transition-shadow"
              >
                <div className="flex-shrink-0 w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden">
                  {item.images && item.images.length > 0 ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.images[0]}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl">📦</span>
                  )}
                </div>
                <div className="ml-3 flex-1 min-w-0">
                  <div className="font-medium text-gray-900 truncate">{item.name}</div>
                  <div className="text-sm text-gray-500">
                    {item.category && <span>{item.category}</span>}
                    {item.value && <span className="ml-2">${item.value}</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
