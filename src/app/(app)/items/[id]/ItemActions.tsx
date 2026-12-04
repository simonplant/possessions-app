'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DisposeFlow } from './DisposeFlow';
import type { PlaceTree } from '@/domain/types';

interface PlaceOption {
  id: string;
  path: string;
}

interface ItemActionsProps {
  itemId: string;
  itemName: string;
  itemState: string;
  counterparty: string | null;
  placeId: string | null;
}

function flatten(tree: PlaceTree): PlaceOption[] {
  return tree.flatMap((p) => [{ id: p.id, path: p.path }, ...flatten(p.children)]);
}

export function ItemActions({ itemId, itemName, itemState, counterparty, placeId }: ItemActionsProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showLoanDialog, setShowLoanDialog] = useState(false);
  const [showRemoveFlow, setShowRemoveFlow] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [loanTo, setLoanTo] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [places, setPlaces] = useState<PlaceOption[]>([]);
  const [targetId, setTargetId] = useState(placeId ?? '');

  useEffect(() => {
    if (!showMoveDialog) return;
    fetch('/api/locations')
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then(({ data }) => setPlaces(flatten(data)))
      .catch((error) => logError(error, { componentName: 'ItemActions', userAction: 'fetchPlaces' }));
  }, [showMoveDialog]);

  const post = async (path: string, body: Record<string, unknown> = {}) => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/items/${itemId}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Action failed');
      }
      setShowLoanDialog(false);
      setShowMoveDialog(false);
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setIsLoading(false);
    }
  };

  if (['SOLD', 'DONATED', 'DISPOSED'].includes(itemState)) {
    return (
      <div className="bg-muted rounded-lg p-4 text-center text-muted-foreground">
        <p className="text-sm">This item is {itemState.toLowerCase()}.</p>
      </div>
    );
  }

  const button =
    'min-h-[44px] px-4 py-2 rounded-md disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-ring';

  return (
    <div className="bg-background shadow rounded-lg p-6 mt-6">
      <h3 className="text-lg font-medium text-foreground mb-4">Actions</h3>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => setShowMoveDialog(true)}
          disabled={isLoading}
          className={`${button} bg-primary text-white hover:bg-primary/90`}
        >
          Move
        </button>
        {itemState === 'LOANED' ? (
          <button
            onClick={() => post('return')}
            disabled={isLoading}
            className={`${button} bg-green-600 text-white hover:bg-green-700`}
          >
            Return Item
          </button>
        ) : (
          <button
            onClick={() => setShowLoanDialog(true)}
            disabled={isLoading}
            className={`${button} border border-border text-muted-foreground hover:bg-muted`}
          >
            Loan to Someone
          </button>
        )}
        <button
          onClick={() => setShowRemoveFlow(true)}
          disabled={isLoading}
          className={`${button} border border-red-300 text-red-700 hover:bg-red-50`}
        >
          Remove
        </button>
      </div>

      {itemState === 'LOANED' && counterparty && (
        <div className="mt-4 p-3 bg-yellow-50 rounded-md">
          <p className="text-sm text-yellow-800">
            Currently loaned to: <strong>{counterparty}</strong>
          </p>
        </div>
      )}

      {showLoanDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">Loan Item</h3>
            <div className="space-y-4">
              <label className="block text-sm font-medium text-muted-foreground">
                Loaned to *
                <input
                  type="text"
                  value={loanTo}
                  onChange={(e) => setLoanTo(e.target.value)}
                  placeholder="Person's name"
                  className="mt-1 w-full px-3 py-2 border border-border rounded-md"
                />
              </label>
              <label className="block text-sm font-medium text-muted-foreground">
                Expected return date
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-border rounded-md"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowLoanDialog(false)}
                className="px-4 py-2 border border-border rounded-md text-muted-foreground"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  post('loan', { loanedTo: loanTo, expectedReturnDate: returnDate || undefined })
                }
                disabled={!loanTo || isLoading}
                className="px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Confirm Loan'}
              </button>
            </div>
          </div>
        </div>
      )}

      <DisposeFlow
        itemId={itemId}
        itemName={itemName}
        isOpen={showRemoveFlow}
        onClose={() => setShowRemoveFlow(false)}
      />

      {showMoveDialog && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-dialog-title"
        >
          <div className="bg-background rounded-lg p-6 max-w-md w-full mx-4">
            <h3 id="move-dialog-title" className="text-lg font-medium mb-4">
              Move Item
            </h3>
            <label htmlFor="move-place" className="block text-sm font-medium text-muted-foreground mb-1">
              Destination *
            </label>
            <select
              id="move-place"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">Select a place...</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.path}
                  {p.id === placeId ? ' (Current)' : ''}
                </option>
              ))}
            </select>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowMoveDialog(false)}
                className="min-h-[44px] px-4 py-2 border border-border rounded-md text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={() => post('move', { toPlaceId: targetId })}
                disabled={!targetId || targetId === placeId || isLoading}
                className="min-h-[44px] px-4 py-2 bg-primary text-white rounded-md hover:bg-primary/90 disabled:opacity-50"
              >
                {isLoading ? 'Moving...' : 'Move Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
