'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface ItemActionsProps {
  itemId: string;
  itemState: string;
  loanedTo?: string | null;
  listingPlatform?: string | null;
  listingPrice?: string | null;
}

export function ItemActions({
  itemId,
  itemState,
  loanedTo,
  listingPlatform,
  listingPrice,
}: ItemActionsProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showLoanDialog, setShowLoanDialog] = useState(false);
  const [showListDialog, setShowListDialog] = useState(false);
  const [showSoldDialog, setShowSoldDialog] = useState(false);
  const [showDonateDialog, setShowDonateDialog] = useState(false);
  const [showDisposeDialog, setShowDisposeDialog] = useState(false);

  // Form state
  const [loanTo, setLoanTo] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [platform, setPlatform] = useState('');
  const [price, setPrice] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [soldPrice, setSoldPrice] = useState('');
  const [recipient, setRecipient] = useState('');
  const [reason, setReason] = useState('');

  const handleAction = async (action: string, body: Record<string, unknown> = {}) => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/items/${itemId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Action failed');
      }

      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setIsLoading(false);
      setShowLoanDialog(false);
      setShowListDialog(false);
      setShowSoldDialog(false);
      setShowDonateDialog(false);
      setShowDisposeDialog(false);
    }
  };

  // Terminal states - no actions available
  if (['SOLD', 'DONATED', 'DISPOSED'].includes(itemState)) {
    return (
      <div className="bg-gray-100 rounded-lg p-4 text-center text-gray-600">
        <p className="text-sm">
          This item has been{' '}
          {itemState === 'SOLD' ? 'sold' : itemState === 'DONATED' ? 'donated' : 'disposed'}.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white shadow rounded-lg p-6 mt-6">
      <h3 className="text-lg font-medium text-gray-900 mb-4">Actions</h3>

      <div className="flex flex-wrap gap-3">
        {/* Loan / Return */}
        {itemState === 'LOANED' ? (
          <button
            onClick={() => handleAction('return')}
            disabled={isLoading}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
          >
            Return Item
          </button>
        ) : itemState === 'ACTIVE' ? (
          <button
            onClick={() => setShowLoanDialog(true)}
            disabled={isLoading}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Loan to Someone
          </button>
        ) : null}

        {/* List / Unlist / Sold */}
        {itemState === 'LISTED' ? (
          <>
            <button
              onClick={() => setShowSoldDialog(true)}
              disabled={isLoading}
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
            >
              Mark as Sold
            </button>
            <button
              onClick={() => handleAction('unlist')}
              disabled={isLoading}
              className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Remove Listing
            </button>
          </>
        ) : ['ACTIVE', 'STORED'].includes(itemState) ? (
          <button
            onClick={() => setShowListDialog(true)}
            disabled={isLoading}
            className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            List for Sale
          </button>
        ) : null}

        {/* Donate / Dispose */}
        {['ACTIVE', 'STORED'].includes(itemState) && (
          <>
            <button
              onClick={() => setShowDonateDialog(true)}
              disabled={isLoading}
              className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Donate
            </button>
            <button
              onClick={() => setShowDisposeDialog(true)}
              disabled={isLoading}
              className="px-4 py-2 border border-red-300 rounded-md text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Dispose
            </button>
          </>
        )}
      </div>

      {/* Loan Info */}
      {itemState === 'LOANED' && loanedTo && (
        <div className="mt-4 p-3 bg-yellow-50 rounded-md">
          <p className="text-sm text-yellow-800">
            Currently loaned to: <strong>{loanedTo}</strong>
          </p>
        </div>
      )}

      {/* Listing Info */}
      {itemState === 'LISTED' && (
        <div className="mt-4 p-3 bg-blue-50 rounded-md">
          <p className="text-sm text-blue-800">
            Listed on <strong>{listingPlatform}</strong> for{' '}
            <strong>${parseFloat(listingPrice || '0').toLocaleString()}</strong>
          </p>
        </div>
      )}

      {/* Loan Dialog */}
      {showLoanDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">Loan Item</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Loaned to *
                </label>
                <input
                  type="text"
                  value={loanTo}
                  onChange={(e) => setLoanTo(e.target.value)}
                  placeholder="Person's name"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expected return date
                </label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowLoanDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction('loan', {
                    loanedTo: loanTo,
                    expectedReturnDate: returnDate || undefined,
                  })
                }
                disabled={!loanTo || isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Confirm Loan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* List Dialog */}
      {showListDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">List for Sale</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Platform *</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="">Select platform...</option>
                  <option value="eBay">eBay</option>
                  <option value="Facebook Marketplace">Facebook Marketplace</option>
                  <option value="Craigslist">Craigslist</option>
                  <option value="OfferUp">OfferUp</option>
                  <option value="Poshmark">Poshmark</option>
                  <option value="Mercari">Mercari</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Asking Price *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-gray-500">$</span>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    min="0"
                    step="0.01"
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Listing URL (optional)
                </label>
                <input
                  type="url"
                  value={listingUrl}
                  onChange={(e) => setListingUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowListDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction('list', {
                    platform,
                    price: parseFloat(price),
                    listingUrl: listingUrl || undefined,
                  })
                }
                disabled={!platform || !price || isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Create Listing'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sold Dialog */}
      {showSoldDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">Mark as Sold</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sold Price *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-gray-500">$</span>
                  <input
                    type="number"
                    value={soldPrice}
                    onChange={(e) => setSoldPrice(e.target.value)}
                    placeholder={listingPrice || '0.00'}
                    min="0"
                    step="0.01"
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                {listingPrice && (
                  <p className="text-xs text-gray-500 mt-1">
                    Listed for ${parseFloat(listingPrice).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowSoldDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction('sold', {
                    soldPrice: parseFloat(soldPrice),
                  })
                }
                disabled={!soldPrice || isLoading}
                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Confirm Sale'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Donate Dialog */}
      {showDonateDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">Donate Item</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Recipient (optional)
                </label>
                <input
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="Charity, person, etc."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowDonateDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction('donate', {
                    recipient: recipient || undefined,
                  })
                }
                disabled={isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Confirm Donation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispose Dialog */}
      {showDisposeDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium mb-4">Dispose of Item</h3>
            <p className="text-sm text-gray-600 mb-4">
              This will mark the item as disposed. This action cannot be undone.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reason (optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Broken, expired, etc."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => setShowDisposeDialog(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleAction('dispose', {
                    reason: reason || undefined,
                  })
                }
                disabled={isLoading}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : 'Confirm Disposal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
