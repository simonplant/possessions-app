'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Package, MapPin, ArrowLeft, Edit, Trash2, Lock, Unlock, MoveRight } from 'lucide-react';

type Container = {
  id: string;
  name: string;
  type?: string;
  description?: string;
  label?: string;
  isSealed: boolean;
  isPacked: boolean;
  currentProperty?: {
    id: string;
    name: string;
  };
  currentLocation?: {
    id: string;
    name: string;
  };
  items?: any[];
};

export default function ContainerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [container, setContainer] = useState<Container | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadContainer();
  }, [params.id]);

  async function loadContainer() {
    try {
      const response = await fetch(`/api/containers/${params.id}`);
      if (!response.ok) {
        throw new Error('Failed to load container');
      }
      const data = await response.json();
      setContainer(data.data);
    } catch (err) {
      setError('Failed to load container');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!confirm('Are you sure you want to delete this container?')) {
      return;
    }

    try {
      const response = await fetch(`/api/containers/${params.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete container');
      }

      router.push('/containers');
    } catch (err) {
      alert('Failed to delete container');
      console.error(err);
    }
  }

  async function handleSeal() {
    try {
      const response = await fetch(`/api/containers/${params.id}/seal`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to seal container');
      }

      await loadContainer();
    } catch (err) {
      alert('Failed to seal container');
      console.error(err);
    }
  }

  async function handleUnseal() {
    try {
      const response = await fetch(`/api/containers/${params.id}/unseal`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to unseal container');
      }

      await loadContainer();
    } catch (err) {
      alert('Failed to unseal container');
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

  if (error || !container) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-red-600">{error || 'Container not found'}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-4 mb-4">
            <Link
              href="/containers"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold text-gray-900">{container.name}</h1>
                {container.isSealed && (
                  <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm rounded-full flex items-center gap-1">
                    <Lock className="w-4 h-4" />
                    Sealed
                  </span>
                )}
                {container.type && (
                  <span className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full capitalize">
                    {container.type}
                  </span>
                )}
              </div>
              {container.label && (
                <p className="mt-2 text-gray-600">Label: {container.label}</p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleDelete}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete container"
              >
                <Trash2 className="w-5 h-5" />
              </button>
              <Link
                href={`/containers/${container.id}/edit`}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Edit className="w-4 h-4" />
                Edit
              </Link>
            </div>
          </div>

          {/* Stats and Actions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-600">Items</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {container.items?.length || 0}
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4">
              <div className="text-sm text-gray-600">Status</div>
              <div className="text-lg font-medium text-gray-900 mt-1">
                {container.isSealed ? 'Sealed' : 'Open'}
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 flex items-center gap-3">
              {container.isSealed ? (
                <button
                  onClick={handleUnseal}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium"
                >
                  <Unlock className="w-4 h-4" />
                  Unseal Container
                </button>
              ) : (
                <button
                  onClick={handleSeal}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors text-sm font-medium"
                >
                  <Lock className="w-4 h-4" />
                  Seal for Moving
                </button>
              )}

              <Link
                href={`/containers/${container.id}/move`}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                <MoveRight className="w-4 h-4" />
                Move Container
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Location Info */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Current Location</h2>

          {container.currentProperty ? (
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-blue-600 mt-0.5" />
              <div>
                <p className="font-medium text-gray-900">
                  {container.currentProperty.name}
                </p>
                {container.currentLocation && (
                  <p className="text-sm text-gray-600 mt-1">
                    {container.currentLocation.name}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-gray-500 italic">Location not set</p>
          )}
        </div>

        {/* Description */}
        {container.description && (
          <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Description</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{container.description}</p>
          </div>
        )}

        {/* Items Section */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Items in Container</h2>
              <p className="text-gray-600 text-sm mt-1">
                {container.items?.length || 0} item{container.items?.length !== 1 ? 's' : ''}
              </p>
            </div>
            {!container.isSealed && (
              <Link
                href={`/items/new?containerId=${container.id}`}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
              >
                <Package className="w-4 h-4" />
                Add Item
              </Link>
            )}
          </div>

          {!container.items || container.items.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
              <Package className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600">No items in this container</p>
              {container.isSealed && (
                <p className="text-sm text-gray-500 mt-1">
                  Unseal the container to add items
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {container.items.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${item.id}`}
                  className="block border border-gray-200 rounded-lg p-4 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900">{item.name}</h3>
                      {item.category && (
                        <p className="text-sm text-gray-600 mt-1">{item.category}</p>
                      )}
                    </div>
                    {item.quantity && item.quantity > 1 && (
                      <span className="text-sm text-gray-600">Qty: {item.quantity}</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
