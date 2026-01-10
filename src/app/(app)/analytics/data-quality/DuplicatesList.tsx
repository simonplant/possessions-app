'use client';

import Link from 'next/link';

interface DuplicateGroup {
  items: Array<{
    id: string;
    name: string;
    category: string | null;
    value: string | null;
    currentBuildingId: string | null;
    currentLocationId: string | null;
    images: string[] | null;
  }>;
  similarity: number;
  reason: string;
}

interface DuplicatesListProps {
  duplicates: DuplicateGroup[];
}

export function DuplicatesList({ duplicates }: DuplicatesListProps) {
  if (duplicates.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {duplicates.map((group, index) => (
        <div key={index} className="border border-orange-200 rounded-lg p-4 bg-orange-50">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-orange-800">
              {Math.round(group.similarity * 100)}% similar
            </span>
            <span className="text-xs text-orange-600">{group.reason}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {group.items.map((item) => (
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
