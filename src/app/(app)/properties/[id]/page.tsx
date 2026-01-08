'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { MapPin, Trash2, ArrowLeft, DollarSign, Plus, Package, Box, ChevronRight } from 'lucide-react';
import { differenceInMonths } from 'date-fns';

type Property = {
  id: string;
  name: string;
  type: string;
  address?: string;
  notes?: string;
  monthlyCost?: string;
  costStartDate?: string;
  locations?: Location[];
  items?: { id: string; name: string; category?: string; state?: string; currentLocationId?: string }[];
  containers?: { id: string; name: string; type?: string; currentLocationId?: string }[];
};

type Location = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  floor?: string;
};

// Helper to count items and containers per location
function getLocationCounts(
  locationId: string,
  items?: Property['items'],
  containers?: Property['containers']
) {
  const itemCount = items?.filter((i) => i.currentLocationId === locationId).length || 0;
  const containerCount = containers?.filter((c) => c.currentLocationId === locationId).length || 0;
  return { itemCount, containerCount };
}

export default function PropertyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadProperty() {
    try {
      const response = await fetch(`/api/properties/${params.id}`);
      if (!response.ok) {
        throw new Error('Failed to load property');
      }
      const data = await response.json();
      setProperty(data.data);
    } catch (err) {
      setError('Failed to load property');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadProperty(); }, [params.id]);

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this property? This will also delete all locations within it.')) {
      return;
    }

    try {
      const response = await fetch(`/api/properties/${params.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete property');
      }

      router.push('/properties');
    } catch (err) {
      alert('Failed to delete property');
      console.error(err);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-red-600">{error || 'Property not found'}</div>
      </div>
    );
  }

  const propertyTypeLabels = {
    home: 'Home',
    storage_unit: 'Storage Unit',
    office: 'Office',
    other: 'Other',
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Link
              href="/properties"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold text-gray-900">{property.name}</h1>
                <span className="px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
                  {propertyTypeLabels[property.type as keyof typeof propertyTypeLabels] || property.type}
                </span>
              </div>
              {property.address && (
                <p className="mt-2 text-gray-600">{property.address}</p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleDelete}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete property"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-600">Locations</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {property.locations?.length || 0}
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-600">Items</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {property.items?.length || 0}
              </div>
            </div>
            {property.monthlyCost && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="text-sm text-gray-600">Monthly Cost</div>
                <div className="text-2xl font-bold text-gray-900 mt-1 flex items-center gap-1">
                  <DollarSign className="w-5 h-5" />
                  {property.monthlyCost}
                </div>
              </div>
            )}
          </div>

          {/* Enhanced Cost Display */}
          {property.monthlyCost && parseFloat(property.monthlyCost) > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mt-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-blue-900 flex items-center gap-2">
                    <DollarSign className="w-5 h-5" />
                    Storage Cost
                  </h3>
                  {property.costStartDate && (
                    <p className="text-sm text-blue-700 mt-1">
                      Active since{' '}
                      {new Date(property.costStartDate).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-blue-900">
                    ${parseFloat(property.monthlyCost).toFixed(2)}
                    <span className="text-sm font-normal text-blue-700">/month</span>
                  </p>
                  {property.costStartDate && (
                    <p className="text-sm text-blue-700 mt-1">
                      Total: $
                      {(
                        differenceInMonths(new Date(), new Date(property.costStartDate)) *
                        parseFloat(property.monthlyCost)
                      ).toFixed(2)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Locations Section */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Locations</h2>
              <p className="text-gray-600 text-sm mt-1">
                Rooms, zones, and areas within this property
              </p>
            </div>
            <Link
              href={`/properties/${params.id}/locations/setup`}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Locations</span>
              <span className="sm:hidden">Add</span>
            </Link>
          </div>

          {!property.locations || property.locations.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
              <MapPin className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600">No locations yet</p>
              <p className="text-sm text-gray-500 mt-1">
                Add locations to organize items within this property
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {property.locations.map((location) => {
                const { itemCount, containerCount } = getLocationCounts(
                  location.id,
                  property.items,
                  property.containers
                );
                return (
                  <Link
                    key={location.id}
                    href={`/properties/${params.id}/locations/${location.id}`}
                    className="block border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:shadow-md transition-all min-h-[44px]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-blue-50 rounded">
                        <MapPin className="w-4 h-4 text-blue-600" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-gray-900 truncate">
                          {location.name}
                        </h3>
                        {location.type && (
                          <p className="text-sm text-gray-600 capitalize mt-1">
                            {location.type}
                          </p>
                        )}
                        {location.floor && (
                          <p className="text-xs text-gray-500 mt-1">
                            {location.floor}
                          </p>
                        )}
                        {/* Item and container counts */}
                        <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
                          <span className="flex items-center gap-1">
                            <Package className="w-3.5 h-3.5" aria-hidden="true" />
                            {itemCount} item{itemCount !== 1 ? 's' : ''}
                          </span>
                          <span className="flex items-center gap-1">
                            <Box className="w-3.5 h-3.5" aria-hidden="true" />
                            {containerCount} container{containerCount !== 1 ? 's' : ''}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-gray-400 flex-shrink-0" aria-hidden="true" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Notes */}
        {property.notes && (
          <div className="bg-white rounded-lg border border-gray-200 p-6 mt-6">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Notes</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{property.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}
