'use client';
import { logError } from '@/lib/error-logger';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Warehouse,
  MapPin,
  Trash2,
  ArrowLeft,
  DollarSign,
  Plus,
  Package,
  Box,
  ChevronRight,
  AlertCircle,
  Grid3X3,
  ArrowDownToLine,
  ArrowUpFromLine,
} from 'lucide-react';
import { differenceInMonths } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DepositWorkflowModal } from '@/components/DepositWorkflowModal';

type StorageUnitDashboard = {
  storageUnit: {
    id: string;
    name: string;
    facilityName?: string | null;
    unitNumber?: string | null;
    address?: string | null;
    monthlyCost?: string | null;
    costStartDate?: string | null;
  };
  stats: {
    totalItems: number;
    totalContainers: number;
    totalZones: number;
    unzonedItemCount: number;
    unzonedContainerCount: number;
  };
  zones: {
    zoneId: string;
    zoneName: string;
    zoneType?: string | null;
    itemCount: number;
    containerCount: number;
  }[];
};

export default function StorageUnitDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<StorageUnitDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddZone, setShowAddZone] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneType, setNewZoneType] = useState('zone');
  const [addingZone, setAddingZone] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);

  async function loadDashboard() {
    try {
      const response = await fetch(`/api/storage-units/${params.id}/dashboard`);
      if (!response.ok) {
        throw new Error('Failed to load storage unit');
      }
      const data = await response.json();
      setDashboard(data.data);
    } catch (err) {
      setError('Failed to load storage unit');
      logError(err, { route: '/storage-units/[id]' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleDelete() {
    if (
      !confirm(
        'Are you sure you want to delete this storage unit? This will also delete all zones within it.'
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/storage-units/${params.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to delete storage unit');
      }

      router.push('/storage-units');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete storage unit');
      logError(err, { route: '/storage-units/[id]' });
    }
  }

  async function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    if (!newZoneName.trim()) return;

    setAddingZone(true);
    try {
      const response = await fetch(`/api/storage-units/${params.id}/zones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newZoneName.trim(),
          type: newZoneType,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create zone');
      }

      setNewZoneName('');
      setShowAddZone(false);
      loadDashboard();
    } catch (err) {
      alert('Failed to create zone');
      logError(err, { route: '/storage-units/[id]', userAction: 'createZone' });
    } finally {
      setAddingZone(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 bg-muted animate-pulse rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="h-9 w-48 bg-muted animate-pulse rounded-md" />
            <div className="h-4 w-64 bg-muted animate-pulse rounded-md" />
          </div>
        </div>
        {/* Stats skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-card rounded-xl border py-6 px-6 shadow-sm space-y-2">
              <div className="h-4 w-16 bg-muted animate-pulse rounded-md" />
              <div className="h-8 w-12 bg-muted animate-pulse rounded-md" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="flex items-center justify-center py-12">
        <div
          className="text-destructive flex items-center gap-2"
          role="alert"
          aria-live="assertive"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error || 'Storage unit not found'}</span>
        </div>
      </div>
    );
  }

  const { storageUnit, stats, zones } = dashboard;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/storage-units">
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <Warehouse className="h-6 w-6 text-primary" />
            <h1 className="page-title">{storageUnit.name}</h1>
            <Badge variant="secondary">Storage Unit</Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-2 text-muted-foreground text-sm">
            {storageUnit.facilityName && <span>{storageUnit.facilityName}</span>}
            {storageUnit.unitNumber && (
              <span className="before:content-['•'] before:mx-2">Unit {storageUnit.unitNumber}</span>
            )}
            {storageUnit.address && (
              <span className="before:content-['•'] before:mx-2">{storageUnit.address}</span>
            )}
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleDelete}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Grid3X3 className="h-4 w-4" />
              Zones
            </div>
            <div className="text-2xl font-bold mt-1">{stats.totalZones}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Package className="h-4 w-4" />
              Items
            </div>
            <div className="text-2xl font-bold mt-1">{stats.totalItems}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Box className="h-4 w-4" />
              Containers
            </div>
            <div className="text-2xl font-bold mt-1">{stats.totalContainers}</div>
          </CardContent>
        </Card>
        {storageUnit.monthlyCost && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <DollarSign className="h-4 w-4" />
                Monthly Cost
              </div>
              <div className="text-2xl font-bold mt-1">${storageUnit.monthlyCost}</div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Cost Summary */}
      {storageUnit.monthlyCost && parseFloat(storageUnit.monthlyCost) > 0 && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  Storage Cost
                </h3>
                {storageUnit.costStartDate && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Active since{' '}
                    {new Date(storageUnit.costStartDate).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  ${parseFloat(storageUnit.monthlyCost).toFixed(2)}
                  <span className="text-sm font-normal text-muted-foreground">/month</span>
                </p>
                {storageUnit.costStartDate && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Total: $
                    {(
                      differenceInMonths(new Date(), new Date(storageUnit.costStartDate)) *
                      parseFloat(storageUnit.monthlyCost)
                    ).toFixed(2)}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <Link href={`/locations/${params.id}/areas/setup`}>
                <Plus className="h-4 w-4 mr-2" />
                Add Zone
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setShowDepositModal(true)}>
              <ArrowDownToLine className="h-4 w-4 mr-2" />
              Deposit Containers
            </Button>
            <Button variant="outline" disabled>
              <ArrowUpFromLine className="h-4 w-4 mr-2" />
              Retrieve Item
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Zones Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Zones</CardTitle>
            <p className="text-muted-foreground text-sm mt-1">
              Shelves, rows, and sections within this storage unit
            </p>
          </div>
          <Button onClick={() => setShowAddZone(true)}>
            <Plus className="h-4 w-4 mr-2" />
            <span className="hidden sm:inline">Add Zone</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </CardHeader>
        <CardContent>
          {/* Add Zone Form */}
          {showAddZone && (
            <form onSubmit={handleAddZone} className="mb-6 p-4 bg-muted/50 rounded-lg">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Zone Name</label>
                  <input
                    type="text"
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    placeholder="e.g., Shelf A, Row 1"
                    className="w-full px-3 py-2 border rounded-md"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Zone Type</label>
                  <select
                    value={newZoneType}
                    onChange={(e) => setNewZoneType(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md"
                  >
                    <option value="shelf">Shelf</option>
                    <option value="row">Row</option>
                    <option value="section">Section</option>
                    <option value="zone">Zone</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={addingZone || !newZoneName.trim()}>
                  {addingZone ? 'Creating...' : 'Create Zone'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowAddZone(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* Zones List */}
          {zones.length === 0 && !showAddZone ? (
            <div className="text-center py-12 bg-muted/50 rounded-lg border-2 border-dashed">
              <Grid3X3 className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No zones yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Add zones to organize items within this storage unit
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {zones.map((zone) => (
                <Link
                  key={zone.zoneId}
                  href={`/locations/${params.id}/areas/${zone.zoneId}`}
                  className="block border rounded-lg p-4 hover:bg-accent/50 transition-colors min-h-[44px]"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-primary/10 rounded">
                      <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{zone.zoneName}</h3>
                      {zone.zoneType && (
                        <p className="text-sm text-muted-foreground capitalize mt-1">
                          {zone.zoneType}
                        </p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Package className="h-3.5 w-3.5" aria-hidden="true" />
                          {zone.itemCount} item{zone.itemCount !== 1 ? 's' : ''}
                        </span>
                        <span className="flex items-center gap-1">
                          <Box className="h-3.5 w-3.5" aria-hidden="true" />
                          {zone.containerCount} container{zone.containerCount !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-5 w-5 text-muted-foreground flex-shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Unzoned Items */}
          {(stats.unzonedItemCount > 0 || stats.unzonedContainerCount > 0) && (
            <div className="mt-4 p-4 bg-muted/30 rounded-lg">
              <h4 className="font-medium mb-2">Not in any zone</h4>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Package className="h-4 w-4" />
                  {stats.unzonedItemCount} item{stats.unzonedItemCount !== 1 ? 's' : ''}
                </span>
                <span className="flex items-center gap-1">
                  <Box className="h-4 w-4" />
                  {stats.unzonedContainerCount} container{stats.unzonedContainerCount !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Deposit Workflow Modal */}
      <DepositWorkflowModal
        open={showDepositModal}
        onOpenChange={setShowDepositModal}
        storageUnitId={storageUnit.id}
        storageUnitName={storageUnit.name}
        zones={zones}
        onSuccess={() => {
          loadDashboard();
        }}
      />
    </div>
  );
}
