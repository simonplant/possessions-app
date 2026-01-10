import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items, properties } from '@/db/schema';
import { eq, count, sql } from 'drizzle-orm';
import { RecentItemsService } from '@/services/recent-items';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, DollarSign, Home, Archive, Plus, Camera, ArrowRight } from 'lucide-react';

export default async function Dashboard() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  const userId = session.user.id;

  // Get stats
  const [itemsCount] = await db
    .select({ count: count() })
    .from(items)
    .where(eq(items.userId, userId));

  const [propertiesCount] = await db
    .select({ count: count() })
    .from(properties)
    .where(eq(properties.userId, userId));

  const [storageCount] = await db
    .select({ count: count() })
    .from(properties)
    .where(sql`${properties.userId} = ${userId} AND ${properties.type} = 'storage_unit'`);

  // Get all items for detailed stats
  const allItems = await db.query.items.findMany({
    where: eq(items.userId, userId),
    with: {
      currentProperty: true,
      currentLocation: true,
      currentContainer: true,
    },
  });

  // Calculate insights
  const totalValue = allItems.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

  // Items by location
  const itemsInHomes = allItems.filter((item) => item.currentProperty?.type === 'home').length;
  const itemsInStorage = allItems.filter(
    (item) => item.currentProperty?.type === 'storage_unit'
  ).length;
  const itemsUnlocated = allItems.filter((item) => !item.currentPropertyId).length;

  // Items by state
  const stateCounts = allItems.reduce(
    (acc, item) => {
      acc[item.state || 'UNKNOWN'] = (acc[item.state || 'UNKNOWN'] || 0) + 1;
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
    .slice(0, 5);

  // Get recent items using the RecentItemsService (DATA-009)
  // Returns items sorted by last access time (viewed, edited, or added)
  const recentItemsService = new RecentItemsService(db);
  const recentItems = await recentItemsService.getRecentItems(userId, {
    limit: 5,
    includeViewed: true,
    includeAdded: true,
  });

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

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Welcome back, {session?.user?.name || session?.user?.email}
        </p>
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
              <div className="text-3xl font-bold">{itemsCount.count}</div>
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
            <div className="text-3xl font-bold">${totalValue.toLocaleString()}</div>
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
              <div className="text-3xl font-bold">{propertiesCount.count}</div>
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
              <div className="text-3xl font-bold">{storageCount.count}</div>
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
      {itemsCount.count > 0 && (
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
                  <span className="font-medium">{itemsInHomes}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{
                      width: `${itemsCount.count > 0 ? (itemsInHomes / itemsCount.count) * 100 : 0}%`,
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
                  <span className="font-medium">{itemsInStorage}</span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-purple-500 rounded-full transition-all"
                    style={{
                      width: `${itemsCount.count > 0 ? (itemsInStorage / itemsCount.count) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>

              {itemsUnlocated > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      <span>Unlocated</span>
                    </div>
                    <span className="font-medium">{itemsUnlocated}</span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-muted-foreground rounded-full transition-all"
                      style={{
                        width: `${itemsCount.count > 0 ? (itemsUnlocated / itemsCount.count) * 100 : 0}%`,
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
                {Object.entries(stateCounts)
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
          {topCategories.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top Categories</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {topCategories.map(([category, catCount], index) => (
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
                            width: `${itemsCount.count > 0 ? (catCount / itemsCount.count) * 100 : 0}%`,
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
      {recentItems.length > 0 && (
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
              {recentItems.map((item) => (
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
                    <Badge variant={getStateBadge(item.state || 'UNKNOWN')}>
                      {(item.state || 'unknown').toLowerCase()}
                    </Badge>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty state */}
      {itemsCount.count === 0 && (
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
