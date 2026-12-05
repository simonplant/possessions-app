'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { logError } from '@/lib/error-logger';
import type { PlaceTree } from '@/domain/types';

export default function NewContainerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [locations, setLocations] = useState<PlaceTree>([]);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [selectedArea, setSelectedArea] = useState('');

  // Load the place tree on mount: locations, each with its areas as children
  useEffect(() => {
    fetch('/api/locations')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load locations');
        return r.json();
      })
      .then((body) => setLocations(body.data))
      .catch((err) => {
        logError(err, { route: '/containers/new', userAction: 'loadLocations' });
        setError('Failed to load locations');
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const description = String(formData.get('description') ?? '').trim();
    const label = String(formData.get('label') ?? '').trim();
    const data = {
      name: formData.get('name'),
      areaId: selectedArea,
      ...(description && { description }),
      ...(label && { label }),
    };

    try {
      const response = await fetch('/api/containers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Failed to create container');
      }

      router.push(`/containers/${body.data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(false);
    }
  };

  const areas = locations.find((l) => l.id === selectedLocation)?.children ?? [];

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          href="/containers"
          className="text-sm text-primary hover:text-primary flex items-center"
        >
          ← Back to containers
        </Link>
      </div>

      <div className="bg-background shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-foreground mb-6">New Container</h1>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-muted-foreground">
              Name *
            </label>
            <input
              type="text"
              name="name"
              id="name"
              required
              className="mt-1 block w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring"
              placeholder="e.g., Box 12, Winter Clothes Bin"
            />
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-muted-foreground">
              Description
            </label>
            <textarea
              name="description"
              id="description"
              rows={3}
              className="mt-1 block w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring"
              placeholder="Add details about this container..."
            />
          </div>

          {/* Place: a container sits in an area */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">Where it is *</h3>

            <div className="p-4 bg-blue-50 rounded-lg border-l-4 border-blue-500">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="locationId"
                    className="block text-sm font-medium text-muted-foreground mb-1"
                  >
                    Location
                  </label>
                  <select
                    id="locationId"
                    required
                    value={selectedLocation}
                    onChange={(e) => {
                      setSelectedLocation(e.target.value);
                      setSelectedArea('');
                    }}
                    className="w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring"
                  >
                    <option value="">Select a location</option>
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="areaId"
                    className="block text-sm font-medium text-muted-foreground mb-1"
                  >
                    Area
                  </label>
                  <select
                    id="areaId"
                    required
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    disabled={!selectedLocation}
                    className="w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring disabled:bg-muted"
                  >
                    <option value="">Select an area</option>
                    {areas.map((area) => (
                      <option key={area.id} value={area.id}>
                        {area.name}
                      </option>
                    ))}
                  </select>
                  {selectedLocation && areas.length === 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      This location has no areas.{' '}
                      <Link
                        href={`/locations/${selectedLocation}/areas/setup`}
                        className="text-primary hover:underline"
                      >
                        Add one
                      </Link>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Label/QR Code */}
          <div>
            <label htmlFor="label" className="block text-sm font-medium text-muted-foreground">
              Label / QR Code
            </label>
            <input
              type="text"
              name="label"
              id="label"
              className="mt-1 block w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring"
              placeholder="e.g., QR-12345"
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4">
            <Link
              href="/containers"
              className="px-4 py-2 border border-border rounded-md text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Container'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
