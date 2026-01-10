'use client';
import { logError } from '@/lib/error-logger';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Building {
  id: string;
  name: string;
  locations?: Location[];
}

interface Location {
  id: string;
  name: string;
  buildingId: string;
}

interface Container {
  id: string;
  name: string;
  currentBuildingId?: string | null;
  currentLocationId?: string | null;
}

interface ItemActionsProps {
  itemId: string;
  itemState: string;
  loanedTo?: string | null;
  listingPlatform?: string | null;
  listingPrice?: string | null;
  currentBuildingId?: string | null;
  currentLocationId?: string | null;
  currentContainerId?: string | null;
}

export function ItemActions({
  itemId,
  itemState,
  loanedTo,
  listingPlatform,
  listingPrice,
  currentBuildingId,
  currentLocationId,
  currentContainerId,
}: ItemActionsProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showLoanDialog, setShowLoanDialog] = useState(false);
  const [showListDialog, setShowListDialog] = useState(false);
  const [showSoldDialog, setShowSoldDialog] = useState(false);
  const [showDonateDialog, setShowDonateDialog] = useState(false);
  const [showDisposeDialog, setShowDisposeDialog] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [moveSuccess, setMoveSuccess] = useState(false);

  // Form state
  const [loanTo, setLoanTo] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [platform, setPlatform] = useState('');
  const [price, setPrice] = useState('');
  const [listingUrl, setListingUrl] = useState('');
  const [soldPrice, setSoldPrice] = useState('');
  const [recipient, setRecipient] = useState('');
  const [reason, setReason] = useState('');

  // Move dialog state
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [selectedContainerId, setSelectedContainerId] = useState<string>('');
  const [loadingLocations, setLoadingLocations] = useState(false);

  // Fetch buildings and containers when move dialog opens
  useEffect(() => {
    if (showMoveDialog) {
      const loadData = async () => {
        try {
          const [buildingsRes, containersRes] = await Promise.all([
            fetch('/api/buildings'),
            fetch('/api/containers'),
          ]);

          if (buildingsRes.ok) {
            const buildingsData = await buildingsRes.json();
            setBuildings(buildingsData.data || []);
            // Pre-select current building
            if (currentBuildingId) {
              setSelectedBuildingId(currentBuildingId);
            }
          }

          if (containersRes.ok) {
            const containersData = await containersRes.json();
            setContainers(containersData.data || []);
          }
        } catch (error) {
          logError(error, { componentName: 'ItemActions', userAction: 'fetchBuildingsContainers' });
        }
      };
      loadData();
    }
  }, [showMoveDialog, currentBuildingId]);

  // Fetch locations when building changes
  useEffect(() => {
    if (selectedBuildingId && showMoveDialog) {
      const loadLocations = async () => {
        setLoadingLocations(true);
        try {
          const res = await fetch(`/api/buildings/${selectedBuildingId}/locations`);
          if (res.ok) {
            const data = await res.json();
            // Update building with locations
            setBuildings((prev) =>
              prev.map((b) =>
                b.id === selectedBuildingId ? { ...b, locations: data.data || [] } : b
              )
            );
            // Pre-select current location if in this building
            if (currentBuildingId === selectedBuildingId && currentLocationId) {
              setSelectedLocationId(currentLocationId);
            } else {
              setSelectedLocationId('');
            }
          }
        } catch (error) {
          logError(error, { componentName: 'ItemActions', userAction: 'fetchLocations' });
        } finally {
          setLoadingLocations(false);
        }
      };
      loadLocations();
    }
  }, [selectedBuildingId, showMoveDialog, currentBuildingId, currentLocationId]);

  const handleBuildingChange = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
    setSelectedLocationId('');
    setSelectedContainerId('');
  };

  const handleLocationChange = (locationId: string) => {
    setSelectedLocationId(locationId);
    setSelectedContainerId('');
  };

  // Get available containers for current selection
  const availableContainers = containers.filter((c) => {
    if (selectedLocationId) {
      return c.currentLocationId === selectedLocationId;
    }
    if (selectedBuildingId) {
      return c.currentBuildingId === selectedBuildingId;
    }
    return false;
  });

  // Get current building locations
  const currentBuildingLocations =
    buildings.find((b) => b.id === selectedBuildingId)?.locations || [];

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
      return true;
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Action failed');
      return false;
    } finally {
      setIsLoading(false);
      setShowLoanDialog(false);
      setShowListDialog(false);
      setShowSoldDialog(false);
      setShowDonateDialog(false);
      setShowDisposeDialog(false);
    }
  };

  const handleMove = async () => {
    if (!selectedBuildingId && !selectedLocationId && !selectedContainerId) {
      alert('Please select a destination');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/items/${itemId}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toBuildingId: selectedBuildingId || undefined,
          toLocationId: selectedLocationId || undefined,
          toContainerId: selectedContainerId || undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Move failed');
      }

      setShowMoveDialog(false);
      setMoveSuccess(true);
      setTimeout(() => setMoveSuccess(false), 3000);
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Move failed');
    } finally {
      setIsLoading(false);
    }
  };

  const resetMoveDialog = () => {
    setShowMoveDialog(false);
    setSelectedBuildingId(currentBuildingId || '');
    setSelectedLocationId(currentLocationId || '');
    setSelectedContainerId(currentContainerId || '');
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

      {/* Success Toast */}
      {moveSuccess && (
        <div
          className="fixed bottom-4 right-4 bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 flex items-center gap-2"
          role="alert"
          aria-live="polite"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Item moved successfully
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {/* Move - available for most states */}
        {['ACTIVE', 'STORED', 'PACKED', 'IN_TRANSIT'].includes(itemState) && (
          <button
            onClick={() => setShowMoveDialog(true)}
            disabled={isLoading}
            className="min-h-[44px] min-w-[44px] px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            aria-label="Move item to another location"
          >
            Move
          </button>
        )}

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
                <label className="block text-sm font-medium text-gray-700 mb-1">Loaned to *</label>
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Sold Price *</label>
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

      {/* Move Dialog */}
      {showMoveDialog && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-dialog-title"
        >
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h3 id="move-dialog-title" className="text-lg font-medium mb-4">
              Move Item
            </h3>
            <p className="text-sm text-gray-600 mb-4">Select a new location for this item.</p>

            <div className="space-y-4">
              {/* Building Selector */}
              <div>
                <label
                  htmlFor="move-building"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Building *
                </label>
                <select
                  id="move-building"
                  value={selectedBuildingId}
                  onChange={(e) => handleBuildingChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-describedby="building-current"
                >
                  <option value="">Select building...</option>
                  {buildings.map((building) => (
                    <option key={building.id} value={building.id}>
                      {building.name}
                      {building.id === currentBuildingId ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
                {currentBuildingId && (
                  <p id="building-current" className="text-xs text-gray-500 mt-1">
                    Currently at:{' '}
                    {buildings.find((b) => b.id === currentBuildingId)?.name || 'Unknown'}
                  </p>
                )}
              </div>

              {/* Location Selector */}
              {selectedBuildingId && (
                <div>
                  <label
                    htmlFor="move-location"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Location (Room/Area)
                  </label>
                  {loadingLocations ? (
                    <div className="h-11 w-full bg-muted animate-pulse rounded-md" />
                  ) : (
                    <select
                      id="move-location"
                      value={selectedLocationId}
                      onChange={(e) => handleLocationChange(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      aria-describedby="location-current"
                    >
                      <option value="">Select location...</option>
                      {currentBuildingLocations.map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                          {location.id === currentLocationId ? ' (Current)' : ''}
                        </option>
                      ))}
                    </select>
                  )}
                  {currentLocationId && selectedBuildingId === currentBuildingId && (
                    <p id="location-current" className="text-xs text-gray-500 mt-1">
                      Currently in:{' '}
                      {currentBuildingLocations.find((l) => l.id === currentLocationId)?.name ||
                        'Unknown'}
                    </p>
                  )}
                </div>
              )}

              {/* Container Selector - only show if there are containers at the selected location */}
              {(selectedBuildingId || selectedLocationId) && availableContainers.length > 0 && (
                <div>
                  <label
                    htmlFor="move-container"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Container (Optional)
                  </label>
                  <select
                    id="move-container"
                    value={selectedContainerId}
                    onChange={(e) => setSelectedContainerId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    aria-describedby="container-current"
                  >
                    <option value="">No container (loose item)</option>
                    {availableContainers.map((container) => (
                      <option key={container.id} value={container.id}>
                        {container.name}
                        {container.id === currentContainerId ? ' (Current)' : ''}
                      </option>
                    ))}
                  </select>
                  {currentContainerId && (
                    <p id="container-current" className="text-xs text-gray-500 mt-1">
                      Currently in:{' '}
                      {containers.find((c) => c.id === currentContainerId)?.name ||
                        'Unknown container'}
                    </p>
                  )}
                </div>
              )}

              {/* Preview */}
              {selectedBuildingId && (
                <div className="mt-4 p-3 bg-blue-50 rounded-md">
                  <p className="text-sm text-blue-800">
                    <span className="font-medium">Moving to:</span>{' '}
                    {buildings.find((b) => b.id === selectedBuildingId)?.name}
                    {selectedLocationId && (
                      <>
                        {' '}
                        → {currentBuildingLocations.find((l) => l.id === selectedLocationId)?.name}
                      </>
                    )}
                    {selectedContainerId && (
                      <> → {availableContainers.find((c) => c.id === selectedContainerId)?.name}</>
                    )}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={resetMoveDialog}
                className="min-h-[44px] px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500"
              >
                Cancel
              </button>
              <button
                onClick={handleMove}
                disabled={!selectedBuildingId || isLoading}
                className="min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
