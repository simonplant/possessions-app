'use client';

/**
 * Local Dashboard Component
 *
 * Client-side dashboard for local-only mode. Reads data from IndexedDB
 * instead of the server-side PostgreSQL database.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocalMode } from '@/contexts/LocalModeContext';
import { getLocalDB, type LocalItem, type LocalProperty } from '@/lib/local-db';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SyncPromptBanner } from './SyncPromptBanner';
import { Package, DollarSign, Home, Archive, Plus, Camera, ArrowRight } from 'lucide-react';
import { logError } from '@/lib/error-logger';

interface DashboardStats {
  itemCount: number;
  totalValue: number;
  propertyCount: number;
  storageCount: number;
  itemsInHomes: number;
  itemsInStorage: number;
  itemsUnlocated: number;
  stateCounts: Record<string, number>;
  topCategories: [string, number][];
  recentItems: LocalItem[];
}

export function LocalDashboard() {
  const { localUser, refreshStats } = useLocalMode();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      const db = getLocalDB();
      if (!db || !localUser) {
        setLoading(false);
        return;
      }

      try {
        const userId = localUser.id;

        // Get all items
        const allItems = await db.items.where('userId').equals(userId).toArray();

        // Get all properties
        const allProperties = await db.properties.where('userId').equals(userId).toArray();

        // Create property map for lookups
        const propertyMap = new Map<string, LocalProperty>();
        allProperties.forEach((p) => propertyMap.set(p.id, p));

        // Calculate stats
        const itemCount = allItems.length;
        const totalValue = allItems.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
        const propertyCount = allProperties.length;
        const storageCount = allProperties.filter((p) => p.type === 'storage_unit').length;

        // Items by location
        const itemsInHomes = allItems.filter((item) => {
          const prop = item.currentPropertyId ? propertyMap.get(item.currentPropertyId) : null;
          return prop?.type === 'home';
        }).length;

        const itemsInStorage = allItems.filter((item) => {
          const prop = item.currentPropertyId ? propertyMap.get(item.currentPropertyId) : null;
          return prop?.type === 'storage_unit';
        }).length;

        const itemsUnlocated = allItems.filter((item) => !item.currentPropertyId).length;

        // Items by state
        const stateCounts = allItems.reduce(
          (acc, item) => {
            const state = item.state || 'UNKNOWN';
            acc[state] = (acc[state] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        );

        // Top categories
        const categoryCounts = allItems.reduce(
          (acc, item) => {
            const cat = item.category || 'Uncategorized';
            acc[cat] = (acc[cat] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>
        );

        const topCategories = Object.entries(categoryCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5) as [string, number][];

        // Recent items
        const recentItems = allItems
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 5);

        setStats({
          itemCount,
          totalValue,
          propertyCount,
          storageCount,
          itemsInHomes,
          itemsInStorage,
          itemsUnlocated,
          stateCounts,
          topCategories,
          recentItems,
        });

        // Refresh context stats
        await refreshStats();
      } catch (error) {
        logError(error, { componentName: 'LocalDashboard', userAction: 'loadStats' });
      } finally {
        setLoading(false);
      }
    };

    loadStats();
  }, [localUser, refreshStats]);

  const getStateBadge = (state: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      ACTIVE: 'default',
      STORED: 'secondary',
      PACKED: 'outline',
      IN_TRANSIT: 'destructive',
      LOANED: 'secondary',
      UNKNOWN: 'outline',
    };
    return variants[state] || 'outline';
  };

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="animate-pulse">
          <div className="h-8 w-48 bg-muted rounded mb-2" />
          <div className="h-4 w-64 bg-muted rounded" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <div className="h-4 w-20 bg-muted rounded" />
              </CardHeader>
              <CardContent>
                <div className="h-8 w-16 bg-muted rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  return (
    <div className="space-y-8">
      {/* Sync Prompt Banner */}
      <SyncPromptBanner />

      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">Welcome, {localUser?.name || 'Local User'}</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/items">
          <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total Items
              </CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.itemCount}</div>
              <p className="text-xs text-muted-foreground mt-1">items tracked</p>
            </CardContent>
          </Card>
        </Link>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Value</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">${stats.totalValue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">estimated worth</p>
          </CardContent>
        </Card>

        <Link href="/properties">
          <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Properties
              </CardTitle>
              <Home className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.propertyCount}</div>
              <p className="text-xs text-muted-foreground mt-1">locations managed</p>
            </CardContent>
          </Card>
        </Link>

        <Link href="/containers">
          <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Containers
              </CardTitle>
              <Archive className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{stats.storageCount}</div>
              <p className="text-xs text-muted-foreground mt-1">storage boxes</p>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/items/new">
                <Plus className="mr-2 h-4 w-4" />
                Add Item
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/properties/new?type=home">
                <Home className="mr-2 h-4 w-4" />
                Add Property
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/containers/new">
                <Archive className="mr-2 h-4 w-4" />
                Add Container
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/items?view=upload">
                <Camera className="mr-2 h-4 w-4" />
                Upload Photos
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Insights Grid */}
      {stats.itemCount > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Location Breakdown */}
          <Card>
            <CardHeader>
              <CardTitle>Items by Location</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Home className="h-4 w-4 text-blue-500" />
                    <span>In Homes</span>
                  </div>
                  <span className="font-medium">{stats.itemsInHomes}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{
                      width: `${stats.itemCount > 0 ? (stats.itemsInHomes / stats.itemCount) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <Archive className="h-4 w-4 text-purple-500" />
                    <span>In Storage</span>
                  </div>
                  <span className="font-medium">{stats.itemsInStorage}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-purple-500 rounded-full transition-all"
                    style={{
                      width: `${stats.itemCount > 0 ? (stats.itemsInStorage / stats.itemCount) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              {stats.itemsUnlocated > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      <span>Unlocated</span>
                    </div>
                    <span className="font-medium">{stats.itemsUnlocated}</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-muted-foreground rounded-full transition-all"
                      style={{
                        width: `${stats.itemCount > 0 ? (stats.itemsUnlocated / stats.itemCount) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* State Breakdown */}
          <Card>
            <CardHeader>
              <CardTitle>Items by State</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {Object.entries(stats.stateCounts)
                  .sort((a, b) => b[1] - a[1])
                  .map(([state, stateCount]) => (
                    <Badge key={state} variant={getStateBadge(state)} className="text-sm py-1 px-3">
                      {state.replace('_', ' ').toLowerCase()}: {stateCount}
                    </Badge>
                  ))}
              </div>
            </CardContent>
          </Card>

          {/* Top Categories */}
          {stats.topCategories.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top Categories</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {stats.topCategories.map(([category, catCount], index) => (
                  <div key={category} className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-medium">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-sm">
                        <span className="truncate">{category}</span>
                        <span className="font-medium ml-2">{catCount}</span>
                      </div>
                      <div className="h-1.5 bg-secondary rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{
                            width: `${stats.itemCount > 0 ? (catCount / stats.itemCount) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Recent Items */}
      {stats.recentItems.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Items</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/items">
                View all
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.recentItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/items/${item.id}`}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-accent/50 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.name}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {item.category || 'Uncategorized'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 ml-4">
                    {item.value && (
                      <span className="text-sm text-muted-foreground">
                        ${Number(item.value).toLocaleString()}
                      </span>
                    )}
                    <Badge variant={getStateBadge(item.state)}>{item.state.toLowerCase()}</Badge>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty state */}
      {stats.itemCount === 0 && (
        <Card className="p-12">
          <div className="text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No items yet</h3>
            <p className="text-muted-foreground mb-6">
              Get started by adding your first item to track
            </p>
            <Button asChild>
              <Link href="/items/new">
                <Plus className="mr-2 h-4 w-4" />
                Add Your First Item
              </Link>
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
