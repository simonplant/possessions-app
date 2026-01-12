'use client';
import { logError } from '@/lib/error-logger';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Item = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  quantity: string | null;
  value: string | null;
  state: string | null;
  images: string[] | null;
  currentBuilding?: { id: string; name: string; type: string } | null;
  currentLocation?: { id: string; name: string } | null;
  currentContainer?: { id: string; name: string } | null;
};

type Building = {
  id: string;
  name: string;
  type: string;
  locations?: { id: string; name: string }[];
};

type Container = {
  id: string;
  name: string;
};

export function ItemsList({
  items,
  buildings,
  containers,
}: {
  items: Item[];
  buildings: Building[];
  containers: Container[];
}) {
  const router = useRouter();
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string>('');
  const [bulkStatus, setBulkStatus] = useState<string>('');
  const [bulkLocationType, setBulkLocationType] = useState<string>('');
  const [bulkLocationId, setBulkLocationId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const toggleItem = (itemId: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(itemId)) {
      newSelected.delete(itemId);
    } else {
      newSelected.add(itemId);
    }
    setSelectedItems(newSelected);
  };

  const toggleAll = () => {
    if (selectedItems.size === items.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(items.map((item) => item.id)));
    }
  };

  const handleBulkAction = async () => {
    if (selectedItems.size === 0 || !bulkAction) return;

    setLoading(true);
    try {
      const itemIds = Array.from(selectedItems);
      const data: {
        state?: string;
        locationType?: string;
        locationId?: string;
        containerId?: string;
      } = {};

      if (bulkAction === 'updateState' && bulkStatus) {
        data.state = bulkStatus;
      } else if (bulkAction === 'moveToLocation' && bulkLocationType) {
        data.locationType = bulkLocationType;
        if (bulkLocationType === 'location') {
          data.locationId = bulkLocationId;
        } else if (bulkLocationType === 'container') {
          data.containerId = bulkLocationId;
        }
      }

      const response = await fetch('/api/items/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: bulkAction, itemIds, data }),
      });

      if (!response.ok) {
        throw new Error('Bulk operation failed');
      }

      setSelectedItems(new Set());
      setBulkAction('');
      setBulkStatus('');
      setBulkLocationType('');
      setBulkLocationId('');
      router.refresh();
    } catch (error) {
      logError(error, { componentName: 'ItemsList', userAction: 'bulkAction' });
      alert('Failed to perform bulk action. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Bulk Actions Toolbar */}
      {selectedItems.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-blue-900">
              {selectedItems.size} item{selectedItems.size > 1 ? 's' : ''} selected
            </span>
            <button
              onClick={() => setSelectedItems(new Set())}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Clear selection
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={bulkAction}
              onChange={(e) => {
                setBulkAction(e.target.value);
                setBulkStatus('');
                setBulkLocationType('');
                setBulkLocationId('');
              }}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select action...</option>
              <option value="updateState">Change State</option>
              <option value="moveToLocation">Move to Location</option>
              <option value="delete">Delete Items</option>
            </select>

            {bulkAction === 'updateState' && (
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select state...</option>
                <option value="ACTIVE">Active</option>
                <option value="STORED">Stored</option>
                <option value="PACKED">Packed</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="LOANED">Loaned</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            )}

            {bulkAction === 'moveToLocation' && (
              <>
                <select
                  value={bulkLocationType}
                  onChange={(e) => {
                    setBulkLocationType(e.target.value);
                    setBulkLocationId('');
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">Select location type...</option>
                  <option value="location">Location</option>
                  <option value="container">Container</option>
                </select>

                {bulkLocationType === 'location' && (
                  <select
                    value={bulkLocationId}
                    onChange={(e) => setBulkLocationId(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select location...</option>
                    {buildings.flatMap((building) =>
                      (building.locations || []).map((location) => (
                        <option key={location.id} value={location.id}>
                          {building.name} - {location.name}
                        </option>
                      ))
                    )}
                  </select>
                )}

                {bulkLocationType === 'container' && (
                  <select
                    value={bulkLocationId}
                    onChange={(e) => setBulkLocationId(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select container...</option>
                    {containers.map((container) => (
                      <option key={container.id} value={container.id}>
                        {container.name}
                      </option>
                    ))}
                  </select>
                )}
              </>
            )}

            <button
              onClick={handleBulkAction}
              disabled={
                loading ||
                !bulkAction ||
                (bulkAction === 'updateStatus' && !bulkStatus) ||
                (bulkAction === 'moveToLocation' && (!bulkLocationType || !bulkLocationId))
              }
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Processing...' : 'Apply Action'}
            </button>
          </div>
        </div>
      )}

      {/* Items List */}
      {items.length > 0 ? (
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <ul className="divide-y divide-gray-200">
            <li className="bg-gray-50 px-6 py-3">
              <div className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedItems.size === items.length}
                  onChange={toggleAll}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                />
                <span className="ml-3 text-sm font-medium text-gray-700">Select all</span>
              </div>
            </li>
            {items.map((item) => {
              const isDraft = item.state === 'DRAFT';
              return (
              <li key={item.id} className={`hover:bg-gray-50 ${isDraft ? 'border-l-4 border-dashed border-l-amber-400 bg-amber-50/30' : ''}`}>
                <div className="flex items-center px-6 py-4">
                  <input
                    type="checkbox"
                    checked={selectedItems.has(item.id)}
                    onChange={() => toggleItem(item.id)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <Link
                    href={`/items/${item.id}`}
                    className="flex-1 ml-4 flex items-center justify-between"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          {item.images && (item.images as string[]).length > 0 ? (
                            <div className="h-12 w-12 bg-gray-200 rounded flex items-center justify-center text-2xl">
                              📷
                            </div>
                          ) : (
                            <div className="h-12 w-12 bg-gray-100 rounded flex items-center justify-center text-2xl">
                              📦
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-900 truncate">{item.name}</p>
                            {isDraft && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 border border-dashed border-amber-400">
                                Draft
                              </span>
                            )}
                          </div>
                          <div className="flex items-center space-x-2 mt-1">
                            <p className="text-sm text-gray-500 truncate">
                              {item.category || 'Uncategorized'}
                              {item.quantity && ` • Qty: ${item.quantity}`}
                            </p>
                          </div>
                          {(item.currentBuilding ||
                            item.currentLocation ||
                            item.currentContainer) && (
                            <div className="flex items-center space-x-1 mt-1">
                              {item.currentBuilding && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
                                  🏠 {item.currentBuilding.name}
                                </span>
                              )}
                              {item.currentLocation && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                  📍 {item.currentLocation.name}
                                </span>
                              )}
                              {item.currentContainer && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                                  📦 {item.currentContainer.name}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="ml-4 flex-shrink-0 flex items-center space-x-4">
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">
                          {item.state?.replace('_', ' ') || 'Unknown'}
                        </p>
                        {item.value && <p className="text-sm text-gray-500">${item.value}</p>}
                      </div>
                      <svg
                        className="h-5 w-5 text-gray-400"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </Link>
                </div>
                {item.description && (
                  <p className="ml-14 px-6 pb-4 text-sm text-gray-600 truncate">
                    {item.description}
                  </p>
                )}
              </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}
