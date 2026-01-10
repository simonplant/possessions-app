'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { logError } from '@/lib/error-logger';

type Property = {
  id: string;
  name: string;
  type: string;
  locations?: Location[];
};

type Location = {
  id: string;
  name: string;
};

export default function NewContainerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [properties, setProperties] = useState<Property[]>([]);
  const [selectedProperty, setSelectedProperty] = useState('');

  // Load properties on mount
  useEffect(() => {
    fetch('/api/properties')
      .then((r) => r.json())
      .then((data) => {
        setProperties(data.data || data || []);
      })
      .catch((err) => {
        logError(err, { route: '/containers/new', userAction: 'loadProperties' });
        setError('Failed to load properties');
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name'),
      type: formData.get('type'),
      description: formData.get('description'),
      currentPropertyId: formData.get('propertyId') || null,
      currentLocationId: formData.get('locationId') || null,
      label: formData.get('label'),
      isSealed: formData.get('isSealed') === 'on',
      isPacked: formData.get('isPacked') === 'on',
    };

    try {
      const response = await fetch('/api/containers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create container');
      }

      const result = await response.json();
      router.push(`/containers/${result.id || result.data?.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(false);
    }
  };

  const selectedPropertyData = properties.find((p) => p.id === selectedProperty);

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          href="/containers"
          className="text-sm text-blue-600 hover:text-blue-500 flex items-center"
        >
          ← Back to containers
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">New Container</h1>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700">
              Name *
            </label>
            <input
              type="text"
              name="name"
              id="name"
              required
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="e.g., Box 12, Winter Clothes Bin"
            />
          </div>

          {/* Type */}
          <div>
            <label htmlFor="type" className="block text-sm font-medium text-gray-700">
              Type
            </label>
            <select
              name="type"
              id="type"
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="box">Box</option>
              <option value="bin">Bin</option>
              <option value="tote">Tote</option>
              <option value="suitcase">Suitcase</option>
              <option value="crate">Crate</option>
              <option value="bag">Bag</option>
              <option value="trunk">Trunk</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700">
              Description
            </label>
            <textarea
              name="description"
              id="description"
              rows={3}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Add details about this container..."
            />
          </div>

          {/* Location */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-700">Current Location (Optional)</h3>

            <div className="p-4 bg-blue-50 rounded-lg border-l-4 border-blue-500">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="propertyId"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Property
                  </label>
                  <select
                    name="propertyId"
                    id="propertyId"
                    value={selectedProperty}
                    onChange={(e) => setSelectedProperty(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">None</option>
                    {properties.map((property) => (
                      <option key={property.id} value={property.id}>
                        {property.name} ({property.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="locationId"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Location
                  </label>
                  <select
                    name="locationId"
                    id="locationId"
                    disabled={!selectedProperty}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                  >
                    <option value="">None</option>
                    {selectedPropertyData?.locations?.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Label/QR Code */}
          <div>
            <label htmlFor="label" className="block text-sm font-medium text-gray-700">
              Label / QR Code
            </label>
            <input
              type="text"
              name="label"
              id="label"
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="e.g., QR-12345"
            />
          </div>

          {/* State Checkboxes */}
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-gray-700">State</h3>

            <div className="flex items-center">
              <input
                type="checkbox"
                name="isPacked"
                id="isPacked"
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="isPacked" className="ml-2 block text-sm text-gray-700">
                Container is packed (contains items)
              </label>
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                name="isSealed"
                id="isSealed"
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="isSealed" className="ml-2 block text-sm text-gray-700">
                Container is sealed (ready for moving)
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4">
            <Link
              href="/containers"
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Container'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
