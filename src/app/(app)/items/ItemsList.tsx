'use client';
import { logError } from '@/lib/error-logger';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export type ListItem = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  quantity: number;
  value: string | null;
  state: string;
  path: string;
};

export type PlaceOption = { id: string; path: string };

const BULK_STATES = ['ACTIVE', 'SOLD', 'DONATED', 'DISPOSED', 'UNKNOWN'];

export function ItemsList({ items, places }: { items: ListItem[]; places: PlaceOption[] }) {
  const router = useRouter();
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<string>('');
  const [bulkStatus, setBulkStatus] = useState<string>('');
  const [bulkPlaceId, setBulkPlaceId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const toggleItem = (itemId: string) => {
    const next = new Set(selectedItems);
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    setSelectedItems(next);
  };

  const toggleAll = () => {
    setSelectedItems(
      selectedItems.size === items.length ? new Set() : new Set(items.map((item) => item.id))
    );
  };

  const handleBulkAction = async () => {
    if (selectedItems.size === 0 || !bulkAction) return;
    setLoading(true);
    try {
      const data =
        bulkAction === 'updateState'
          ? { state: bulkStatus }
          : bulkAction === 'moveToArea'
            ? { placeId: bulkPlaceId }
            : {};
      const response = await fetch('/api/items/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: bulkAction, itemIds: Array.from(selectedItems), data }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Bulk operation failed');
      }
      setSelectedItems(new Set());
      setBulkAction('');
      setBulkStatus('');
      setBulkPlaceId('');
      router.refresh();
    } catch (error) {
      logError(error, { componentName: 'ItemsList', userAction: 'bulkAction' });
      alert(error instanceof Error ? error.message : 'Failed to perform bulk action.');
    } finally {
      setLoading(false);
    }
  };

  const select =
    'px-3 py-2 border border-border rounded-md text-sm text-foreground focus:outline-none focus:ring-ring focus:border-ring';

  return (
    <>
      {selectedItems.size > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-blue-900">
              {selectedItems.size} item{selectedItems.size > 1 ? 's' : ''} selected
            </span>
            <button
              onClick={() => setSelectedItems(new Set())}
              className="text-sm text-primary hover:text-blue-800"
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
                setBulkPlaceId('');
              }}
              className={select}
            >
              <option value="">Select action...</option>
              <option value="updateState">Change State</option>
              <option value="moveToArea">Move</option>
              <option value="delete">Delete Items</option>
            </select>

            {bulkAction === 'updateState' && (
              <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className={select}>
                <option value="">Select state...</option>
                {BULK_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0) + s.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            )}

            {bulkAction === 'moveToArea' && (
              <select value={bulkPlaceId} onChange={(e) => setBulkPlaceId(e.target.value)} className={select}>
                <option value="">Select a place...</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.path}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleBulkAction}
              disabled={
                loading ||
                !bulkAction ||
                (bulkAction === 'updateState' && !bulkStatus) ||
                (bulkAction === 'moveToArea' && !bulkPlaceId)
              }
              className="px-4 py-2 bg-primary text-white rounded-md text-sm font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Processing...' : 'Apply Action'}
            </button>
          </div>
        </div>
      )}

      {items.length > 0 ? (
        <div className="bg-background shadow rounded-lg overflow-hidden">
          <ul className="divide-y divide-gray-200">
            <li className="bg-muted px-6 py-3">
              <div className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedItems.size === items.length}
                  onChange={toggleAll}
                  className="h-4 w-4 text-primary focus:ring-ring border-border rounded cursor-pointer"
                />
                <span className="ml-3 text-sm font-medium text-muted-foreground">Select all</span>
              </div>
            </li>
            {items.map((item) => (
              <li key={item.id} className="hover:bg-muted">
                <div className="flex items-center px-6 py-4">
                  <input
                    type="checkbox"
                    checked={selectedItems.has(item.id)}
                    onChange={() => toggleItem(item.id)}
                    className="h-4 w-4 text-primary focus:ring-ring border-border rounded cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <Link href={`/items/${item.id}`} className="flex-1 ml-4 flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{item.name}</p>
                      <p className="text-sm text-muted-foreground truncate mt-1">
                        {item.category || 'Uncategorized'}
                        {item.quantity > 1 && ` • Qty: ${item.quantity}`}
                      </p>
                      {item.path && (
                        <p className="mt-1 text-xs text-muted-foreground truncate">📍 {item.path}</p>
                      )}
                    </div>
                    <div className="ml-4 flex-shrink-0 flex items-center space-x-4">
                      <div className="text-right">
                        <p className="text-sm font-medium text-foreground">{item.state}</p>
                        {item.value && <p className="text-sm text-muted-foreground">${item.value}</p>}
                      </div>
                      <svg
                        className="h-5 w-5 text-muted-foreground"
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
                  <p className="ml-14 px-6 pb-4 text-sm text-muted-foreground truncate">
                    {item.description}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
