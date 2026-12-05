'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { Item } from '@/domain/types';

const INPUT =
  'mt-1 block w-full px-3 py-2 border border-border rounded-md text-foreground focus:outline-none focus:ring-ring focus:border-ring';
const LABEL = 'block text-sm font-medium text-muted-foreground';

/** Empty input clears the field. */
const textOrNull = (f: FormData, key: string) => String(f.get(key) ?? '').trim() || null;

/** Edits an item's fields. Place, state and files change from the item page. */
export default function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [item, setItem] = useState<Item | null>(null);

  useEffect(() => {
    fetch(`/api/items/${id}`)
      .then((r) => r.json())
      .then(({ data }) => setItem(data))
      .catch((err) => {
        logError(err, { route: '/items/[id]/edit', userAction: 'loadItemData' });
        setError('Failed to load item data');
      });
  }, [id]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const f = new FormData(e.currentTarget);
    const value = textOrNull(f, 'value');
    const data = {
      name: String(f.get('name') ?? ''),
      description: textOrNull(f, 'description'),
      category: textOrNull(f, 'category'),
      quantity: parseInt(String(f.get('quantity'))) || 1,
      value: value === null ? null : Number(value),
      purchaseDate: textOrNull(f, 'purchaseDate'),
      notes: textOrNull(f, 'notes'),
    };

    try {
      const response = await fetch(`/api/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || 'Failed to update item');
      }
      router.push(`/items/${id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setLoading(false);
    }
  };

  if (!item) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-background shadow rounded-lg p-6">
          <p className="text-muted-foreground">{error || 'Loading...'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <Link href={`/items/${id}`} className="text-sm text-primary flex items-center">
          ← Back to item
        </Link>
      </div>

      <div className="bg-background shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold text-foreground mb-6">Edit Item</h1>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="name" className={LABEL}>
              Name *
            </label>
            <input type="text" name="name" id="name" required defaultValue={item.name} className={INPUT} />
          </div>

          <div>
            <label htmlFor="description" className={LABEL}>
              Description
            </label>
            <textarea
              name="description"
              id="description"
              rows={3}
              defaultValue={item.description ?? ''}
              className={INPUT}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className={LABEL}>
                Category
              </label>
              <input
                type="text"
                name="category"
                id="category"
                defaultValue={item.category ?? ''}
                className={INPUT}
                placeholder="e.g., Furniture"
              />
            </div>
            <div>
              <label htmlFor="purchaseDate" className={LABEL}>
                Purchase date
              </label>
              <input
                type="date"
                name="purchaseDate"
                id="purchaseDate"
                defaultValue={item.purchaseDate ?? ''}
                className={INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label htmlFor="quantity" className={LABEL}>
                Quantity
              </label>
              <input
                type="number"
                name="quantity"
                id="quantity"
                min="1"
                defaultValue={item.quantity}
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor="value" className={LABEL}>
                Value ($)
              </label>
              <input
                type="number"
                name="value"
                id="value"
                min="0"
                step="0.01"
                defaultValue={item.value ?? ''}
                className={INPUT}
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label htmlFor="notes" className={LABEL}>
              Notes
            </label>
            <textarea name="notes" id="notes" rows={3} defaultValue={item.notes ?? ''} className={INPUT} />
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Link
              href={`/items/${id}`}
              className="px-4 py-2 border border-border rounded-md text-sm font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
