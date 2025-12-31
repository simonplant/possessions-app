'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

type Home = { id: string; name: string; rooms: { id: string; name: string }[] };
type StorageUnit = { id: string; name: string; boxes: { id: string; label: string }[] };

export default function NewItemPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [homes, setHomes] = useState<Home[]>([]);
  const [storageUnits, setStorageUnits] = useState<StorageUnit[]>([]);
  const [selectedHome, setSelectedHome] = useState('');
  const [selectedStorage, setSelectedStorage] = useState('');

  // Load homes and storage units on mount
  useEffect(() => {
    Promise.all([
      fetch('/api/homes').then(r => r.json()),
      fetch('/api/storage').then(r => r.json())
    ]).then(([homesData, storageData]) => {
      setHomes(homesData);
      setStorageUnits(storageData);
    });
  }, []);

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
      status: formData.get('status'),
      roomId: formData.get('roomId') || null,
      boxId: formData.get('boxId') || null,
      customLocation: formData.get('customLocation'),
      notes: formData.get('notes'),
      images: uploadedImages,
    };

    try {
      const response = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create item');
      }

      router.push('/items');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <Link
          href="/items"
          className="text-sm text-blue-600 hover:text-blue-500 flex items-center"
        >
          ← Back to items
        </Link>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Add New Item</h1>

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
                defaultValue="1"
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
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="0.00"
              />
            </div>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="status" className="block text-sm font-medium text-gray-700">
              Status
            </label>
            <select
              name="status"
              id="status"
              defaultValue="in_home"
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="in_home">In Home</option>
              <option value="in_storage">In Storage</option>
              <option value="packed">Packed</option>
              <option value="in_transit">In Transit</option>
              <option value="unpacked">Unpacked</option>
              <option value="to_sell">To Sell</option>
              <option value="sold">Sold</option>
              <option value="donated">Donated</option>
            </select>
          </div>

          {/* Location Assignment */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-gray-700">Location</h3>

            {/* Home & Room */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 p-4 bg-gray-50 rounded-lg">
              <div>
                <label htmlFor="homeId" className="block text-sm font-medium text-gray-700 mb-1">
                  Home
                </label>
                <select
                  name="homeId"
                  id="homeId"
                  value={selectedHome}
                  onChange={(e) => setSelectedHome(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">None</option>
                  {homes.map(home => (
                    <option key={home.id} value={home.id}>{home.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="roomId" className="block text-sm font-medium text-gray-700 mb-1">
                  Room
                </label>
                <select
                  name="roomId"
                  id="roomId"
                  disabled={!selectedHome}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                >
                  <option value="">None</option>
                  {selectedHome && homes.find(h => h.id === selectedHome)?.rooms.map(room => (
                    <option key={room.id} value={room.id}>{room.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Storage Unit & Box */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 p-4 bg-gray-50 rounded-lg">
              <div>
                <label htmlFor="storageId" className="block text-sm font-medium text-gray-700 mb-1">
                  Storage Unit
                </label>
                <select
                  name="storageId"
                  id="storageId"
                  value={selectedStorage}
                  onChange={(e) => setSelectedStorage(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">None</option>
                  {storageUnits.map(unit => (
                    <option key={unit.id} value={unit.id}>{unit.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="boxId" className="block text-sm font-medium text-gray-700 mb-1">
                  Box
                </label>
                <select
                  name="boxId"
                  id="boxId"
                  disabled={!selectedStorage}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                >
                  <option value="">None</option>
                  {selectedStorage && storageUnits.find(u => u.id === selectedStorage)?.boxes.map(box => (
                    <option key={box.id} value={box.id}>{box.label}</option>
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
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              placeholder="Additional notes..."
            />
          </div>

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4">
            <Link
              href="/items"
              className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
