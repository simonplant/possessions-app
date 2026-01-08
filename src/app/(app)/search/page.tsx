'use client';

import { Search as SearchIcon } from 'lucide-react';

export default function SearchPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <SearchIcon className="h-8 w-8 text-gray-600" />
        <h1 className="text-2xl font-bold text-gray-900">Search</h1>
      </div>

      <div className="bg-gray-50 rounded-lg p-8 text-center">
        <p className="text-gray-600">
          Search functionality coming soon. You will be able to search across all your items, containers, and locations.
        </p>
      </div>
    </div>
  );
}
