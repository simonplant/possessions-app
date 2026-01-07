'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

type Property = {
  id: string;
  name: string;
  type: string;
  locations?: { id: string; name: string }[];
};

type Container = {
  id: string;
  name: string;
  currentPropertyId?: string;
  currentLocationId?: string;
};

type Item = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  subCategory: string | null;
  quantity: number | null;
  value: string | null;
  state: string;
  currentPropertyId: string | null;
  currentLocationId: string | null;
  currentContainerId: string | null;
  customLocation: string | null;
  notes: string | null;
  images: string[] | null;
};

export default function EditItemPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [item, setItem] = useState<Item | null>(null);

  const [properties, setProperties] = useState<Property[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [selectedProperty, setSelectedProperty] = useState('');
  const [selectedContainer, setSelectedContainer] = useState('');

  // Load item data, properties, and containers on mount
  useEffect(() => {
    Promise.all([
      fetch(`/api/items/${params.id}`).then(r => r.json()),
      fetch('/api/properties').then(r => r.json()),
      fetch('/api/containers').then(r => r.json())
    ]).then(([itemData, propsData, containersData]) => {
      const loadedItem = itemData.item || itemData;
      setItem(loadedItem);
      setUploadedImages(loadedItem.images || []);
      setProperties(propsData.data || propsData || []);
      setContainers(containersData.data || containersData || []);

      // Set selected property/container based on item's current location
      if (loadedItem.currentPropertyId) {
        setSelectedProperty(loadedItem.currentPropertyId);
      }
      if (loadedItem.currentContainerId) {
        setSelectedContainer(loadedItem.currentContainerId);
      }
    }).catch(err => {
      console.error('Failed to load item data:', err);
      setError('Failed to load item data');
    });
  }, [params.id]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setError('');

    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to upload image');
        }

        const data = await response.json();
        return data.url;
      });

      const urls = await Promise.all(uploadPromises);
      setUploadedImages((prev) => [...prev, ...urls]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (url: string) => {
    setUploadedImages((prev) => prev.filter((img) => img !== url));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name'),
      description: formData.get('description'),
      category: formData.get('category'),
      subCategory: formData.get('subCategory'),
      quantity: formData.get('quantity'),
      value: formData.get('value'),
      state: formData.get('state'),
      currentPropertyId: formData.get('propertyId') || null,
      currentLocationId: formData.get('locationId') || null,
      currentContainerId: formData.get('containerId') || null,
      customLocation: formData.get('customLocation'),
      notes: formData.get('notes'),
      images: uploadedImages,
    };

    try {
      const response = await fetch(`/api/items/${params.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update item');
      }

      router.push(`/items/${params.id}`);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  const selectedPropertyData = properties.find(p => p.id === selectedProperty);

  if (!item) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white shadow rounded-lg p-6">
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          href={`/items/${params.id}`}
          className="text-sm text-blue-600 hover:text-blue-500 flex items-center"
        >
          ← Back to item
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Edit Item</h1>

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
              defaultValue={item.name}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="e.g., Living Room Couch"
            />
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
              defaultValue={item.description || ''}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Add details about this item..."
            />
          </div>

          {/* Images */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Images
            </label>

            {/* Upload Button */}
            <div className="mb-4">
              <label className="cursor-pointer inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50">
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,image/heic"
                  multiple
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="hidden"
                />
                {uploading ? 'Uploading...' : '📷 Upload Images'}
              </label>
              <p className="mt-1 text-sm text-gray-500">
                JPEG, PNG, WebP, or HEIC. Max 10MB per image.
              </p>
            </div>

            {/* Image Previews */}
            {uploadedImages.length > 0 && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {uploadedImages.map((url, index) => (
                  <div key={url} className="relative group">
                    <Image
                      src={url}
                      alt={`Upload ${index + 1}`}
                      width={200}
                      height={200}
                      className="w-full h-40 object-cover rounded-lg border border-gray-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(url)}
                      className="absolute top-2 right-2 bg-red-600 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Category & Sub-category */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-gray-700">
                Category
              </label>
              <input
                type="text"
                name="category"
                id="category"
                defaultValue={item.category || ''}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., Furniture"
              />
            </div>

            <div>
              <label htmlFor="subCategory" className="block text-sm font-medium text-gray-700">
                Sub-category
              </label>
              <input
                type="text"
                name="subCategory"
                id="subCategory"
                defaultValue={item.subCategory || ''}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., Seating"
              />
            </div>
          </div>

          {/* Quantity & Value */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="quantity" className="block text-sm font-medium text-gray-700">
                Quantity
              </label>
              <input
                type="number"
                name="quantity"
                id="quantity"
                min="1"
                defaultValue={item.quantity || 1}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="value" className="block text-sm font-medium text-gray-700">
                Value ($)
              </label>
              <input
                type="number"
                name="value"
                id="value"
                min="0"
                step="0.01"
                defaultValue={item.value || ''}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="0.00"
              />
            </div>
          </div>

          {/* State */}
          <div>
            <label htmlFor="state" className="block text-sm font-medium text-gray-700">
              State
            </label>
            <select
              name="state"
              id="state"
              defaultValue={item.state || 'ACTIVE'}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="ACTIVE">Active</option>
              <option value="STORED">Stored</option>
              <option value="PACKED">Packed</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="LOANED">Loaned</option>
              <option value="UNKNOWN">Unknown</option>
            </select>
          </div>

          {/* Location Assignment */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-700">Location</h3>

            {/* Property & Location */}
            <div className="p-4 bg-blue-50 rounded-lg border-l-4 border-blue-500">
              <p className="text-xs font-medium text-gray-600 mb-3">🏠 Property Location</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="propertyId" className="block text-sm font-medium text-gray-700 mb-1">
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
                    {properties.map(property => (
                      <option key={property.id} value={property.id}>
                        {property.name} ({property.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="locationId" className="block text-sm font-medium text-gray-700 mb-1">
                    Location
                  </label>
                  <select
                    name="locationId"
                    id="locationId"
                    disabled={!selectedProperty}
                    defaultValue={item.currentLocationId || ''}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                  >
                    <option value="">None</option>
                    {selectedPropertyData?.locations?.map(location => (
                      <option key={location.id} value={location.id}>{location.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Container */}
            <div className="p-4 bg-purple-50 rounded-lg border-l-4 border-purple-500">
              <p className="text-xs font-medium text-gray-600 mb-3">📦 Container</p>
              <div>
                <label htmlFor="containerId" className="block text-sm font-medium text-gray-700 mb-1">
                  Container
                </label>
                <select
                  name="containerId"
                  id="containerId"
                  value={selectedContainer}
                  onChange={(e) => setSelectedContainer(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">None</option>
                  {containers.map(container => (
                    <option key={container.id} value={container.id}>{container.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Custom Location */}
            <div>
              <label htmlFor="customLocation" className="block text-sm font-medium text-gray-700 mb-1">
                Custom Location (Optional)
              </label>
              <input
                type="text"
                name="customLocation"
                id="customLocation"
                defaultValue={item.customLocation || ''}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="e.g., Top shelf, Back corner"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-gray-700">
              Notes
            </label>
            <textarea
              name="notes"
              id="notes"
              rows={3}
              defaultValue={item.notes || ''}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Additional notes..."
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4">
            <Link
              href={`/items/${params.id}`}
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
